import { describe, expect, it } from 'vitest';
import { LONG_SESSION_MS, effectiveMs, isLongSession, splitByDay } from './session.ts';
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

describe('session', () => {
  it('E4: splits midnight-crossing session evenly without pauses', () => {
    const startedAt = Date.UTC(2026, 5, 14, 21, 30); // 23:30 Europe/Warsaw (CEST)
    const endedAt = startedAt + 1 * H; // 00:30 next day
    const s = session({ startedAt, endedAt });

    expect(splitByDay(s, { timeZone: WAW, now: endedAt })).toEqual([
      { date: '2026-06-14', ms: 30 * MIN },
      { date: '2026-06-15', ms: 30 * MIN },
    ]);
  });

  it('E5: splits midnight-crossing session proportionally when pausedMs is present', () => {
    const startedAt = Date.UTC(2026, 5, 14, 21, 30);
    const endedAt = startedAt + 1 * H;
    const s = session({ startedAt, endedAt, pausedMs: 20 * MIN });

    expect(splitByDay(s, { timeZone: WAW, now: endedAt })).toEqual([
      { date: '2026-06-14', ms: 20 * MIN },
      { date: '2026-06-15', ms: 20 * MIN },
    ]);
  });

  it('E10: computes effectiveMs up to now for an ongoing session', () => {
    const startedAt = Date.UTC(2026, 5, 14, 10, 0);
    const now = startedAt + 45 * MIN;
    const s = session({ startedAt, pausedMs: 5 * MIN, source: 'timer' });

    expect(effectiveMs(s, now)).toBe(40 * MIN);
  });

  it('E11: computes effectiveMs up to pausedAt for a paused session', () => {
    const startedAt = Date.UTC(2026, 5, 14, 10, 0);
    const pausedAt = startedAt + 30 * MIN;
    const now = startedAt + 90 * MIN;
    const s = session({ startedAt, pausedAt, pausedMs: 5 * MIN, source: 'timer' });

    expect(effectiveMs(s, now)).toBe(25 * MIN);
  });

  it('E12: marks session as long only when effectiveMs strictly exceeds 12 hours', () => {
    const startedAt = Date.UTC(2026, 5, 14, 6, 0);
    const exact12h = session({ startedAt, endedAt: startedAt + 12 * H });
    const over12h = session({ startedAt, endedAt: startedAt + 12 * H + 1 * MIN });

    expect(LONG_SESSION_MS).toBe(12 * H);
    expect(isLongSession(exact12h, startedAt + 13 * H)).toBe(false);
    expect(isLongSession(over12h, startedAt + 13 * H)).toBe(true);
  });

  it('E13: splits 30-hour session across 3 days with exact sum equal to effectiveMs', () => {
    // 2026-06-14 21:00 CEST (3h on day 1) + 24h on day 2 + 3h on day 3 = 30h
    const startedAt = Date.UTC(2026, 5, 14, 19, 0);
    const endedAt = startedAt + 30 * H;
    const s = session({ startedAt, endedAt, pausedMs: 3 * H });

    const parts = splitByDay(s, { timeZone: WAW, now: endedAt });
    const total = parts.reduce((acc, part) => acc + part.ms, 0);

    expect(parts).toHaveLength(3);
    expect(parts.map((part) => part.date)).toEqual(['2026-06-14', '2026-06-15', '2026-06-16']);
    expect(total).toBe(27 * H);
  });

  it('E18: clamps negative effectiveMs to 0 and returns empty splitByDay', () => {
    const startedAt = Date.UTC(2026, 5, 14, 10, 0);
    const inverted = session({ startedAt, endedAt: startedAt - 10 * MIN });
    const overPaused = session({ startedAt, endedAt: startedAt + 10 * MIN, pausedMs: 20 * MIN });

    expect(effectiveMs(inverted, startedAt + 1 * H)).toBe(0);
    expect(splitByDay(inverted, { timeZone: WAW, now: startedAt + 1 * H })).toEqual([]);
    expect(effectiveMs(overPaused, startedAt + 1 * H)).toBe(0);
    expect(splitByDay(overPaused, { timeZone: WAW, now: startedAt + 1 * H })).toEqual([]);
  });

  it('E21 (session): does not mutate frozen StudySession inputs', () => {
    const startedAt = Date.UTC(2026, 5, 14, 21, 30);
    const endedAt = startedAt + 1 * H;
    const frozen = Object.freeze(session({ startedAt, endedAt }));

    expect(effectiveMs(frozen, endedAt)).toBe(1 * H);
    expect(isLongSession(frozen, endedAt)).toBe(false);
    expect(splitByDay(frozen, { timeZone: WAW, now: endedAt })).toEqual([
      { date: '2026-06-14', ms: 30 * MIN },
      { date: '2026-06-15', ms: 30 * MIN },
    ]);
  });

  it('assigns fractional millisecond remainder to the last day so sum equals effectiveMs', () => {
    // 2026-06-14 23:00 UTC (1h on day 1) + 2h on day 2 = 3h wall; pausedMs leaves 10ms effective
    const startedAt = Date.UTC(2026, 5, 14, 23, 0);
    const endedAt = startedAt + 3 * H;
    const s = session({ startedAt, endedAt, pausedMs: 3 * H - 10 });

    const parts = splitByDay(s, { timeZone: 'UTC', now: endedAt });

    // floor(10 * 1/3) = 3, floor(10 * 2/3) = 6, remainder 1 -> last day gets 7
    expect(parts).toEqual([
      { date: '2026-06-14', ms: 3 },
      { date: '2026-06-15', ms: 7 },
    ]);
  });

  it('does not create a zero-ms entry when session ends exactly at local midnight', () => {
    const startedAt = Date.UTC(2026, 5, 14, 21, 0); // 23:00 CEST
    const endedAt = Date.UTC(2026, 5, 14, 22, 0); // 00:00 CEST on 2026-06-15
    const s = session({ startedAt, endedAt });

    expect(splitByDay(s, { timeZone: WAW, now: endedAt })).toEqual([
      { date: '2026-06-14', ms: 1 * H },
    ]);
  });

  it('splits session accurately across a 23-hour spring DST transition day', () => {
    // 2026-03-29 in Europe/Warsaw lasts 23h: 2026-03-28T23:00Z .. 2026-03-29T22:00Z
    const startedAt = Date.UTC(2026, 2, 28, 22, 0); // 23:00 CET on 2026-03-28 (1h)
    const endedAt = Date.UTC(2026, 2, 29, 23, 0); // 01:00 CEST on 2026-03-30 (1h)
    const s = session({ startedAt, endedAt });

    expect(splitByDay(s, { timeZone: WAW, now: endedAt })).toEqual([
      { date: '2026-03-28', ms: 1 * H },
      { date: '2026-03-29', ms: 23 * H },
      { date: '2026-03-30', ms: 1 * H },
    ]);
  });
});
