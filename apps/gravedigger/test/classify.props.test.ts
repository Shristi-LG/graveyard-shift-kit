import * as fc from 'fast-check';
import semver from 'semver';
import { describe, expect, it } from 'vitest';
import {
  findSignals,
  scoreOf,
  severityOf,
  statusOf,
  zombieScore,
  type Facts,
} from '../server/investigators/classify';
import { resolveVersion } from '../server/investigators/manifest';

const RUNS = { numRuns: 1000 };
const NOW = new Date('2026-11-01T00:00:00Z');

const version = fc
  .tuple(fc.nat(8), fc.nat(20), fc.nat(20))
  .map((parts) => parts.join('.'));
const vulnerability = fc.record({
  id: fc.constant('GHSA-test'),
  level: fc.constantFrom('critical', 'high', 'moderate', 'low', 'unrated' as const),
  summary: fc.constant('s'),
});
const facts: fc.Arbitrary<Facts> = fc.record({
  name: fc.constant('pkg'),
  version,
  latest: version,
  deprecated: fc.option(fc.string(), { nil: undefined }),
  archivedRepo: fc.option(fc.constant('https://github.com/a/b'), { nil: undefined }),
  lastRelease: fc.option(
    fc.date({
      min: new Date('2015-01-01'),
      max: NOW,
      noInvalidDate: true,
    }),
    { nil: undefined },
  ),
  vulnerabilities: fc.array(vulnerability, { maxLength: 4 }),
});

const worse: fc.Arbitrary<(f: Facts) => Facts> = fc.constantFrom(
  (f: Facts) => ({ ...f, deprecated: 'old' }),
  (f: Facts) => ({ ...f, archivedRepo: 'https://github.com/a/b' }),
  (f: Facts) => ({ ...f, lastRelease: new Date('2010-01-01') }),
  (f: Facts) => ({
    ...f,
    vulnerabilities: [
      ...f.vulnerabilities,
      { id: 'x', level: 'high' as const, summary: 's' },
    ],
  }),
  (f: Facts) => ({ ...f, latest: `${semver.major(f.latest) + 2}.0.0` }),
);

describe('classification properties', () => {
  it('keeps the zombie score between 0 and 100', () => {
    fc.assert(
      fc.property(fc.array(facts), (list) => {
        const scores = list.map((f) => scoreOf(findSignals(f, NOW)));
        for (const score of [...scores, zombieScore(scores)]) {
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
        }
      }),
      RUNS,
    );
  });

  it('never lowers a score when a risk is added', () => {
    fc.assert(
      fc.property(facts, worse, (before, add) => {
        expect(scoreOf(findSignals(add(before), NOW))).toBeGreaterThanOrEqual(
          scoreOf(findSignals(before, NOW)),
        );
      }),
      RUNS,
    );
  });

  it('gives every package exactly one status, Alive only without signals', () => {
    fc.assert(
      fc.property(facts, fc.boolean(), (item, dev) => {
        const signals = findSignals(item, NOW);
        const status = statusOf(signals);
        expect(['Dead', 'Cursed', 'Zombie', 'Ghost', 'Alive']).toContain(status);
        expect(status === 'Alive').toBe(signals.length === 0);
        const severity = severityOf(signals, dev);
        expect(severity === null).toBe(signals.length === 0);
        if (dev) expect(severity).not.toBe('doom');
      }),
      RUNS,
    );
  });

  it('resolves only versions that satisfy the declared range', () => {
    const range = fc
      .tuple(fc.constantFrom('^', '~', '>=', '', '<='), version)
      .map((parts) => parts.join(''));
    fc.assert(
      fc.property(range, fc.array(version, { minLength: 1 }), (wanted, published) => {
        const result = resolveVersion({ range: wanted }, published, published[0]!);
        const matching = published.filter((v) => semver.satisfies(v, wanted));
        if (matching.length === 0) return void expect(result).toBeNull();
        expect(semver.satisfies(result!, wanted)).toBe(true);
        for (const other of matching) expect(semver.lte(result!, other)).toBe(true);
      }),
      RUNS,
    );
  });
});
