/** The shared contract every app is built on. */
import type { ZodType } from 'zod';

/** whisper = info, omen = warning, doom = critical */
export type Severity = 'whisper' | 'omen' | 'doom';
export type RunStatus = 'queued' | 'running' | 'done' | 'failed';
export type Trigger = 'schedule' | 'manual';
export type LogLevel = 'info' | 'warn' | 'error';

export interface HealthResponse {
  status: 'ok';
  app: string;
  db: 'connected' | 'disconnected';
  version: string;
}

/** What an investigator returns. */
export interface Finding {
  /** Stable identity, used to tell new findings from old ones. */
  key: string;
  severity: Severity;
  kinds: string[];
  title: string;
  /** Plain-English explanation (Oracle or template). */
  epitaph: string;
  /** Raw facts and source links. */
  evidence: Record<string, unknown>;
  fix?: { commands?: string[]; alternative?: string; prUrl?: string };
}

export interface StoredFinding extends Finding {
  runId: string;
  /** Not present in the previous run of the same shift. */
  isNew: boolean;
}

export interface Summary {
  doom: number;
  omen: number;
  whisper: number;
  score?: number;
  /** How many items were successfully checked. */
  checked?: number;
  /** Problems that make the result incomplete. */
  warnings?: string[];
}

export interface LogEntry {
  seq: number;
  /** ISO timestamp. */
  t: string;
  level: LogLevel;
  msg: string;
}

export interface Run {
  id: string;
  shiftId?: string;
  app: string;
  trigger: Trigger;
  target: unknown;
  status: RunStatus;
  summary: Summary;
  log: LogEntry[];
  error?: string;
  startedAt: Date;
  finishedAt?: Date;
}

export interface Shift {
  id: string;
  app: string;
  name: string;
  /** SHA-256 of the owner key; the key itself is never stored. */
  ownerHash: string;
  target: unknown;
  /** Five-field cron expression, evaluated in UTC. */
  schedule: string;
  notify: { discordWebhook?: string };
  active: boolean;
  lastRunAt?: Date;
  createdAt: Date;
}

export interface Judgement {
  verdict: 'unrelated' | 'maybe' | 'relevant';
  /** 0 to 1. */
  confidence: number;
  reason: string;
}

export interface Oracle {
  /** Short plain-English text. `fallback` is returned when no AI answer is available. */
  explain(task: string, data: unknown, fallback: string): Promise<string>;
  judge(intent: string, before: string, after: string): Promise<Judgement>;
}

export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSec: number): Promise<void>;
}

export interface SafeRequestInit extends RequestInit {
  /** Raises the response size limit for this request, up to a fixed ceiling. */
  maxBytes?: number;
}

export type SafeFetch = (url: string, init?: SafeRequestInit) => Promise<Response>;

export interface RunContext {
  /** Saved with the run and streamed to the browser. */
  log(msg: string, level?: LogLevel): void;
  /** Time-limited, size-capped and blocked from private network addresses. */
  fetch: SafeFetch;
  oracle: Oracle;
  cache: Cache;
  /** Adds run-wide results that cannot be worked out from the findings. */
  setStats(stats: Pick<Summary, 'score' | 'checked' | 'warnings'>): void;
  /** Findings from the last successful run of the same shift. */
  previousFindings: Finding[];
  /** Aborted when the run takes too long. */
  signal: AbortSignal;
}

export type Investigator<TTarget> = (
  target: TTarget,
  ctx: RunContext,
) => Promise<Finding[]>;

export interface MorningReport {
  app: string;
  shiftName: string;
  runId: string;
  summary: Summary;
  newFindings: Finding[];
  /** Link to the report page. */
  url: string;
}

export interface Notifier {
  send(report: MorningReport): Promise<void>;
}

export interface ShiftAppDefinition<TTarget = unknown> {
  name: string;
  targetSchema: ZodType<TTarget>;
  investigator: Investigator<TTarget>;
  /** Overall 0 to 100 score for a run, if the app has one. */
  score?: (findings: Finding[]) => number;
  notifiers?: Notifier[];
}

/** Keeps the target type linked between the schema and the investigator. */
export function defineShiftApp<TTarget>(
  definition: ShiftAppDefinition<TTarget>,
): ShiftAppDefinition<TTarget> {
  return definition;
}
