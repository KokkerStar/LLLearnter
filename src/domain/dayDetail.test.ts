import { describe, expect, it } from 'vitest';
import { dailySummaries } from './summary.ts';
import { dayDetail } from './dayDetail.ts';
import type { StudySession } from './types.ts';

const WAW = 'Europe/Warsaw';
const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 5, 14, 12, 0);

describe('dayDetail', () => {
  it('T15-D2: aggregates finished sessions for a day with breakdown, local times, notes, and ascending order', () => {
    const sessionA: StudySession = {
      id: 'ses-a',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 5, 13, 8, 0),
      endedAt: Date.UTC(2026, 5, 13, 9, 0),
      pausedMs: 0,
      source: 'manual',
      note: 'całki',
    };
    const sessionB: StudySession = {
      id: 'ses-b',
      subjectId: 'B',
      startedAt: Date.UTC(2026, 5, 13, 10, 0),
      endedAt: Date.UTC(2026, 5, 13, 10, 30),
      pausedMs: 0,
      source: 'manual',
    };

    const result = dayDetail([sessionB, sessionA], '2026-06-13', {
      timeZone: WAW,
      now: NOW,
    });

    expect(result.date).toBe('2026-06-13');
    expect(result.totalMs).toBe(90 * MIN);
    expect(result.bySubject).toHaveLength(2);
    expect(result.bySubject[0]).toEqual({ subjectId: 'A', ms: 60 * MIN, share: 2 / 3 });
    expect(result.bySubject[1]).toEqual({ subjectId: 'B', ms: 30 * MIN, share: 1 / 3 });
    expect(result.sessions).toEqual([
      {
        sessionId: 'ses-a',
        subjectId: 'A',
        status: 'finished',
        start: { date: '2026-06-13', time: '10:00' },
        end: { date: '2026-06-13', time: '11:00' },
        dayMs: 60 * MIN,
        note: 'całki',
      },
      {
        sessionId: 'ses-b',
        subjectId: 'B',
        status: 'finished',
        start: { date: '2026-06-13', time: '12:00' },
        end: { date: '2026-06-13', time: '12:30' },
        dayMs: 30 * MIN,
      },
    ]);
    expect('note' in result.sessions[1]!).toBe(false);
  });

  it('T15-D3: splits a session across local midnight into both days with full start/end dates', () => {
    const session: StudySession = {
      id: 'ses-mid',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 5, 13, 21, 30),
      endedAt: Date.UTC(2026, 5, 13, 22, 30),
      pausedMs: 0,
      source: 'timer',
    };

    const day1 = dayDetail([session], '2026-06-13', { timeZone: WAW, now: NOW });
    const day2 = dayDetail([session], '2026-06-14', { timeZone: WAW, now: NOW });

    const expectedSession = {
      sessionId: 'ses-mid',
      subjectId: 'A',
      status: 'finished' as const,
      start: { date: '2026-06-13', time: '23:30' },
      end: { date: '2026-06-14', time: '00:30' },
      dayMs: 30 * MIN,
    };

    expect(day1.totalMs).toBe(30 * MIN);
    expect(day1.sessions).toEqual([expectedSession]);
    expect(day2.totalMs).toBe(30 * MIN);
    expect(day2.sessions).toEqual([expectedSession]);
  });

  it('T15-D4: handles running and paused sessions without end field', () => {
    const paused: StudySession = {
      id: 'ses-paused',
      subjectId: 'B',
      startedAt: NOW - 2 * HOUR,
      pausedAt: NOW - HOUR,
      pausedMs: 0,
      source: 'timer',
    };
    const running: StudySession = {
      id: 'ses-running',
      subjectId: 'A',
      startedAt: NOW - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    };

    const result = dayDetail([running, paused], '2026-06-14', { timeZone: WAW, now: NOW });

    expect(result.totalMs).toBe(90 * MIN);
    expect(result.sessions).toEqual([
      {
        sessionId: 'ses-paused',
        subjectId: 'B',
        status: 'paused',
        start: { date: '2026-06-14', time: '12:00' },
        dayMs: 60 * MIN,
      },
      {
        sessionId: 'ses-running',
        subjectId: 'A',
        status: 'running',
        start: { date: '2026-06-14', time: '13:30' },
        dayMs: 30 * MIN,
      },
    ]);
    expect('end' in result.sessions[0]!).toBe(false);
    expect('end' in result.sessions[1]!).toBe(false);
  });

  it('T15-D5: skips zero-effective-ms sessions and returns empty detail for days without sessions', () => {
    const zeroSession: StudySession = {
      id: 'ses-zero',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 5, 13, 8, 0),
      endedAt: Date.UTC(2026, 5, 13, 9, 0),
      pausedMs: HOUR,
      source: 'timer',
    };

    expect(dayDetail([zeroSession], '2026-06-13', { timeZone: WAW, now: NOW })).toEqual({
      date: '2026-06-13',
      totalMs: 0,
      bySubject: [],
      sessions: [],
    });

    expect(dayDetail([], '2026-06-14', { timeZone: WAW, now: NOW })).toEqual({
      date: '2026-06-14',
      totalMs: 0,
      bySubject: [],
      sessions: [],
    });
  });

  it('T15-D6: handles spring DST transition in Europe/Warsaw accurately', () => {
    // 2026-03-29 in Europe/Warsaw: 00:30 CET (23:30 UTC Mar 28) -> 03:30 CEST (01:30 UTC Mar 29) = 2h
    const dstSession: StudySession = {
      id: 'ses-dst',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 2, 28, 23, 30),
      endedAt: Date.UTC(2026, 2, 29, 1, 30),
      pausedMs: 0,
      source: 'manual',
    };

    const result = dayDetail([dstSession], '2026-03-29', {
      timeZone: WAW,
      now: Date.UTC(2026, 2, 29, 12, 0),
    });

    expect(result.totalMs).toBe(2 * HOUR);
    expect(result.sessions).toEqual([
      {
        sessionId: 'ses-dst',
        subjectId: 'A',
        status: 'finished',
        start: { date: '2026-03-29', time: '00:30' },
        end: { date: '2026-03-29', time: '03:30' },
        dayMs: 2 * HOUR,
      },
    ]);
  });

  it('T15-D7: matches dailySummaries totalMs for D2, D3, and D4 scenarios', () => {
    const opts = { timeZone: WAW, now: NOW };
    const sessions: StudySession[] = [
      {
        id: 'ses-a',
        subjectId: 'A',
        startedAt: Date.UTC(2026, 5, 13, 8, 0),
        endedAt: Date.UTC(2026, 5, 13, 9, 0),
        pausedMs: 0,
        source: 'manual',
        note: 'całki',
      },
      {
        id: 'ses-b',
        subjectId: 'B',
        startedAt: Date.UTC(2026, 5, 13, 10, 0),
        endedAt: Date.UTC(2026, 5, 13, 10, 30),
        pausedMs: 0,
        source: 'manual',
      },
      {
        id: 'ses-mid',
        subjectId: 'A',
        startedAt: Date.UTC(2026, 5, 13, 21, 30),
        endedAt: Date.UTC(2026, 5, 13, 22, 30),
        pausedMs: 0,
        source: 'timer',
      },
      {
        id: 'ses-paused',
        subjectId: 'B',
        startedAt: NOW - 2 * HOUR,
        pausedAt: NOW - HOUR,
        pausedMs: 0,
        source: 'timer',
      },
      {
        id: 'ses-running',
        subjectId: 'A',
        startedAt: NOW - 30 * MIN,
        pausedMs: 0,
        source: 'timer',
      },
    ];

    for (const date of ['2026-06-13', '2026-06-14'] as const) {
      const detail = dayDetail(sessions, date, opts);
      const summary = dailySummaries(sessions, date, date, opts)[0];
      expect(detail.totalMs).toBe(summary?.totalMs);
    }
  });
});
