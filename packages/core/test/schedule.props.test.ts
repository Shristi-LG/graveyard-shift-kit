import { isDue, isValidSchedule, lastScheduledTime } from '@gsk/core';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

const DAY = 24 * 60 * 60 * 1000;
const date = fc.date({
  min: new Date('2024-01-01T00:00:00Z'),
  max: new Date('2030-01-01T00:00:00Z'),
  noInvalidDate: true,
});
const daily = fc.record({
  minute: fc.integer({ min: 0, max: 59 }),
  hour: fc.integer({ min: 0, max: 23 }),
});

/** Worked out by hand, to check the cron library's answer independently. */
function latestDaily(now: Date, hour: number, minute: number): number {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    hour,
    minute,
  );
  return today <= now.getTime() ? today : today - DAY;
}

describe('isDue', () => {
  it('finds the latest scheduled time at or before now', () => {
    fc.assert(
      fc.property(daily, date, ({ minute, hour }, now) => {
        expect(lastScheduledTime(`${minute} ${hour} * * *`, now).getTime()).toBe(
          latestDaily(now, hour, minute),
        );
      }),
      { numRuns: 1000 },
    );
  });

  it('never runs a shift twice in one window, and runs it in the next', () => {
    fc.assert(
      fc.property(
        daily,
        date,
        fc.double({ min: 0, max: 1, noNaN: true }),
        ({ minute, hour }, ranAt, fraction) => {
          const shift = {
            active: true,
            schedule: `${minute} ${hour} * * *`,
            createdAt: new Date(0),
            lastRunAt: ranAt,
          };
          const next = latestDaily(ranAt, hour, minute) + DAY;
          const later = new Date(
            ranAt.getTime() + Math.floor(fraction * (next - ranAt.getTime() - 1)),
          );
          expect(isDue(shift, later)).toBe(false);
          expect(isDue(shift, new Date(next))).toBe(true);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('never runs a paused shift', () => {
    fc.assert(
      fc.property(date, (now) => {
        expect(
          isDue({ active: false, schedule: '0 0 * * *', createdAt: new Date(0) }, now),
        ).toBe(false);
      }),
    );
  });

  it('does not run a new shift before its first scheduled time', () => {
    const shift = {
      active: true,
      schedule: '30 20 * * *',
      createdAt: new Date('2026-01-01T21:00:00Z'),
    };
    expect(isDue(shift, new Date('2026-01-02T20:29:59Z'))).toBe(false);
    expect(isDue(shift, new Date('2026-01-02T20:30:00Z'))).toBe(true);
  });
});

describe('isValidSchedule', () => {
  it.each(['30 20 * * *', '0 */6 * * *', '15 3 * * 1-5'])('accepts %s', (value) => {
    expect(isValidSchedule(value)).toBe(true);
  });

  it.each(['', '* * * * *', '*/5 * * * *', '0 25 * * *', '0 0 * * * *', 'nightly'])(
    'rejects "%s"',
    (value) => {
      expect(isValidSchedule(value)).toBe(false);
    },
  );
});
