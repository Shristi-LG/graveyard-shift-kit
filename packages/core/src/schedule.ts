import { CronExpressionParser } from 'cron-parser';
import type { Shift } from './types';

/** 02:00 in India (UTC+5:30). */
export const DEFAULT_SCHEDULE = '30 20 * * *';

function parse(schedule: string, currentDate: Date) {
  return CronExpressionParser.parse(schedule, { currentDate, tz: 'UTC' });
}

/**
 * A schedule is valid when it has five fields and never runs more often than
 * once an hour (the minute field is a single number).
 */
export function isValidSchedule(schedule: string): boolean {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5 || !/^\d{1,2}$/.test(fields[0]!)) return false;
  try {
    parse(schedule, new Date()).next();
    return true;
  } catch {
    return false;
  }
}

/** The most recent scheduled time at or before `now`. */
export function lastScheduledTime(schedule: string, now: Date): Date {
  // prev() is exclusive, so start just after `now`.
  const interval = parse(schedule, new Date(now.getTime() + 1000));
  let time = interval.prev().toDate();
  while (time > now) time = interval.prev().toDate();
  return time;
}

/**
 * True when a scheduled time has passed since the shift last ran (or was created).
 * Several missed times still count as one run.
 */
export function isDue(
  shift: Pick<Shift, 'active' | 'schedule' | 'lastRunAt' | 'createdAt'>,
  now: Date,
): boolean {
  if (!shift.active || !isValidSchedule(shift.schedule)) return false;
  const since = shift.lastRunAt ?? shift.createdAt;
  return lastScheduledTime(shift.schedule, now) > since;
}
