import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LEVEL_THRESHOLDS_MIN,
  currentStreak,
  heatmap,
  longestStreak,
} from './activity.ts';
import type { DailySummary } from './types.ts';

const MIN = 60_000;

function day(date: string, totalMinutes: number): DailySummary {
  const totalMs = totalMinutes * MIN;
  return {
    date,
    totalMs,
    bySubjectMs: totalMs > 0 ? { a: totalMs } : {},
  };
}

describe('activity', () => {
  it('E3 (heatmap): maps empty day between two active days to level 0', () => {
    const summaries = [day('2026-06-14', 30), day('2026-06-15', 0), day('2026-06-16', 45)];

    expect(heatmap(summaries)).toEqual([
      { date: '2026-06-14', totalMs: 30 * MIN, level: 2 },
      { date: '2026-06-15', totalMs: 0, level: 0 },
      { date: '2026-06-16', totalMs: 45 * MIN, level: 2 },
    ]);
  });

  it('E14: keeps currentStreak alive through yesterday when today has 0 ms', () => {
    const summaries = [
      day('2026-06-12', 0),
      day('2026-06-13', 20),
      day('2026-06-14', 40),
      day('2026-06-15', 0),
    ];

    expect(currentStreak(summaries, '2026-06-15')).toBe(2);
  });

  it('E15: returns currentStreak of 1 when today is active and yesterday is 0', () => {
    const summaries = [day('2026-06-13', 60), day('2026-06-14', 0), day('2026-06-15', 15)];

    expect(currentStreak(summaries, '2026-06-15')).toBe(1);
  });

  it('E16: maps default thresholds 0, 1, 29, 30, 119, 120 min to levels 0, 1, 1, 2, 3, 4', () => {
    expect(DEFAULT_LEVEL_THRESHOLDS_MIN).toEqual([1, 30, 60, 120]);

    const summaries = [
      day('2026-06-10', 0),
      day('2026-06-11', 1),
      day('2026-06-12', 29),
      day('2026-06-13', 30),
      day('2026-06-14', 119),
      day('2026-06-15', 120),
    ];

    expect(heatmap(summaries).map((cell) => cell.level)).toEqual([0, 1, 1, 2, 3, 4]);
  });

  it('E21 (activity): does not mutate frozen summaries inputs', () => {
    const frozen = Object.freeze([
      Object.freeze(day('2026-06-14', 30)),
      Object.freeze(day('2026-06-15', 60)),
    ]) as DailySummary[];

    expect(heatmap(frozen)).toEqual([
      { date: '2026-06-14', totalMs: 30 * MIN, level: 2 },
      { date: '2026-06-15', totalMs: 60 * MIN, level: 3 },
    ]);
    expect(currentStreak(frozen, '2026-06-15')).toBe(2);
    expect(longestStreak(frozen)).toBe(2);
  });

  it('longestStreak finds the longest run of consecutive active days', () => {
    const summaries = [
      day('2026-06-01', 10),
      day('2026-06-02', 25),
      day('2026-06-03', 0),
      day('2026-06-04', 15),
      day('2026-06-05', 30),
      day('2026-06-06', 45),
      day('2026-06-07', 0),
    ];

    expect(longestStreak(summaries)).toBe(3);
    expect(longestStreak([])).toBe(0);
  });

  it('longestStreak treats missing calendar dates as streak breaks regardless of input order', () => {
    const sparse = [day('2026-06-15', 20), day('2026-06-10', 20), day('2026-06-11', 20)];

    expect(longestStreak(sparse)).toBe(2);
  });

  it('currentStreak returns 0 when summaries are empty or both today and yesterday are 0', () => {
    expect(currentStreak([], '2026-06-15')).toBe(0);
    expect(currentStreak([day('2026-06-13', 30), day('2026-06-14', 0)], '2026-06-15')).toBe(0);
  });
});
