import { describe, expect, it } from 'vitest';
import {
  completedWeeksAverage,
  dayPartOfHour,
  dayPartTotals,
  weeklyTotals,
  weekdayTotals,
} from './stats.ts';
import { addDays, startOfDay } from './time.ts';
import type { DailySummary, StudySession } from './types.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function makeSession(
  overrides: Partial<StudySession> & Pick<StudySession, 'startedAt'>,
): StudySession {
  return {
    id: 's-1',
    subjectId: 'sub-1',
    pausedMs: 0,
    source: 'manual',
    ...overrides,
  };
}

function makeDays(
  firstDate: string,
  count: number,
  msByOffset: Record<number, number>,
): DailySummary[] {
  const days: DailySummary[] = [];
  for (let i = 0; i < count; i += 1) {
    days.push({
      date: addDays(firstDate, i),
      totalMs: msByOffset[i] ?? 0,
      bySubjectMs: {},
    });
  }
  return days;
}

describe('domain/stats', () => {
  it('T26-D1: maps boundary local hours to expected day parts', () => {
    const cases: Array<[number, string]> = [
      [0, 'night'],
      [4, 'night'],
      [5, 'morning'],
      [11, 'morning'],
      [12, 'afternoon'],
      [16, 'afternoon'],
      [17, 'evening'],
      [21, 'evening'],
      [22, 'night'],
      [23, 'night'],
    ];

    for (const [hour, expected] of cases) {
      expect(dayPartOfHour(hour)).toBe(expected);
    }
  });

  it('T26-D2: aggregates 14 continuous days from Monday into 2 Monday-Sunday weeks', () => {
    const firstMonday = '2026-06-01';
    const days = makeDays(firstMonday, 14, {
      0: 30 * MIN,
      6: 45 * MIN,
      7: 90 * MIN,
    });

    const result = weeklyTotals(days, firstMonday, 2);

    expect(result).toEqual([
      { from: '2026-06-01', to: '2026-06-07', ms: 75 * MIN },
      { from: '2026-06-08', to: '2026-06-14', ms: 90 * MIN },
    ]);
  });

  it('T26-D3: averages completed weeks skipping leading zero weeks and excluding the current week', () => {
    const weeks = [0, 0, 60, 0, 120, 999].map((mins, index) => ({
      from: addDays('2026-05-04', index * 7),
      to: addDays('2026-05-10', index * 7),
      ms: mins * MIN,
    }));

    expect(completedWeeksAverage(weeks)).toBe(60 * MIN);
  });

  it('T26-D4: returns 0 average for empty list, single current week, or only leading zero completed weeks', () => {
    expect(completedWeeksAverage([])).toBe(0);
    expect(completedWeeksAverage([{ from: '2026-06-08', to: '2026-06-14', ms: 50 * MIN }])).toBe(0);
    expect(
      completedWeeksAverage([
        { from: '2026-05-25', to: '2026-05-31', ms: 0 },
        { from: '2026-06-01', to: '2026-06-07', ms: 0 },
        { from: '2026-06-08', to: '2026-06-14', ms: 30 * MIN },
      ]),
    ).toBe(0);
  });

  it('T26-D5: sums daily totals by Monday-based weekday index starting from Wednesday', () => {
    // 2026-06-10 is Wednesday (index 2), 2026-06-14 is Sunday (index 6)
    const days = makeDays('2026-06-10', 7, {
      0: 40 * MIN,
      4: 80 * MIN,
    });

    expect(weekdayTotals(days)).toEqual([0, 0, 40 * MIN, 0, 0, 0, 80 * MIN]);
  });

  it('T26-D6: splits a 21:00-23:00 Warsaw session evenly between evening and night', () => {
    const tz = 'Europe/Warsaw';
    const dayStart = startOfDay('2026-06-10', tz);
    const session = makeSession({
      startedAt: dayStart + 21 * HOUR,
      endedAt: dayStart + 23 * HOUR,
    });

    const totals = dayPartTotals([session], dayStart, dayStart + 24 * HOUR, {
      timeZone: tz,
      now: dayStart + 24 * HOUR,
    });

    expect(totals).toEqual({
      morning: 0,
      afternoon: 0,
      evening: HOUR,
      night: HOUR,
    });
  });

  it('T26-D7: distributes paused session effective time proportionally across morning and afternoon', () => {
    const tz = 'Europe/Warsaw';
    const dayStart = startOfDay('2026-06-10', tz);
    const session = makeSession({
      startedAt: dayStart + 11 * HOUR,
      endedAt: dayStart + 13 * HOUR,
      pausedMs: 30 * MIN,
    });

    const totals = dayPartTotals([session], dayStart, dayStart + 24 * HOUR, {
      timeZone: tz,
      now: dayStart + 24 * HOUR,
    });

    expect(totals).toEqual({
      morning: 45 * MIN,
      afternoon: 45 * MIN,
      evening: 0,
      night: 0,
    });
  });

  it('T26-D8: assigns DST spring-forward night session in Warsaw to night with full effective time', () => {
    const tz = 'Europe/Warsaw';
    // 2026-03-29 in Europe/Warsaw: 01:30 CET = 00:30 UTC, 04:30 CEST = 02:30 UTC (2h wall time)
    const startedAt = Date.UTC(2026, 2, 29, 0, 30);
    const endedAt = Date.UTC(2026, 2, 29, 2, 30);
    const session = makeSession({ startedAt, endedAt });

    const totals = dayPartTotals(
      [session],
      startOfDay('2026-03-29', tz),
      startOfDay('2026-03-30', tz),
      {
        timeZone: tz,
        now: Date.UTC(2026, 2, 29, 12, 0),
      },
    );

    expect(totals).toEqual({
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: 2 * HOUR,
    });
    expect(totals.morning + totals.afternoon + totals.evening + totals.night).toBe(2 * HOUR);
  });

  it('T26-D9: splits 11:30-12:30 Asia/Kolkata session at local noon boundary', () => {
    const tz = 'Asia/Kolkata';
    const dayStart = startOfDay('2026-06-10', tz);
    const session = makeSession({
      startedAt: dayStart + 11 * HOUR + 30 * MIN,
      endedAt: dayStart + 12 * HOUR + 30 * MIN,
    });

    const totals = dayPartTotals([session], dayStart, dayStart + 24 * HOUR, {
      timeZone: tz,
      now: dayStart + 24 * HOUR,
    });

    expect(totals).toEqual({
      morning: 30 * MIN,
      afternoon: 30 * MIN,
      evening: 0,
      night: 0,
    });
  });

  it('T26-D10: counts only the in-window portion when session starts 1 h before from', () => {
    const tz = 'Europe/Warsaw';
    const windowFrom = startOfDay('2026-06-10', tz);
    const session = makeSession({
      startedAt: windowFrom - HOUR,
      endedAt: windowFrom + HOUR,
    });

    const totals = dayPartTotals([session], windowFrom, windowFrom + 24 * HOUR, {
      timeZone: tz,
      now: windowFrom + 24 * HOUR,
    });

    expect(totals).toEqual({
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: HOUR,
    });
  });

  it('T26-D11: counts running session up to now (17:00 local) across its local hours', () => {
    const tz = 'Europe/Warsaw';
    const dayStart = startOfDay('2026-06-10', tz);
    const now = dayStart + 17 * HOUR;
    const session = makeSession({
      startedAt: now - 2 * HOUR,
      source: 'timer',
    });

    const totals = dayPartTotals([session], dayStart, now, {
      timeZone: tz,
      now,
    });

    expect(totals).toEqual({
      morning: 0,
      afternoon: 2 * HOUR,
      evening: 0,
      night: 0,
    });
    expect(totals.morning + totals.afternoon + totals.evening + totals.night).toBe(2 * HOUR);
  });
});
