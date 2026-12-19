import { weekdayIndex } from './calendar.ts';
import { effectiveMs } from './session.ts';
import { addDays, toLocalTime } from './time.ts';
import type { AggregateOptions, DailySummary, DateKey, StudySession } from './types.ts';

export const STATS_WEEKS = 12;
export const DAY_PART_DAYS = 30;

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

export const DAY_PARTS: readonly DayPart[] = ['morning', 'afternoon', 'evening', 'night'];

export type WeekTotal = {
  from: DateKey;
  to: DateKey;
  ms: number;
};

const QUARTER_HOUR_MS = 15 * 60 * 1000;

export function dayPartOfHour(hour: number): DayPart {
  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'afternoon';
  }
  if (hour >= 17 && hour < 22) {
    return 'evening';
  }
  return 'night';
}

export function weeklyTotals(
  days: DailySummary[],
  firstMonday: DateKey,
  weeks: number,
): WeekTotal[] {
  const result: WeekTotal[] = [];
  for (let w = 0; w < weeks; w += 1) {
    const from = addDays(firstMonday, 7 * w);
    const to = addDays(from, 6);
    let ms = 0;
    for (let d = 0; d < 7; d += 1) {
      const day = days[7 * w + d];
      if (day) {
        ms += day.totalMs;
      }
    }
    result.push({ from, to, ms });
  }
  return result;
}

export function completedWeeksAverage(weeks: WeekTotal[]): number {
  if (weeks.length <= 1) {
    return 0;
  }
  const completed = weeks.slice(0, -1);
  const firstActiveIndex = completed.findIndex((week) => week.ms > 0);
  if (firstActiveIndex === -1) {
    return 0;
  }
  const activeWeeks = completed.slice(firstActiveIndex);
  let sum = 0;
  for (const week of activeWeeks) {
    sum += week.ms;
  }
  return Math.round(sum / activeWeeks.length);
}

export function weekdayTotals(days: DailySummary[]): number[] {
  const totals = [0, 0, 0, 0, 0, 0, 0];
  for (const day of days) {
    const index = weekdayIndex(day.date);
    totals[index] = (totals[index] ?? 0) + day.totalMs;
  }
  return totals;
}

export function dayPartTotals(
  sessions: StudySession[],
  from: number,
  to: number,
  opts: AggregateOptions,
): Record<DayPart, number> {
  const totals: Record<DayPart, number> = {
    morning: 0,
    afternoon: 0,
    evening: 0,
    night: 0,
  };

  if (to <= from) {
    return totals;
  }

  for (const session of sessions) {
    const eff = effectiveMs(session, opts.now);
    if (eff <= 0) {
      continue;
    }

    const end = session.endedAt ?? session.pausedAt ?? opts.now;
    const wall = end - session.startedAt;
    if (wall <= 0) {
      continue;
    }

    const partStart = Math.max(session.startedAt, from);
    const partEnd = Math.min(end, to);
    const wallIn = partEnd - partStart;
    if (wallIn <= 0) {
      continue;
    }

    const effIn = wallIn === wall ? eff : Math.floor((eff * wallIn) / wall);
    if (effIn <= 0) {
      continue;
    }

    const partWall: Record<DayPart, number> = {
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: 0,
    };
    let lastPart: DayPart = 'night';
    let t = partStart;

    while (t < partEnd) {
      const next = Math.min(partEnd, (Math.floor(t / QUARTER_HOUR_MS) + 1) * QUARTER_HOUR_MS);
      const hour = Number(toLocalTime(t, opts.timeZone).slice(0, 2));
      const part = dayPartOfHour(hour);
      partWall[part] += next - t;
      lastPart = part;
      t = next;
    }

    let assigned = 0;
    for (const part of DAY_PARTS) {
      if (partWall[part] > 0) {
        const ms = Math.floor((effIn * partWall[part]) / wallIn);
        totals[part] += ms;
        assigned += ms;
      }
    }

    if (assigned !== effIn) {
      totals[lastPart] += effIn - assigned;
    }
  }

  return totals;
}
