import { z } from 'zod';
import type { Finding, Severity, Summary } from './types';

const RANK: Record<Severity, number> = { whisper: 1, omen: 2, doom: 3 };

export const findingSchema = z.object({
  key: z.string().min(1).max(500),
  severity: z.enum(['whisper', 'omen', 'doom']),
  kinds: z.array(z.string().max(50)).max(20),
  title: z.string().min(1).max(500),
  epitaph: z.string().max(2000),
  evidence: z.record(z.string(), z.unknown()),
  fix: z
    .object({
      commands: z.array(z.string().max(500)).max(20).optional(),
      alternative: z.string().max(500).optional(),
      prUrl: z.string().max(500).optional(),
    })
    .optional(),
});

/** The highest severity among the signals, or null when there are none. */
export function classify(signals: readonly Severity[]): Severity | null {
  return signals.reduce<Severity | null>(
    (worst, next) => (worst === null || RANK[next] > RANK[worst] ? next : worst),
    null,
  );
}

/** Sort order: most severe first, then by key. */
export function compareFindings(a: Finding, b: Finding): number {
  return RANK[b.severity] - RANK[a.severity] || a.key.localeCompare(b.key);
}

export function summarize(findings: readonly Finding[]): Summary {
  const summary: Summary = { doom: 0, omen: 0, whisper: 0 };
  for (const finding of findings) summary[finding.severity] += 1;
  return summary;
}

/**
 * Keeps one finding per key (the most severe) and marks those that
 * were not in the previous run.
 */
export function markNew(
  findings: readonly Finding[],
  previous: readonly Finding[],
): (Finding & { isNew: boolean })[] {
  const seen = new Set(previous.map((f) => f.key));
  const unique = new Map<string, Finding>();
  for (const finding of [...findings].sort(compareFindings)) {
    if (!unique.has(finding.key)) unique.set(finding.key, finding);
  }
  return [...unique.values()].map((f) => ({ ...f, isNew: !seen.has(f.key) }));
}
