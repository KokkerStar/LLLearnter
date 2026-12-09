import { describe, expect, it } from 'vitest';
import { heatmapRange, toWeekColumns, weekdayIndex } from './calendar.ts';
import { dateRange } from './time.ts';
import type { DateKey, HeatmapCell } from './types.ts';

function cells(from: DateKey, to: DateKey): HeatmapCell[] {
  return dateRange(from, to).map((date) => ({ date, totalMs: 0, level: 0 }));
}

describe('calendar', () => {
  it('K1: returns Monday-based weekday index (0 = Mon .. 6 = Sun)', () => {
    expect(weekdayIndex('2026-06-15')).toBe(0);
    expect(weekdayIndex('2026-06-14')).toBe(6);
    expect(weekdayIndex('2026-12-09')).toBe(2);
  });

  it('K2: computes Monday-aligned heatmap ranges ending on today', () => {
    expect(heatmapRange('2026-06-14', 53)).toEqual({ from: '2025-06-09', to: '2026-06-14' });
    expect(heatmapRange('2026-12-09', 53)).toEqual({ from: '2025-12-08', to: '2026-12-09' });
    expect(heatmapRange('2026-06-15', 1)).toEqual({ from: '2026-06-15', to: '2026-06-15' });
  });

  it('K3: groups consecutive cells into 7-slot week columns with leading and trailing nulls', () => {
    const tenDays = toWeekColumns(cells('2026-06-01', '2026-06-10'));
    expect(tenDays).toHaveLength(2);
    expect(tenDays[0]).toHaveLength(7);
    expect(tenDays[1]).toHaveLength(7);
    expect(tenDays[0]?.every((cell) => cell !== null)).toBe(true);
    expect(tenDays[1]?.slice(0, 3).map((cell) => cell?.date)).toEqual([
      '2026-06-08',
      '2026-06-09',
      '2026-06-10',
    ]);
    expect(tenDays[1]?.slice(3)).toEqual([null, null, null, null]);

    const midWeek = toWeekColumns(cells('2026-06-03', '2026-06-07'));
    expect(midWeek).toHaveLength(1);
    expect(midWeek[0]).toHaveLength(7);
    expect(midWeek[0]?.slice(0, 2)).toEqual([null, null]);
    expect(midWeek[0]?.slice(2).map((cell) => cell?.date)).toEqual([
      '2026-06-03',
      '2026-06-04',
      '2026-06-05',
      '2026-06-06',
      '2026-06-07',
    ]);

    expect(toWeekColumns([])).toEqual([]);
  });
});
