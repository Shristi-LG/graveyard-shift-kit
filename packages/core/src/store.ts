import type { LogEntry, Run, Severity, Shift, StoredFinding } from './types';

export const MAX_LOG_LINES = 500;

/** Everything the kit saves. Implemented in memory here and with MongoDB in @gsk/server. */
export interface Store {
  createRun(run: Run): Promise<void>;
  getRun(id: string): Promise<Run | null>;
  updateRun(id: string, patch: Partial<Omit<Run, 'id' | 'log'>>): Promise<void>;
  appendLog(id: string, entry: LogEntry): Promise<void>;
  saveFindings(findings: StoredFinding[]): Promise<void>;
  getFindings(runId: string, severity?: Severity): Promise<StoredFinding[]>;
  getLastDoneRun(shiftId: string): Promise<Run | null>;
  /** Newest first. */
  listRuns(shiftId: string, limit: number): Promise<Run[]>;
  /** Marks runs left over from a stopped server as failed. */
  failUnfinishedRuns(reason: string): Promise<void>;

  createShift(shift: Shift): Promise<void>;
  getShift(id: string): Promise<Shift | null>;
  listShifts(ownerHash: string): Promise<Shift[]>;
  listActiveShifts(): Promise<Shift[]>;
  updateShift(
    id: string,
    patch: Pick<Partial<Shift>, 'active' | 'notify'>,
  ): Promise<void>;
  /** Sets lastRunAt only if nobody else has since; prevents duplicate runs. */
  claimShift(id: string, previous: Date | undefined, now: Date): Promise<boolean>;
  /** Also deletes the shift's runs and findings. */
  deleteShift(id: string): Promise<void>;

  cacheGet(key: string): Promise<unknown>;
  cacheSet(key: string, value: unknown, ttlSec: number): Promise<void>;
}

/** Used in tests and when no database is configured. Data is lost on restart. */
export function createMemoryStore({ maxRuns = 200 } = {}): Store {
  const runs = new Map<string, Run>();
  const findings = new Map<string, StoredFinding[]>();
  const shifts = new Map<string, Shift>();
  const cache = new Map<string, { value: unknown; expires: number }>();
  // Copies keep callers from changing stored data by accident.
  const copy = <T>(value: T): T => structuredClone(value);

  const removeRun = (id: string) => {
    runs.delete(id);
    findings.delete(id);
  };

  const shiftRuns = (shiftId: string) =>
    [...runs.values()].filter((run) => run.shiftId === shiftId).reverse(); // insertion order is oldest first

  return {
    async createRun(run) {
      runs.set(run.id, copy(run));
      // Drop the oldest finished runs so memory cannot grow without limit.
      for (const [id, old] of runs) {
        if (runs.size <= maxRuns) break;
        if (old.status === 'done' || old.status === 'failed') removeRun(id);
      }
    },
    async getRun(id) {
      return copy(runs.get(id) ?? null);
    },
    async updateRun(id, patch) {
      const run = runs.get(id);
      if (run) Object.assign(run, copy(patch));
    },
    async appendLog(id, entry) {
      const log = runs.get(id)?.log;
      log?.push(copy(entry));
      if (log && log.length > MAX_LOG_LINES) log.shift();
    },
    async saveFindings(items) {
      for (const item of items) {
        const list = findings.get(item.runId) ?? [];
        list.push(copy(item));
        findings.set(item.runId, list);
      }
    },
    async getFindings(runId, severity) {
      const list = findings.get(runId) ?? [];
      return copy(severity ? list.filter((f) => f.severity === severity) : list);
    },
    async getLastDoneRun(shiftId) {
      return copy(shiftRuns(shiftId).find((run) => run.status === 'done') ?? null);
    },
    async listRuns(shiftId, limit) {
      return copy(shiftRuns(shiftId).slice(0, limit));
    },
    async failUnfinishedRuns(reason) {
      for (const run of runs.values()) {
        if (run.status === 'queued' || run.status === 'running') {
          Object.assign(run, { status: 'failed', error: reason, finishedAt: new Date() });
        }
      }
    },

    async createShift(shift) {
      shifts.set(shift.id, copy(shift));
    },
    async getShift(id) {
      return copy(shifts.get(id) ?? null);
    },
    async listShifts(ownerHash) {
      return copy([...shifts.values()].filter((s) => s.ownerHash === ownerHash));
    },
    async listActiveShifts() {
      return copy([...shifts.values()].filter((s) => s.active));
    },
    async updateShift(id, patch) {
      const shift = shifts.get(id);
      if (shift) Object.assign(shift, copy(patch));
    },
    async claimShift(id, previous, now) {
      const shift = shifts.get(id);
      if (!shift || shift.lastRunAt?.getTime() !== previous?.getTime()) return false;
      shift.lastRunAt = now;
      return true;
    },
    async deleteShift(id) {
      shifts.delete(id);
      for (const run of shiftRuns(id)) removeRun(run.id);
    },

    async cacheGet(key) {
      const hit = cache.get(key);
      if (!hit || hit.expires <= Date.now()) {
        cache.delete(key);
        return null;
      }
      return copy(hit.value);
    },
    async cacheSet(key, value, ttlSec) {
      cache.set(key, { value: copy(value), expires: Date.now() + ttlSec * 1000 });
    },
  };
}

export function storeCache(store: Store) {
  return {
    get: async <T>(key: string) => ((await store.cacheGet(key)) ?? null) as T | null,
    set: (key: string, value: unknown, ttlSec: number) =>
      store.cacheSet(key, value, ttlSec),
  };
}
