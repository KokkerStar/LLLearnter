import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDateTime,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from './format.ts';

const HOUR = 60 * 60 * 1000;

describe('format helpers', () => {
  it('F1: formats milliseconds as H:MM:SS with seconds floored and unbounded hours', () => {
    expect(formatClock(0)).toBe('0:00:00');
    expect(formatClock(999)).toBe('0:00:00');
    expect(formatClock(65_000)).toBe('0:01:05');
    expect(formatClock(13 * HOUR)).toBe('13:00:00');
  });

  it('F2: formats epoch ms as DD.MM.YYYY HH:mm in local browser time', () => {
    expect(formatDateTime(new Date(2026, 5, 14, 9, 5).getTime())).toBe('14.06.2026 09:05');
  });

  it('converts between epoch ms and datetime-local strings in local browser time', () => {
    const localTimestamp = new Date(2026, 5, 14, 9, 5, 0, 0).getTime();

    expect(toDateTimeLocalValue(localTimestamp)).toBe('2026-06-14T09:05');
    expect(fromDateTimeLocalValue('2026-06-14T09:05')).toBe(localTimestamp);
    expect(fromDateTimeLocalValue('')).toBeUndefined();
    expect(fromDateTimeLocalValue('not-a-date')).toBeUndefined();
  });
});
