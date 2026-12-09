import { addDays } from './time.ts';
import type { DailySummary, DateKey, HeatmapCell } from './types.ts';

export const DEFAULT_LEVEL_THRESHOLDS_MIN = [1, 30, 60, 120] as const;

const MS_PER_MINUTE = 60_000;

function resolveLevel(totalMs: number, thresholdsMin: readonly number[]): 0 | 1 | 2 | 3 | 4 {
  if (totalMs <= 0) {
    return 0;
  }

  const totalMinutes = totalMs / MS_PER_MINUTE;
  let level = 0;

  for (const threshold of thresholdsMin) {
    if (threshold <= totalMinutes) {
      level += 1;
    }
  }

  return Math.min(4, level) as 0 | 1 | 2 | 3 | 4;
}

export function heatmap(
  summaries: DailySummary[],
  thresholdsMin: readonly number[] = DEFAULT_LEVEL_THRESHOLDS_MIN,
): HeatmapCell[] {
  return summaries.map((summary) => ({
    date: summary.date,
    totalMs: summary.totalMs,
    level: resolveLevel(summary.totalMs, thresholdsMin),
  }));
}

export function currentStreak(summaries: DailySummary[], today: DateKey): number {
  if (summaries.length === 0) {
    return 0;
  }

  const totalByDate = new Map<DateKey, number>();
  for (const summary of summaries) {
    totalByDate.set(summary.date, (totalByDate.get(summary.date) ?? 0) + summary.totalMs);
  }

  let cursor = (totalByDate.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  let streak = 0;

  while ((totalByDate.get(cursor) ?? 0) > 0) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

export function longestStreak(summaries: DailySummary[]): number {
  if (summaries.length === 0) {
    return 0;
  }

  const activeDatesSet = new Set<DateKey>();
  for (const summary of summaries) {
    if (summary.totalMs > 0) {
      activeDatesSet.add(summary.date);
    }
  }

  const activeDates = Array.from(activeDatesSet).sort();
  let best = 0;
  let current = 0;
  let prev: DateKey | undefined;

  for (const date of activeDates) {
    if (prev !== undefined && addDays(prev, 1) === date) {
      current += 1;
    } else {
      current = 1;
    }
    if (current > best) {
      best = current;
    }
    prev = date;
  }

  return best;
}
