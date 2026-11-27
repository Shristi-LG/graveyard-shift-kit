/** Executes runs in the background and reports their progress. */
import { randomUUID } from 'node:crypto';
import { findingSchema, markNew, summarize } from './findings';
import { discordNotifier } from './notifiers';
import { createSafeFetch } from './safe-fetch';
import { MAX_LOG_LINES, storeCache, type Store } from './store';
import type {
  Finding,
  LogEntry,
  LogLevel,
  Notifier,
  Oracle,
  Run,
  SafeFetch,
  Shift,
  ShiftAppDefinition,
} from './types';

export type RunEvent = { type: 'log'; entry: LogEntry } | { type: 'done'; run: Run };
type Listener = (event: RunEvent) => void;

export class QueueFullError extends Error {
  override name = 'QueueFullError';
}

export interface RunnerOptions<TTarget> {
  app: ShiftAppDefinition<TTarget>;
  store: Store;
  oracle: Oracle;
  fetch?: SafeFetch;
  publicBaseUrl?: string;
  /** Runs executing at the same time. */
  concurrency?: number;
  /** Manual runs allowed to wait. Scheduled runs always queue. */
  maxQueued?: number;
  timeoutMs?: number;
  webhookNotifier?: (url: string) => Notifier;
}

export interface Runner {
  start(target: unknown, options?: { shift?: Shift }): Promise<Run>;
  /**
   * Listens for new events. `replay` holds the lines already logged by an
   * unfinished run, so a late listener misses nothing.
   */
  subscribe(
    runId: string,
    listener: Listener,
  ): { replay: LogEntry[]; unsubscribe: () => void };
  /** Resolves when nothing is running or waiting. */
  idle(): Promise<void>;
}

const message = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

export function createRunner<TTarget>({
  app,
  store,
  oracle,
  fetch: safeFetch = createSafeFetch(),
  publicBaseUrl = 'http://localhost:3000',
  concurrency = 3,
  maxQueued = 20,
  timeoutMs = 5 * 60_000,
  webhookNotifier = discordNotifier,
}: RunnerOptions<TTarget>): Runner {
  const listeners = new Map<string, Set<Listener>>();
  const liveLogs = new Map<string, LogEntry[]>();
  const queue: (() => Promise<void>)[] = [];
  const idleWaiters: (() => void)[] = [];
  let active = 0;
  let reserved = 0; // manual runs being saved but not yet queued

  function emit(runId: string, event: RunEvent) {
    for (const listener of listeners.get(runId) ?? []) listener(event);
  }

  function pump() {
    while (active < concurrency && queue.length > 0) {
      active += 1;
      void queue.shift()!().finally(() => {
        active -= 1;
        pump();
      });
    }
    if (active === 0 && queue.length === 0) {
      for (const resolve of idleWaiters.splice(0)) resolve();
    }
  }

  async function execute(run: Run, target: TTarget, shift?: Shift) {
    let stats: Pick<Run['summary'], 'score' | 'checked' | 'warnings'> = {};
    const abort = new AbortController();
    let seq = 0;
    let closed = false;
    // Log lines are saved one after another so they stay in order.
    let writes: Promise<void> = Promise.resolve();

    const log = (msg: string, level: LogLevel = 'info') => {
      if (closed) return;
      const entry = {
        seq: seq++,
        t: new Date().toISOString(),
        level,
        msg: msg.slice(0, 1000),
      };
      writes = writes
        .then(() => store.appendLog(run.id, entry))
        .catch((error) => console.error('[runner] Could not save log:', message(error)));
      const live = liveLogs.get(run.id);
      live?.push(entry);
      if (live && live.length > MAX_LOG_LINES) live.shift();
      emit(run.id, { type: 'log', entry });
    };

    let result: Partial<Run>;
    try {
      await store.updateRun(run.id, { status: 'running' });
      const previousRun = shift ? await store.getLastDoneRun(shift.id) : null;
      const previousFindings = previousRun ? await store.getFindings(previousRun.id) : [];

      let timer: NodeJS.Timeout | undefined;
      const timedOut = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          abort.abort();
          reject(new Error('The run took too long and was stopped'));
        }, timeoutMs);
      });
      const raw = await Promise.race([
        app.investigator(target, {
          log,
          fetch: (url, init = {}) =>
            safeFetch(url, {
              ...init,
              signal: init.signal
                ? AbortSignal.any([init.signal, abort.signal])
                : abort.signal,
            }),
          oracle,
          cache: storeCache(store),
          setStats: (next) => (stats = { ...stats, ...next }),
          previousFindings,
          signal: abort.signal,
        }),
        timedOut,
      ]).finally(() => clearTimeout(timer));

      // One malformed finding must not lose the rest.
      const valid: Finding[] = [];
      for (const item of raw) {
        const parsed = findingSchema.safeParse(item);
        if (parsed.success) valid.push(parsed.data);
        else log('Skipped a malformed finding', 'warn');
      }
      const findings = markNew(valid, previousFindings).map((f) => ({
        ...f,
        runId: run.id,
      }));
      await store.saveFindings(findings);

      const summary = { ...summarize(findings), ...stats };
      if (app.score) summary.score = app.score(findings);

      if (shift) {
        await notify(
          run,
          shift,
          summary,
          findings.filter((f) => f.isNew),
          log,
        );
      }
      log(`The shift is over: ${findings.length} finding(s).`);
      result = { status: 'done', summary };
    } catch (error) {
      abort.abort();
      log(`The run failed: ${message(error)}`, 'error');
      result = { status: 'failed', error: message(error) };
    }

    closed = true;
    const finished = { ...run, ...result, finishedAt: new Date() };
    try {
      await writes;
      await store.updateRun(run.id, {
        status: finished.status,
        summary: finished.summary,
        error: finished.error,
        finishedAt: finished.finishedAt,
      });
    } catch (error) {
      console.error('[runner] Could not save the run:', message(error));
    }
    emit(run.id, { type: 'done', run: finished });
    listeners.delete(run.id);
    liveLogs.delete(run.id);
  }

  async function notify(
    run: Run,
    shift: Shift,
    summary: Run['summary'],
    newFindings: Finding[],
    log: (msg: string, level?: LogLevel) => void,
  ) {
    // Only wake someone for something new that is at least an omen.
    if (!newFindings.some((f) => f.severity !== 'whisper')) return;
    const report = {
      app: app.name,
      shiftName: shift.name,
      runId: run.id,
      summary,
      newFindings,
      url: new URL(`/?run=${run.id}`, publicBaseUrl).href,
    };
    const notifiers = [...(app.notifiers ?? [])];
    try {
      if (shift.notify.discordWebhook) {
        notifiers.push(webhookNotifier(shift.notify.discordWebhook));
      }
    } catch (error) {
      log(`Notification skipped: ${message(error)}`, 'warn');
    }
    for (const notifier of notifiers) {
      try {
        await notifier.send(report);
      } catch (error) {
        log(`A notification could not be sent: ${message(error)}`, 'warn');
      }
    }
  }

  return {
    async start(input, { shift } = {}) {
      const target = app.targetSchema.parse(input);
      if (!shift) {
        const waiting = queue.length + reserved - Math.max(0, concurrency - active);
        if (waiting >= maxQueued) {
          throw new QueueFullError('Too many runs are waiting. Try again soon.');
        }
        reserved += 1;
      }
      const run: Run = {
        id: randomUUID(),
        shiftId: shift?.id,
        app: app.name,
        trigger: shift ? 'schedule' : 'manual',
        target,
        status: 'queued',
        summary: { doom: 0, omen: 0, whisper: 0 },
        log: [],
        startedAt: new Date(),
      };
      try {
        await store.createRun(run);
      } finally {
        if (!shift) reserved -= 1;
      }
      liveLogs.set(run.id, []);
      queue.push(() => execute(run, target, shift));
      // Let the caller subscribe before any event is sent.
      setImmediate(pump);
      return run;
    },

    subscribe(runId, listener) {
      const set = listeners.get(runId) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(runId, set);
      return {
        replay: [...(liveLogs.get(runId) ?? [])],
        unsubscribe() {
          set.delete(listener);
          if (set.size === 0 && listeners.get(runId) === set) listeners.delete(runId);
        },
      };
    },

    idle() {
      return new Promise((resolve) => {
        if (active === 0 && queue.length === 0 && reserved === 0) resolve();
        else idleWaiters.push(resolve);
      });
    },
  };
}
