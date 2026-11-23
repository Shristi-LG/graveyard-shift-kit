---
inclusion: always
---
# Skeleton contract (shared types; apps must never change these)

These types live in `packages/core/src/types.ts`. Changing them requires updating both apps and
the template, so only do it when the developer explicitly asks.

```ts
export type Severity = 'whisper' | 'omen' | 'doom';          // info | warning | critical
export type RunStatus = 'queued' | 'running' | 'done' | 'failed';
export type Trigger = 'schedule' | 'manual';

export interface Finding {
  key: string;                         // gravedigger: package name; banshee: url#selector
  severity: Severity;
  kinds: string[];                     // e.g. ['deprecated', 'vulnerable']
  title: string;
  epitaph: string;                     // plain-English explanation (Oracle or template)
  evidence: Record<string, unknown>;   // raw facts + source links
  fix?: { commands?: string[]; alternative?: string; prUrl?: string };
}

export interface RunContext {
  log(msg: string, level?: 'info' | 'warn' | 'error'): void;  // streams to the browser (SSE)
  fetch(url: string, init?: RequestInit): Promise<Response>;  // 10 s timeout, 2 MB cap, SSRF-safe
  oracle: Oracle;
  cache: { get<T>(k: string): Promise<T | null>; set(k: string, v: unknown, ttlSec: number): Promise<void> };
  previousFindings: Finding[];         // from the last run of the same shift (for "new" detection)
}

export type Investigator<TTarget> = (target: TTarget, ctx: RunContext) => Promise<Finding[]>;

export interface Oracle {
  explain(task: string, data: unknown): Promise<string>;                 // short plain-English text
  judge(intent: string, before: string, after: string):
    Promise<{ verdict: 'unrelated' | 'maybe' | 'relevant'; confidence: number; reason: string }>;
}

export interface ShiftAppDefinition<TTarget> {
  name: string;                        // 'gravedigger' | 'banshee' | ...
  targetSchema: import('zod').ZodType<TTarget>;
  investigator: Investigator<TTarget>;
  notifiers?: Notifier[];
}

export interface Notifier {
  send(report: MorningReport): Promise<void>;
}

export interface MorningReport {
  app: string;
  shiftName: string;
  runId: string;
  summary: { doom: number; omen: number; whisper: number; score?: number };
  newFindings: Finding[];
  url: string;                         // link to the report page
}
```

## Investigator rules
- Handle errors per item: one failing package or page must never fail the whole run.
- Log progress often with `ctx.log()`; messages may be spooky but must stay understandable.
- Use `ctx.fetch()` only, never global `fetch`, so timeouts and SSRF protection apply.
- Call `ctx.oracle` only for new or changed items, to keep AI costs low.
