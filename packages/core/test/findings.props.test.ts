import { classify, markNew, summarize, type Finding, type Severity } from '@gsk/core';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

const RUNS = { numRuns: 1000 };
const severity = fc.constantFrom<Severity>('whisper', 'omen', 'doom');
const finding: fc.Arbitrary<Finding> = fc.record({
  key: fc.constantFrom('a', 'b', 'c', 'd', 'e'),
  severity,
  kinds: fc.constant([]),
  title: fc.constant('t'),
  epitaph: fc.constant('e'),
  evidence: fc.constant({}),
});
const rank = { whisper: 1, omen: 2, doom: 3 };

describe('classify', () => {
  it('returns the highest severity present, or null for no signals', () => {
    fc.assert(
      fc.property(fc.array(severity), (signals) => {
        const result = classify(signals);
        if (signals.length === 0) {
          expect(result).toBeNull();
          return;
        }
        expect(signals).toContain(result);
        expect(rank[result!]).toBe(Math.max(...signals.map((s) => rank[s])));
      }),
      RUNS,
    );
  });

  it('never gets lower when a signal is added', () => {
    fc.assert(
      fc.property(fc.array(severity, { minLength: 1 }), severity, (signals, extra) => {
        expect(rank[classify([...signals, extra])!]).toBeGreaterThanOrEqual(
          rank[classify(signals)!],
        );
      }),
      RUNS,
    );
  });
});

describe('markNew and summarize', () => {
  it('keeps one finding per key and marks only unseen keys as new', () => {
    fc.assert(
      fc.property(fc.array(finding), fc.array(finding), (current, previous) => {
        const result = markNew(current, previous);
        const keys = result.map((f) => f.key);
        expect(new Set(keys)).toEqual(new Set(current.map((f) => f.key)));
        expect(keys.length).toBe(new Set(keys).size);
        const old = new Set(previous.map((f) => f.key));
        for (const f of result) expect(f.isNew).toBe(!old.has(f.key));
      }),
      RUNS,
    );
  });

  it('counts every finding exactly once', () => {
    fc.assert(
      fc.property(fc.array(finding), (list) => {
        const { doom, omen, whisper } = summarize(list);
        expect(doom + omen + whisper).toBe(list.length);
      }),
      RUNS,
    );
  });
});
