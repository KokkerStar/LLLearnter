import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import type { DateKey } from './types.ts';

function parseDateKey(date: DateKey): [number, number, number] {
  const parts = date.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  if (
    parts.length !== 3 ||
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    throw new RangeError(`Invalid DateKey: ${date}`);
  }

  return [year, month, day];
}

export function toDateKey(instant: number, timeZone: string): DateKey {
  return format(new TZDate(instant, timeZone), 'yyyy-MM-dd');
}

export function toLocalTime(instant: number, timeZone: string): string {
  return format(new TZDate(instant, timeZone), 'HH:mm');
}

export function startOfDay(date: DateKey, timeZone: string): number {
  const [year, month, day] = parseDateKey(date);
  return new TZDate(year, month - 1, day, timeZone).getTime();
}

export function addDays(date: DateKey, days: number): DateKey {
  const [year, month, day] = parseDateKey(date);
  const shiftedUtcMs = Date.UTC(year, month - 1, day + days);
  return format(new TZDate(shiftedUtcMs, 'UTC'), 'yyyy-MM-dd');
}

export function dateRange(from: DateKey, to: DateKey): DateKey[] {
  if (from > to) {
    return [];
  }

  const days: DateKey[] = [];
  let current = from;
  while (current <= to) {
    days.push(current);
    current = addDays(current, 1);
  }
  return days;
}
