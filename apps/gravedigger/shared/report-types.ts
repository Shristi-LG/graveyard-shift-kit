/** The shape of a Gravedigger finding's evidence, used by server and client. */
import type { Severity } from '@gsk/core';

export type Status = 'Dead' | 'Cursed' | 'Zombie' | 'Ghost';

export type SignalKind = 'deprecated' | 'archived' | 'vulnerable' | 'stale' | 'outdated';

export interface Signal {
  kind: SignalKind;
  status: Status;
  severity: Severity;
  points: number;
  /** One plain sentence. */
  detail: string;
  /** Where to check it. */
  url: string;
}

export interface GraveEvidence {
  name: string;
  version: string;
  latest: string;
  /** True when the version came from a lockfile. */
  exact: boolean;
  dev: boolean;
  status: Status;
  score: number;
  signals: Signal[];
}
