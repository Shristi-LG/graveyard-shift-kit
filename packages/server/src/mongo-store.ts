/** The Store interface backed by MongoDB. */
import {
  MAX_LOG_LINES,
  type Run,
  type Shift,
  type Store,
  type StoredFinding,
} from '@gsk/core';
import { Schema, type Connection } from 'mongoose';

const Mixed = Schema.Types.Mixed;
// minimize: false keeps empty objects such as `evidence: {}`.
const options = { versionKey: false, minimize: false } as const;

const runSchema = new Schema(
  {
    _id: String,
    shiftId: String,
    app: String,
    trigger: String,
    target: Mixed,
    status: String,
    summary: Mixed,
    log: [Mixed],
    error: String,
    startedAt: Date,
    finishedAt: Date,
  },
  options,
);
runSchema.index({ shiftId: 1, startedAt: -1 });

const findingSchema = new Schema(
  {
    runId: String,
    key: String,
    severity: String,
    kinds: [String],
    title: String,
    epitaph: String,
    evidence: Mixed,
    fix: Mixed,
    isNew: Boolean,
  },
  // `isNew` is also a Mongoose property name; documents are only read as plain objects.
  { ...options, suppressReservedKeysWarning: true },
);
findingSchema.index({ runId: 1, severity: 1 });

const shiftSchema = new Schema(
  {
    _id: String,
    app: String,
    name: String,
    ownerHash: String,
    target: Mixed,
    schedule: String,
    notify: Mixed,
    active: Boolean,
    lastRunAt: Date,
    createdAt: Date,
  },
  options,
);
shiftSchema.index({ ownerHash: 1 });
shiftSchema.index({ active: 1, lastRunAt: 1 });

const cacheSchema = new Schema({ _id: String, value: Mixed, expiresAt: Date }, options);
// MongoDB deletes expired entries by itself.
cacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type Raw = Record<string, unknown>;

/** Converts a database document into a plain object with `id` and without nulls. */
function plain<T>({ _id, ...rest }: Raw): T {
  const entries = Object.entries(rest).filter(([, value]) => value != null);
  return { id: _id, ...Object.fromEntries(entries) } as T;
}

const toRun = (doc: Raw): Run => {
  const run = plain<Run>(doc);
  return { ...run, log: run.log ?? [] };
};

const toShift = (doc: Raw): Shift => {
  const shift = plain<Shift>(doc);
  return { ...shift, notify: shift.notify ?? {} };
};

function toFinding(raw: Raw): StoredFinding {
  const { id: _id, ...finding } = plain<StoredFinding & { id: unknown }>(raw);
  return finding;
}

export async function createMongoStore(connection: Connection): Promise<Store> {
  const Runs = connection.model('Run', runSchema, 'runs');
  const Findings = connection.model('Finding', findingSchema, 'findings');
  const Shifts = connection.model('Shift', shiftSchema, 'shifts');
  const CacheEntries = connection.model('CacheEntry', cacheSchema, 'cache');
  await Promise.all([Runs, Findings, Shifts, CacheEntries].map((m) => m.init()));

  return {
    async createRun({ id, ...run }) {
      await Runs.create({ _id: id, ...run });
    },
    async getRun(id) {
      const doc = await Runs.findById(id).lean<Raw>();
      return doc ? toRun(doc) : null;
    },
    async updateRun(id, patch) {
      await Runs.updateOne({ _id: id }, { $set: patch }, { ignoreUndefined: true });
    },
    async appendLog(id, entry) {
      await Runs.updateOne(
        { _id: id },
        { $push: { log: { $each: [entry], $slice: -MAX_LOG_LINES } } },
      );
    },
    async saveFindings(findings) {
      if (findings.length > 0) await Findings.insertMany(findings);
    },
    async getFindings(runId, severity) {
      const filter = severity ? { runId, severity } : { runId };
      const docs = await Findings.find(filter).sort({ _id: 1 }).lean<Raw[]>();
      return docs.map(toFinding);
    },
    async getLastDoneRun(shiftId) {
      const doc = await Runs.findOne({ shiftId, status: 'done' })
        .sort({ startedAt: -1 })
        .lean<Raw>();
      return doc ? toRun(doc) : null;
    },
    async listRuns(shiftId, limit) {
      const docs = await Runs.find({ shiftId })
        .sort({ startedAt: -1 })
        .limit(limit)
        .lean<Raw[]>();
      return docs.map(toRun);
    },
    async failUnfinishedRuns(reason) {
      await Runs.updateMany(
        { status: { $in: ['queued', 'running'] } },
        { $set: { status: 'failed', error: reason, finishedAt: new Date() } },
      );
    },

    async createShift({ id, ...shift }) {
      await Shifts.create({ _id: id, ...shift });
    },
    async getShift(id) {
      const doc = await Shifts.findById(id).lean<Raw>();
      return doc ? toShift(doc) : null;
    },
    async listShifts(ownerHash) {
      const docs = await Shifts.find({ ownerHash }).sort({ createdAt: 1 }).lean<Raw[]>();
      return docs.map(toShift);
    },
    async listActiveShifts() {
      const docs = await Shifts.find({ active: true }).lean<Raw[]>();
      return docs.map(toShift);
    },
    async updateShift(id, patch) {
      await Shifts.updateOne({ _id: id }, { $set: patch });
    },
    async claimShift(id, previous, now) {
      // The filter and update happen in one step, so only one caller can win.
      const result = await Shifts.updateOne(
        { _id: id, lastRunAt: previous ?? null },
        { $set: { lastRunAt: now } },
      );
      return result.modifiedCount === 1;
    },
    async deleteShift(id) {
      const runs = await Runs.find({ shiftId: id }, { _id: 1 }).lean<Raw[]>();
      await Findings.deleteMany({ runId: { $in: runs.map((run) => String(run._id)) } });
      await Runs.deleteMany({ shiftId: id });
      await Shifts.deleteOne({ _id: id });
    },

    async cacheGet(key) {
      const doc = await CacheEntries.findOne({
        _id: key,
        expiresAt: { $gt: new Date() },
      }).lean<Raw>();
      return doc?.value ?? null;
    },
    async cacheSet(key, value, ttlSec) {
      await CacheEntries.updateOne(
        { _id: key },
        { $set: { value, expiresAt: new Date(Date.now() + ttlSec * 1000) } },
        { upsert: true },
      );
    },
  };
}
