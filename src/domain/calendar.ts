import { addDays } from './time.ts';
import type { DateKey, HeatmapCell } from './types.ts';

export type HeatmapColumn = (HeatmapCell | null)[];

export function weekdayIndex(date: DateKey): number {
  const [yStr, mStr, dStr] = date.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

export function heatmapRange(today: DateKey, weeks: number): { from: DateKey; to: DateKey } {
  const monday = addDays(today, -weekdayIndex(today));
  const from = addDays(monday, -7 * (weeks - 1));
  return { from, to: today };
}

export function toWeekColumns(cells: HeatmapCell[]): HeatmapColumn[] {
  const first = cells[0];
  if (!first) {
    return [];
  }

  const leading = weekdayIndex(first.date);
  const padded: (HeatmapCell | null)[] = [...Array<null>(leading).fill(null), ...cells];
  const remainder = padded.length % 7;
  if (remainder !== 0) {
    for (let i = remainder; i < 7; i += 1) {
      padded.push(null);
    }
  }

  const columns: HeatmapColumn[] = [];
  for (let i = 0; i < padded.length; i += 7) {
    columns.push(padded.slice(i, i + 7));
  }
  return columns;
}
