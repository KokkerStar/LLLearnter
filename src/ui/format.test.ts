import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDateKey,
  formatDateTime,
  formatDuration,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from './format.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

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

  it('F3: formats durations floored to full minutes as Polish min / h strings', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(59_999)).toBe('0 min');
    expect(formatDuration(45 * MIN)).toBe('45 min');
    expect(formatDuration(90 * MIN)).toBe('1 h 30 min');
    expect(formatDuration(120 * MIN)).toBe('2 h');
  });

  it('F4: formats DateKey YYYY-MM-DD as DD.MM.YYYY without Date conversion', () => {
    expect(formatDateKey('2026-06-14')).toBe('14.06.2026');
  });
});
