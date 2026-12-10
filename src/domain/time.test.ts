import { describe, expect, it } from 'vitest';
import { addDays, dateRange, startOfDay, toDateKey, toLocalTime } from './time.ts';

const WAW = 'Europe/Warsaw';
const MIN = 60_000;
const H = 60 * MIN;

describe('time', () => {
  it('E8: maps UTC instant to local DateKey according to timeZone', () => {
    const instant = Date.UTC(2026, 5, 30, 22, 30);

    expect(toDateKey(instant, WAW)).toBe('2026-07-01');
    expect(toDateKey(instant, 'UTC')).toBe('2026-06-30');
  });

  it('E6: spring DST transition day in Europe/Warsaw lasts 23 hours', () => {
    const diff = startOfDay('2026-03-30', WAW) - startOfDay('2026-03-29', WAW);

    expect(diff).toBe(23 * H);
  });

  it('E7: autumn DST transition day in Europe/Warsaw lasts 25 hours', () => {
    const diff = startOfDay('2026-10-26', WAW) - startOfDay('2026-10-25', WAW);

    expect(diff).toBe(25 * H);
  });

  it('addDays crosses year and month boundaries independent of timeZone', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('dateRange returns inclusive sequence of DateKeys across year boundary', () => {
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(dateRange('2026-06-15', '2026-06-15')).toEqual(['2026-06-15']);
  });

  it('E20 (dateRange): returns empty array when from is after to', () => {
    expect(dateRange('2026-01-02', '2026-01-01')).toEqual([]);
  });

  it('T15-D1: formats UTC instant as 24h HH:mm in user timeZone', () => {
    const instant = Date.UTC(2026, 5, 14, 7, 5);

    expect(toLocalTime(instant, WAW)).toBe('09:05');
    expect(toLocalTime(instant, 'America/Los_Angeles')).toBe('00:05');
  });
});
