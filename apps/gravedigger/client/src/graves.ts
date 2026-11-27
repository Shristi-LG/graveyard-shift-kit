import type { Severity, StoredFinding } from '@gsk/core';
import type { GraveEvidence } from '../../shared/report-types';

/** Everything one tombstone shows. */
export interface Grave extends GraveEvidence {
  severity: Severity;
  epitaph: string;
  commands: string[];
  isNew?: boolean;
}

const RANK: Record<Severity, number> = { doom: 3, omen: 2, whisper: 1 };

export function toGraves(findings: StoredFinding[]): Grave[] {
  return findings
    .map((finding) => ({
      ...(finding.evidence as unknown as GraveEvidence),
      severity: finding.severity,
      epitaph: finding.epitaph,
      commands: finding.fix?.commands ?? [],
    }))
    .sort(
      (a, b) =>
        RANK[b.severity] - RANK[a.severity] ||
        b.score - a.score ||
        a.name.localeCompare(b.name),
    );
}
