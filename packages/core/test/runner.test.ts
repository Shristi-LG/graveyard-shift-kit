import {
  createMemoryStore,
  createOracle,
  createRunner,
  defineShiftApp,
  QueueFullError,
  type Finding,
  type Investigator,
  type MorningReport,
  type RunEvent,
  type RunnerOptions,
  type Shift,
} from '@gsk/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const finding = (key: string, severity: Finding['severity'] = 'doom'): Finding => ({
  key,
  severity,
  kinds: [],
  title: key,
  epitaph: key,
  evidence: {},
});

const shift: Shift = {
  id: 's1',
  app: 'fake',
  name: 'Nightly',
  ownerHash: 'h',
  target: {},
  schedule: '0 0 * * *',
  notify: { discordWebhook: 'https://discord.com/api/webhooks/1/a' },
  active: true,
  createdAt: new Date(),
};

function setup(
  investigator: Investigator<object>,
  options: Partial<RunnerOptions<object>> = {},
) {
  const store = createMemoryStore();
  const sent: MorningReport[] = [];
  const runner = createRunner({
    app: defineShiftApp({
      name: 'fake',
      targetSchema: z.custom<object>(),
      investigator,
    }),
    store,
    oracle: createOracle(),
    webhookNotifier: () => ({ send: async (r) => void sent.push(r) }),
    ...options,
  });
  return { store, runner, sent };
}

describe('runner', () => {
  it('runs an investigator end to end and streams its log', async () => {
    const { store, runner } = setup(async (_target, ctx) => {
      ctx.log('first');
      ctx.log('second', 'warn');
      return [finding('a'), finding('b', 'omen')];
    });
    const { id } = await runner.start({});
    const events: RunEvent[] = [];
    runner.subscribe(id, (event) => events.push(event));
    await runner.idle();

    const run = await store.getRun(id);
    expect(run?.status).toBe('done');
    expect(run?.summary).toEqual({ doom: 1, omen: 1, whisper: 0 });
    expect(run?.log.map((l) => l.seq)).toEqual([0, 1, 2]);
    expect(events.map((e) => (e.type === 'log' ? e.entry.msg : e.type))).toEqual([
      'first',
      'second',
      'The shift is over: 2 finding(s).',
      'done',
    ]);
    expect(await store.getFindings(id)).toHaveLength(2);
  });

  it('records a failure without crashing', async () => {
    const { store, runner } = setup(async () => {
      throw new Error('boom');
    });
    const { id } = await runner.start({});
    await runner.idle();
    expect(await store.getRun(id)).toMatchObject({ status: 'failed', error: 'boom' });
  });

  it('stops a run that takes too long', async () => {
    const { store, runner } = setup(() => new Promise<Finding[]>(() => {}), {
      timeoutMs: 20,
    });
    const { id } = await runner.start({});
    await runner.idle();
    expect((await store.getRun(id))?.error).toMatch(/too long/);
  });

  it('keeps good findings when one is malformed', async () => {
    const { store, runner } = setup(async () => [finding('a'), {} as Finding]);
    const { id } = await runner.start({});
    await runner.idle();
    expect(await store.getFindings(id)).toHaveLength(1);
  });

  it('notifies a shift only about new problems', async () => {
    let results = [finding('a')];
    const { runner, sent, store } = setup(async () => results);

    await runner.start({}, { shift });
    await runner.idle();
    await runner.start({}, { shift });
    await runner.idle();
    expect(sent).toHaveLength(1); // nothing new the second night

    results = [finding('a'), finding('b'), finding('c', 'whisper')];
    const third = await runner.start({}, { shift });
    await runner.idle();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.newFindings.map((f) => f.key)).toEqual(['b', 'c']);
    expect((await store.getRun(third.id))?.trigger).toBe('schedule');
  });

  it('does not notify about whispers or manual runs', async () => {
    const whispers = setup(async () => [finding('a', 'whisper')]);
    await whispers.runner.start({}, { shift });
    await whispers.runner.idle();
    const manual = setup(async () => [finding('a')]);
    await manual.runner.start({});
    await manual.runner.idle();
    expect([...whispers.sent, ...manual.sent]).toHaveLength(0);
  });

  it('finishes the run when a notification fails', async () => {
    const { store, runner } = setup(async () => [finding('a')], {
      webhookNotifier: () => ({
        send: async () => {
          throw new Error('no');
        },
      }),
    });
    const { id } = await runner.start({}, { shift });
    await runner.idle();
    expect((await store.getRun(id))?.status).toBe('done');
  });

  it('limits running and waiting manual runs', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let active = 0;
    let peak = 0;
    const { runner } = setup(
      async () => {
        peak = Math.max(peak, ++active);
        await gate;
        active -= 1;
        return [];
      },
      { concurrency: 2, maxQueued: 1 },
    );
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => runner.start({})),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected?.reason).toBeInstanceOf(QueueFullError);
    await new Promise((resolve) => setTimeout(resolve, 10));
    release();
    await runner.idle();
    expect(peak).toBe(2);
  });
});
