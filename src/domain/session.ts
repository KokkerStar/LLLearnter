import { addDays, startOfDay, toDateKey } from './time.ts';
import type { AggregateOptions, DateKey, StudySession } from './types.ts';

export const LONG_SESSION_MS = 12 * 60 * 60 * 1000;

export function effectiveMs(session: StudySession, now: number): number {
  const end = session.endedAt ?? session.pausedAt ?? now;
  return Math.max(0, end - session.startedAt - session.pausedMs);
}

export function isLongSession(session: StudySession, now: number): boolean {
  return effectiveMs(session, now) > LONG_SESSION_MS;
}

export function splitByDay(
  session: StudySession,
  opts: AggregateOptions,
): Array<{ date: DateKey; ms: number }> {
  const eff = effectiveMs(session, opts.now);
  if (eff === 0) {
    return [];
  }

  const end = session.endedAt ?? session.pausedAt ?? opts.now;
  const wall = end - session.startedAt;
  if (wall <= 0) {
    return [];
  }

  const startKey = toDateKey(session.startedAt, opts.timeZone);
  const endKey = toDateKey(end, opts.timeZone);

  if (startKey === endKey) {
    return [{ date: startKey, ms: eff }];
  }

  const parts: Array<{ date: DateKey; ms: number }> = [];
  let assigned = 0;
  let day = startKey;

  while (day <= endKey) {
    const nextDay = addDays(day, 1);
    const dayStart = startOfDay(day, opts.timeZone);
    const nextDayStart = startOfDay(nextDay, opts.timeZone);
    const overlap = Math.min(end, nextDayStart) - Math.max(session.startedAt, dayStart);

    if (overlap > 0) {
      const ms = Math.floor((eff * overlap) / wall);
      parts.push({ date: day, ms });
      assigned += ms;
    }

    day = nextDay;
  }

  const lastPart = parts[parts.length - 1];
  if (lastPart && assigned !== eff) {
    lastPart.ms += eff - assigned;
  }

  return parts;
}
