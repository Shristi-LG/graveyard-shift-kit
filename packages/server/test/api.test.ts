import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, createOracle, createRunner, defineShiftApp } from '@gsk/core';
import { createShiftServer, type ShiftServerOptions } from '@gsk/server';
import * as fc from 'fast-check';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const clientDir = mkdtempSync(join(tmpdir(), 'gsk-client-'));
writeFileSync(join(clientDir, 'index.html'), '<title>spa</title>');
afterAll(() => rmSync(clientDir, { recursive: true, force: true }));

const app = defineShiftApp({
  name: 'fake',
  targetSchema: z.strictObject({ word: z.string().min(1) }),
  async investigator({ word }, ctx) {
    ctx.log(`Looking for ${word}`);
    return [
      {
        key: word,
        severity: 'doom' as const,
        kinds: ['test'],
        title: word,
        epitaph: 'Found.',
        evidence: {},
      },
    ];
  },
});

const WEBHOOK = 'https://discord.com/api/webhooks/123/very-secret-token';
const SECRET = 'cron-secret-for-tests';

function setup(options: Partial<ShiftServerOptions<{ word: string }>> = {}) {
  const store = createMemoryStore();
  const send = vi.fn(async () => {});
  const webhookNotifier = () => ({ send });
  const runner = createRunner({
    app,
    store,
    oracle: createOracle(),
    webhookNotifier,
  });
  const server = createShiftServer({
    app,
    store,
    runner,
    webhookNotifier,
    cronSecret: SECRET,
    rateLimitPerMin: 1000,
    clientDir,
    ...options,
  });
  return { server, store, runner, send, http: request(server) };
}

const segment = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/);

describe('basics', () => {
  it.each([
    [true, 'connected'],
    [false, 'disconnected'],
  ])('reports the database state (%s)', async (connected, db) => {
    const res = await setup({ isDbConnected: () => connected }).http.get('/api/health');
    expect(res.body).toEqual({ status: 'ok', app: 'fake', db, version: '0.1.0' });
  });

  it('returns a JSON 404 for any unknown API path', async () => {
    const { http } = setup();
    await fc.assert(
      fc.asyncProperty(segment, async (name) => {
        fc.pre(!['health', 'runs', 'shifts'].includes(name));
        const res = await http.get(`/api/${name}`);
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
      }),
    );
  });

  it('serves index.html for any page path', async () => {
    const { http } = setup();
    await fc.assert(
      fc.asyncProperty(segment, async (name) => {
        fc.pre(!name.startsWith('api'));
        const res = await http.get(`/${name}`);
        expect(res.text).toContain('<title>spa</title>');
      }),
    );
  });

  it('returns a JSON 400 for a broken request body', async () => {
    const res = await setup()
      .http.post('/api/runs')
      .set('Content-Type', 'application/json')
      .send('{nope');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('runs', () => {
  it('starts a run and serves its status, findings, report and log', async () => {
    const { http, runner } = setup();
    const started = await http.post('/api/runs').send({ word: 'ghost' });
    expect(started.status).toBe(202);
    const { runId } = started.body;
    await runner.idle();

    const run = await http.get(`/api/runs/${runId}`);
    expect(run.body).toMatchObject({ status: 'done', summary: { doom: 1 } });
    expect(run.body.log).toBeUndefined();

    const findings = await http.get(`/api/runs/${runId}/findings?severity=doom`);
    expect(findings.body.findings).toMatchObject([{ key: 'ghost', isNew: true }]);
    const none = await http.get(`/api/runs/${runId}/findings?severity=omen`);
    expect(none.body.findings).toEqual([]);

    const report = await http.get(`/api/runs/${runId}/report.md`);
    expect(report.type).toBe('text/markdown');
    expect(report.text).toContain('ghost');

    const stream = await http.get(`/api/runs/${runId}/stream`);
    expect(stream.type).toBe('text/event-stream');
    expect(stream.text).toContain('Looking for ghost');
    expect(stream.text).toContain('event: done');
  });

  it('rejects an invalid target and an invalid filter', async () => {
    const { http, runner } = setup();
    const bad = await http.post('/api/runs').send({ word: '' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_INPUT');
    const { body } = await http.post('/api/runs').send({ word: 'a' });
    await runner.idle();
    const filter = await http.get(`/api/runs/${body.runId}/findings?severity=bad`);
    expect(filter.status).toBe(400);
  });

  it.each(['', '/stream', '/findings', '/report.md'])(
    'returns 404 for a missing run%s',
    async (suffix) => {
      const res = await setup().http.get(`/api/runs/missing${suffix}`);
      expect(res.status).toBe(404);
    },
  );

  it('limits how often runs can be started', async () => {
    const { http, runner } = setup({ rateLimitPerMin: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i += 1) {
      statuses.push((await http.post('/api/runs').send({ word: 'a' })).status);
    }
    await runner.idle();
    expect(statuses).toEqual([202, 202, 429]);
  });
});

describe('shifts', () => {
  const create = (http: ReturnType<typeof request>) =>
    http.post('/api/shifts').send({
      name: 'Nightly',
      target: { word: 'a' },
      notify: { discordWebhook: WEBHOOK },
    });

  it('creates, lists, pauses and deletes without exposing secrets', async () => {
    const { http, send } = setup();
    const made = await create(http);
    expect(made.status).toBe(201);
    const { ownerKey, shift } = made.body;
    const auth = { 'x-owner-key': ownerKey as string };

    const listed = await http.get('/api/shifts').set(auth);
    expect(listed.body.shifts).toHaveLength(1);
    for (const res of [made, listed]) {
      expect(res.text).not.toContain('very-secret-token');
      expect(res.text).not.toContain('ownerHash');
    }

    const test = await http.post(`/api/shifts/${shift.id}/test-notify`).set(auth);
    expect(test.status).toBe(200);
    expect(send).toHaveBeenCalledOnce();

    const paused = await http
      .patch(`/api/shifts/${shift.id}`)
      .set(auth)
      .send({ active: false, notify: { discordWebhook: null } });
    expect(paused.body.shift).toMatchObject({
      active: false,
      notify: { discord: false },
    });
    const noHook = await http.post(`/api/shifts/${shift.id}/test-notify`).set(auth);
    expect(noHook.status).toBe(400);

    expect((await http.delete(`/api/shifts/${shift.id}`).set(auth)).status).toBe(204);
    expect((await http.get('/api/shifts').set(auth)).body.shifts).toEqual([]);
  });

  it('hides a shift from other owners', async () => {
    const { http } = setup();
    const first = (await create(http)).body;
    const other = (await create(http)).body.ownerKey as string;
    const path = `/api/shifts/${first.shift.id}`;

    for (const attempt of [
      http.patch(path).send({ active: false }),
      http.delete(path),
      http.get(`${path}/runs`),
      http.post(`${path}/test-notify`),
    ]) {
      expect((await attempt.set('x-owner-key', other)).status).toBe(404);
    }
    expect((await http.get('/api/shifts')).status).toBe(401);
  });

  it.each([
    { name: '', target: { word: 'a' } },
    { name: 'n', target: {} },
    { name: 'n', target: { word: 'a' }, schedule: '* * * * *' },
    { name: 'n', target: { word: 'a' }, notify: { discordWebhook: 'http://10.0.0.1/' } },
    { name: 'n', target: { word: 'a' }, active: false },
  ])('rejects invalid input %#', async (body) => {
    const res = await setup().http.post('/api/shifts').send(body);
    expect(res.status).toBe(400);
  });
});

describe('cron', () => {
  const trigger = (http: ReturnType<typeof request>, secret = SECRET) =>
    http.post('/api/cron/run-due').set('x-cron-secret', secret);

  it('requires the secret', async () => {
    expect((await trigger(setup().http, 'wrong')).status).toBe(401);
    expect((await trigger(setup({ cronSecret: undefined }).http)).status).toBe(503);
  });

  it('runs each due shift once and keeps the history', async () => {
    const { http, store, runner, send } = setup();
    const { body } = await http
      .post('/api/shifts')
      .send({ name: 'n', target: { word: 'a' }, notify: { discordWebhook: WEBHOOK } });
    // Pretend the shift was created two days ago, so it is due.
    const shift = (await store.getShift(body.shift.id))!;
    await store.createShift({
      ...shift,
      createdAt: new Date(Date.now() - 2 * 86_400_000),
    });

    const [a, b] = await Promise.all([trigger(http), trigger(http)]);
    expect(a.body.started + b.body.started).toBe(1);
    await runner.idle();
    expect(send).toHaveBeenCalledOnce();
    expect((await trigger(http)).body.started).toBe(0);

    const history = await http
      .get(`/api/shifts/${shift.id}/runs`)
      .set('x-owner-key', body.ownerKey);
    expect(history.body.runs).toMatchObject([{ trigger: 'schedule', status: 'done' }]);
  });
});
