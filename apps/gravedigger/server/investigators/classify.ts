/** Turns facts about a package into signals, a score and a status. Pure functions. */
import { classify, type Severity } from '@gsk/core';
import semver from 'semver';
import type { Signal, Status } from '../../shared/report-types';

export const STALE_MONTHS = 24;

export interface Facts {
  name: string;
  version: string;
  latest: string;
  latestDeprecated?: boolean;
  /** The deprecation message of the installed version. */
  deprecated?: string;
  /** Address of the source repository when it is archived. */
  archivedRepo?: string;
  /** Publish time of the newest release. */
  lastRelease?: Date;
  vulnerabilities: Vulnerability[];
}

export interface Vulnerability {
  id: string;
  level: 'critical' | 'high' | 'moderate' | 'low' | 'unrated';
  summary: string;
  /** First version that fixes it, if any. */
  fixed?: string;
}

const npmPage = (name: string, version: string) =>
  `https://www.npmjs.com/package/${name}/v/${version}`;

/** Ends outside text with a full stop, so sentences can be joined. */
const sentence = (text: string) => {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

const isSerious = (v: Vulnerability) => v.level === 'critical' || v.level === 'high';

export function findSignals(facts: Facts, now: Date): Signal[] {
  const { name, version, latest } = facts;
  const signals: Signal[] = [];

  if (facts.deprecated !== undefined) {
    signals.push({
      kind: 'deprecated',
      status: 'Dead',
      severity: 'doom',
      points: 60,
      detail: sentence(
        `Version ${version} is marked deprecated on npm: ${facts.deprecated.slice(0, 300)}`,
      ),
      url: npmPage(name, version),
    });
  }
  if (facts.archivedRepo) {
    signals.push({
      kind: 'archived',
      status: 'Dead',
      severity: 'doom',
      points: 50,
      detail: 'Its source repository is archived, so no more fixes are expected.',
      url: facts.archivedRepo,
    });
  }
  if (facts.vulnerabilities.length > 0) {
    // Only the worst vulnerability sets the points.
    const serious = facts.vulnerabilities.filter(isSerious);
    const worst = serious[0] ?? facts.vulnerabilities[0]!;
    const count = facts.vulnerabilities.length;
    signals.push({
      kind: 'vulnerable',
      status: 'Cursed',
      severity: serious.length ? 'doom' : 'omen',
      points: serious.length ? 50 : 25,
      detail: sentence(
        `${count} known ${count === 1 ? 'vulnerability' : 'vulnerabilities'}; the worst is ${worst.level}: ${worst.summary.slice(0, 200)}`,
      ),
      url: `https://osv.dev/vulnerability/${encodeURIComponent(worst.id)}`,
    });
  }
  if (facts.lastRelease) {
    const limit = new Date(now);
    limit.setUTCMonth(limit.getUTCMonth() - STALE_MONTHS);
    if (facts.lastRelease < limit) {
      signals.push({
        kind: 'stale',
        status: 'Zombie',
        severity: 'omen',
        points: 25,
        detail: `No new release since ${facts.lastRelease.toISOString().slice(0, 10)}.`,
        url: npmPage(name, latest),
      });
    }
  }
  if (semver.valid(version) && semver.valid(latest)) {
    const behind = semver.major(latest) - semver.major(version);
    if (behind >= 1) {
      signals.push({
        kind: 'outdated',
        status: 'Ghost',
        severity: behind >= 2 ? 'omen' : 'whisper',
        points: behind >= 2 ? 15 : 5,
        detail: `${behind} major ${behind === 1 ? 'version' : 'versions'} behind the latest, ${latest}.`,
        url: npmPage(name, latest),
      });
    }
  }
  return signals;
}

export function scoreOf(signals: readonly Signal[]): number {
  return Math.min(
    100,
    signals.reduce((sum, signal) => sum + signal.points, 0),
  );
}

const STATUS_ORDER: Status[] = ['Dead', 'Cursed', 'Zombie', 'Ghost'];

export function statusOf(signals: readonly Signal[]): Status | 'Alive' {
  return (
    STATUS_ORDER.find((status) => signals.some((s) => s.status === status)) ?? 'Alive'
  );
}

/** Problems in development-only packages are never worse than an omen. */
export function severityOf(signals: readonly Signal[], dev: boolean): Severity | null {
  const severity = classify(signals.map((signal) => signal.severity));
  return dev && severity === 'doom' ? 'omen' : severity;
}

/** The average score of all checked packages; healthy ones count as 0. */
export function zombieScore(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

/** Commands that upgrade away from a problem. Empty when upgrading cannot help. */
export function fixCommands(
  facts: Facts,
  { alias, dev }: { alias: string; dev: boolean },
): string[] {
  const deprecated = facts.deprecated !== undefined;
  const flag = dev ? ' --save-dev' : '';
  const spec = (version: string) =>
    alias === facts.name
      ? `${alias}@${version}`
      : `${alias}@npm:${facts.name}@${version}`;

  const behind =
    semver.valid(facts.version) && semver.valid(facts.latest)
      ? semver.lt(facts.version, facts.latest)
      : false;
  if (!behind) return [];

  const fixes = facts.vulnerabilities.map((v) => v.fixed);
  const known = fixes.filter((f): f is string => Boolean(f && semver.valid(f)));
  const outdated = semver.major(facts.latest) > semver.major(facts.version);

  // The smallest version that fixes every vulnerability.
  if (known.length > 0 && known.length === fixes.length && !deprecated) {
    return [`npm install ${spec(semver.rsort(known)[0]!)}${flag}`];
  }
  // Moving to a deprecated release would not help.
  if (facts.latestDeprecated) return [];
  if (outdated || deprecated || known.length > 0) {
    return [`npm install ${spec(facts.latest)}${flag}`];
  }
  return [];
}
