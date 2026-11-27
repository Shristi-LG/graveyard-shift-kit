/**
 * Both stores must behave the same. The MongoDB half runs only when
 * MONGODB_TEST_URI is set; it uses a new database and deletes it afterwards.
 */
import { createMemoryStore, type Run, type Shift, type Store } from '@gsk/core';
import { createMongoStore } from '@gsk/server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const uri = process.env.MONGODB_TEST_URI;

const run = (id: string, minute: number, shiftId?: string): Run => ({
  id,
  shiftId,
  app: 'test',
  trigger: 'manual',
  target: { n: 1 },
  status: 'queued',
  summary: { doom: 0, omen: 0, whisper: 0 },
  log: [],
  startedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)),
});

const shift = (id: string, ownerHash: string): Shift => ({
  id,
  app: 'test',
  name: id,
  ownerHash,
  target: {},
  schedule: '0 0 * * *',
  notify: {},
  active: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
});

function contract(open: () => Promise<Store>) {
  let store: Store;
  beforeAll(async () => {
    store = await open();
  });

  it('saves runs, logs and findings', async () => {
    await store.createRun(run('r1', 1, 's1'));
    for (let seq = 0; seq < 3; seq += 1) {
      await store.appendLog('r1', { seq, t: 't', level: 'info', msg: `${seq}` });
    }
    await store.saveFindings([
      {
        runId: 'r1',
        isNew: true,
        key: 'k',
        severity: 'omen',
        kinds: ['x'],
        title: 't',
        epitaph: 'e',
        evidence: {},
      },
    ]);
    await store.updateRun('r1', { status: 'done', finishedAt: new Date() });

    const saved = await store.getRun('r1');
    expect(saved).toMatchObject({ id: 'r1', status: 'done', target: { n: 1 } });
    expect(saved?.log.map((l) => l.msg)).toEqual(['0', '1', '2']);
    const findings = await store.getFindings('r1');
    expect(findings).toMatchObject([{ key: 'k', isNew: true, evidence: {} }]);
    expect(findings[0]).not.toHaveProperty('id');
    expect(await store.getFindings('r1', 'doom')).toEqual([]);
    expect(await store.getRun('missing')).toBeNull();
  });

  it('orders history and finds the last successful run', async () => {
    await store.createRun(run('r2', 2, 's1'));
    expect((await store.listRuns('s1', 10)).map((r) => r.id)).toEqual(['r2', 'r1']);
    expect((await store.getLastDoneRun('s1'))?.id).toBe('r1');
    await store.failUnfinishedRuns('restart');
    expect(await store.getRun('r2')).toMatchObject({
      status: 'failed',
      error: 'restart',
    });
  });

  it('manages shifts and lets only one caller claim a run', async () => {
    await store.createShift(shift('s1', 'owner'));
    await store.createShift(shift('s2', 'other'));
    expect((await store.listShifts('owner')).map((s) => s.id)).toEqual(['s1']);

    const now = new Date('2026-01-02T00:00:00Z');
    const claims = await Promise.all([
      store.claimShift('s1', undefined, now),
      store.claimShift('s1', undefined, now),
    ]);
    expect(claims.sort()).toEqual([false, true]);
    expect(await store.claimShift('s1', now, new Date())).toBe(true);

    await store.updateShift('s2', { active: false });
    expect((await store.listActiveShifts()).map((s) => s.id)).toEqual(['s1']);
  });

  it('deletes a shift with its history', async () => {
    await store.deleteShift('s1');
    expect(await store.getShift('s1')).toBeNull();
    expect(await store.getRun('r1')).toBeNull();
    expect(await store.getFindings('r1')).toEqual([]);
    expect(await store.getShift('s2')).not.toBeNull();
  });

  it('caches values until they expire', async () => {
    await store.cacheSet('a', { n: 1 }, 60);
    await store.cacheSet('b', 'old', -1);
    expect(await store.cacheGet('a')).toEqual({ n: 1 });
    expect(await store.cacheGet('b')).toBeNull();
  });
}

describe('memory store', () => {
  contract(async () => createMemoryStore());
});

describe.skipIf(!uri)('MongoDB store', () => {
  const dbName = `gsk_test_${process.pid}_${Date.now()}`;
  let connection: mongoose.Connection;

  afterAll(async () => {
    await connection?.dropDatabase();
    await connection?.close();
  });

  contract(async () => {
    connection = await mongoose.createConnection(uri!, { dbName }).asPromise();
    return createMongoStore(connection);
  });
});
