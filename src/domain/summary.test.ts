import { describe, expect, it } from 'vitest';
import { dailySummaries, periodSummary } from './summary.ts';
import type { StudySession } from './types.ts';

const WAW = 'Europe/Warsaw';
const MIN = 60_000;
const H = 60 * MIN;

function session(p: Partial<StudySession> = {}): StudySession {
  return {
    id: 's1',
    subjectId: 'a',
    startedAt: Date.UTC(2026, 5, 14, 10, 0),
    pausedMs: 0,
    source: 'manual',
    ...p,
  };
}

describe('summary', () => {
  it('E1: returns 7 zero-filled daily summaries when there are no sessions', () => {
    const now = Date.UTC(2026, 5, 15, 12, 0);
    const result = dailySummaries([], '2026-06-09', '2026-06-15', { timeZone: WAW, now });

    expect(result).toHaveLength(7);
    expect(result.map((d) => d.date)).toEqual([
      '2026-06-09',
      '2026-06-10',
      '2026-06-11',
      '2026-06-12',
      '2026-06-13',
      '2026-06-14',
      '2026-06-15',
    ]);
    for (const day of result) {
      expect(day.totalMs).toBe(0);
      expect(day.bySubjectMs).toEqual({});
    }
  });

  it('E2: periodSummary("all") with no sessions returns today..today with zeros', () => {
    const now = Date.UTC(2026, 5, 15, 12, 0);

    expect(periodSummary([], 'all', { timeZone: WAW, now })).toEqual({
      from: '2026-06-15',
      to: '2026-06-15',
      totalMs: 0,
      bySubjectMs: {},
    });
  });

  it('E3 (summary): includes empty day between two active days with totalMs 0', () => {
    const now = Date.UTC(2026, 5, 16, 12, 0);
    const sessions = [
      session({
        id: 's1',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 10, 30),
      }),
      session({
        id: 's2',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 16, 10, 0),
        endedAt: Date.UTC(2026, 5, 16, 10, 45),
      }),
    ];

    expect(dailySummaries(sessions, '2026-06-14', '2026-06-16', { timeZone: WAW, now })).toEqual([
      { date: '2026-06-14', totalMs: 30 * MIN, bySubjectMs: { math: 30 * MIN } },
      { date: '2026-06-15', totalMs: 0, bySubjectMs: {} },
      { date: '2026-06-16', totalMs: 45 * MIN, bySubjectMs: { math: 45 * MIN } },
    ]);
  });

  it('E9: includes sessions for archived or unknown subjects in totalMs and bySubjectMs', () => {
    const now = Date.UTC(2026, 5, 14, 14, 0);
    const sessions = [
      session({
        id: 's1',
        subjectId: 'archived-or-unknown-subject',
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 10, 40),
      }),
    ];

    expect(dailySummaries(sessions, '2026-06-14', '2026-06-14', { timeZone: WAW, now })).toEqual([
      {
        date: '2026-06-14',
        totalMs: 40 * MIN,
        bySubjectMs: { 'archived-or-unknown-subject': 40 * MIN },
      },
    ]);
  });

  it('E17: aggregates two subjects on the same day so totalMs equals sum of bySubjectMs', () => {
    const now = Date.UTC(2026, 5, 14, 18, 0);
    const sessions = [
      session({
        id: 's1',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 14, 8, 0),
        endedAt: Date.UTC(2026, 5, 14, 8, 25),
      }),
      session({
        id: 's2',
        subjectId: 'physics',
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 10, 50),
      }),
      session({
        id: 's3',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 14, 12, 0),
        endedAt: Date.UTC(2026, 5, 14, 12, 15),
      }),
    ];

    expect(dailySummaries(sessions, '2026-06-14', '2026-06-14', { timeZone: WAW, now })).toEqual([
      {
        date: '2026-06-14',
        totalMs: 90 * MIN,
        bySubjectMs: { math: 40 * MIN, physics: 50 * MIN },
      },
    ]);
  });

  it('E19: counts only the day-2 portion of a midnight-crossing session when range is day 2', () => {
    const startedAt = Date.UTC(2026, 5, 14, 21, 30); // 23:30 Europe/Warsaw
    const endedAt = startedAt + 1 * H; // 00:30 next day
    const sessions = [session({ subjectId: 'math', startedAt, endedAt })];

    expect(
      dailySummaries(sessions, '2026-06-15', '2026-06-15', { timeZone: WAW, now: endedAt }),
    ).toEqual([
      {
        date: '2026-06-15',
        totalMs: 30 * MIN,
        bySubjectMs: { math: 30 * MIN },
      },
    ]);
  });

  it('E20: returns empty array when from is after to', () => {
    const now = Date.UTC(2026, 5, 15, 12, 0);
    const sessions = [
      session({
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 11, 0),
      }),
    ];

    expect(dailySummaries(sessions, '2026-06-16', '2026-06-15', { timeZone: WAW, now })).toEqual(
      [],
    );
  });

  it('E21 (summary): does not mutate frozen session arrays or session objects', () => {
    const now = Date.UTC(2026, 5, 15, 12, 0);
    const frozenSessions = Object.freeze([
      Object.freeze(
        session({
          id: 's1',
          subjectId: 'math',
          startedAt: Date.UTC(2026, 5, 15, 9, 0),
          endedAt: Date.UTC(2026, 5, 15, 9, 30),
        }),
      ),
    ]) as StudySession[];

    expect(
      dailySummaries(frozenSessions, '2026-06-15', '2026-06-15', { timeZone: WAW, now }),
    ).toEqual([{ date: '2026-06-15', totalMs: 30 * MIN, bySubjectMs: { math: 30 * MIN } }]);

    expect(periodSummary(frozenSessions, 'today', { timeZone: WAW, now })).toEqual({
      from: '2026-06-15',
      to: '2026-06-15',
      totalMs: 30 * MIN,
      bySubjectMs: { math: 30 * MIN },
    });
  });

  it('periodSummary computes today, 7d, 30d, and all boundaries accurately', () => {
    const now = Date.UTC(2026, 5, 20, 12, 0); // 2026-06-20 Europe/Warsaw
    const sessions = [
      session({
        id: 'old',
        subjectId: 'history',
        startedAt: Date.UTC(2026, 4, 1, 10, 0), // 2026-05-01
        endedAt: Date.UTC(2026, 4, 1, 11, 0),
      }),
      session({
        id: 'within-30d',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 1, 10, 0), // 2026-06-01
        endedAt: Date.UTC(2026, 5, 1, 10, 45),
      }),
      session({
        id: 'within-7d',
        subjectId: 'math',
        startedAt: Date.UTC(2026, 5, 14, 10, 0), // 2026-06-14 (today - 6d)
        endedAt: Date.UTC(2026, 5, 14, 10, 30),
      }),
      session({
        id: 'today',
        subjectId: 'physics',
        startedAt: Date.UTC(2026, 5, 20, 8, 0), // 2026-06-20
        endedAt: Date.UTC(2026, 5, 20, 8, 20),
      }),
    ];

    expect(periodSummary(sessions, 'today', { timeZone: WAW, now })).toEqual({
      from: '2026-06-20',
      to: '2026-06-20',
      totalMs: 20 * MIN,
      bySubjectMs: { physics: 20 * MIN },
    });

    expect(periodSummary(sessions, '7d', { timeZone: WAW, now })).toEqual({
      from: '2026-06-14',
      to: '2026-06-20',
      totalMs: 50 * MIN,
      bySubjectMs: { math: 30 * MIN, physics: 20 * MIN },
    });

    expect(periodSummary(sessions, '30d', { timeZone: WAW, now })).toEqual({
      from: '2026-05-22',
      to: '2026-06-20',
      totalMs: 95 * MIN,
      bySubjectMs: { math: 75 * MIN, physics: 20 * MIN },
    });

    expect(periodSummary(sessions, 'all', { timeZone: WAW, now })).toEqual({
      from: '2026-05-01',
      to: '2026-06-20',
      totalMs: 155 * MIN,
      bySubjectMs: { history: 60 * MIN, math: 75 * MIN, physics: 20 * MIN },
    });
  });
});
