import { describe, expect, it } from 'vitest';
import { pauseSession, resumeSession, stopSession, timerState } from './timer.ts';
import type { StudySession } from './types.ts';

const MIN = 60 * 1000;
const BASE_TIME = Date.UTC(2026, 5, 14, 12, 0);

function session(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 'ses-1',
    subjectId: 'sub-1',
    startedAt: BASE_TIME,
    pausedMs: 0,
    source: 'timer',
    ...overrides,
  };
}

describe('timer domain transitions', () => {
  it('D1: returns idle, paused, or running depending on endedAt and pausedAt', () => {
    expect(timerState(undefined)).toBe('idle');
    expect(timerState(session({ endedAt: BASE_TIME + 10 * MIN }))).toBe('idle');
    expect(timerState(session({ pausedAt: BASE_TIME + 5 * MIN }))).toBe('paused');
    expect(timerState(session())).toBe('running');
  });

  it('D2: pauses a running session and throws for paused or finished sessions', () => {
    const running = session();
    const paused = pauseSession(running, BASE_TIME + 5 * MIN);

    expect(paused).toEqual({
      ...running,
      pausedAt: BASE_TIME + 5 * MIN,
    });

    expect(() => pauseSession(paused, BASE_TIME + 6 * MIN)).toThrow(/paused/);
    expect(() =>
      pauseSession(session({ endedAt: BASE_TIME + 10 * MIN }), BASE_TIME + 11 * MIN),
    ).toThrow(/idle/);
  });

  it('D3: resumes a paused session by adding pause duration without pausedAt key and throws for running', () => {
    const paused = session({ pausedMs: 2 * MIN, pausedAt: BASE_TIME + 10 * MIN });
    const resumed = resumeSession(paused, BASE_TIME + 15 * MIN);

    expect(resumed).toEqual({
      id: 'ses-1',
      subjectId: 'sub-1',
      startedAt: BASE_TIME,
      pausedMs: 7 * MIN,
      source: 'timer',
    });
    expect('pausedAt' in resumed).toBe(false);

    // Clamps negative elapsed pause to 0
    const resumedEarlier = resumeSession(paused, BASE_TIME + 9 * MIN);
    expect(resumedEarlier.pausedMs).toBe(2 * MIN);
    expect('pausedAt' in resumedEarlier).toBe(false);

    expect(() => resumeSession(session(), BASE_TIME + 20 * MIN)).toThrow(/running/);
    expect(() =>
      resumeSession(session({ endedAt: BASE_TIME + 20 * MIN }), BASE_TIME + 25 * MIN),
    ).toThrow(/idle/);
  });

  it('D4: stops running and paused sessions with correct pausedMs handling and throws for finished', () => {
    const running = session({ note: 'Focus' });
    const stoppedRunning = stopSession(running, BASE_TIME + 30 * MIN);
    expect(stoppedRunning).toEqual({
      id: 'ses-1',
      subjectId: 'sub-1',
      startedAt: BASE_TIME,
      endedAt: BASE_TIME + 30 * MIN,
      pausedMs: 0,
      source: 'timer',
      note: 'Focus',
    });
    expect('pausedAt' in stoppedRunning).toBe(false);

    const paused = session({ pausedMs: 2 * MIN, pausedAt: BASE_TIME + 20 * MIN });
    const stoppedAfterPause = stopSession(paused, BASE_TIME + 30 * MIN);
    expect(stoppedAfterPause).toEqual({
      id: 'ses-1',
      subjectId: 'sub-1',
      startedAt: BASE_TIME,
      endedAt: BASE_TIME + 30 * MIN,
      pausedMs: 12 * MIN,
      source: 'timer',
    });
    expect('pausedAt' in stoppedAfterPause).toBe(false);

    const stoppedBeforePause = stopSession(paused, BASE_TIME + 15 * MIN);
    expect(stoppedBeforePause).toEqual({
      id: 'ses-1',
      subjectId: 'sub-1',
      startedAt: BASE_TIME,
      endedAt: BASE_TIME + 15 * MIN,
      pausedMs: 2 * MIN,
      source: 'timer',
    });
    expect('pausedAt' in stoppedBeforePause).toBe(false);

    expect(() => stopSession(stoppedRunning, BASE_TIME + 40 * MIN)).toThrow(/idle/);
  });

  it('D5: does not mutate frozen inputs across pause, resume, and stop', () => {
    const frozenRunning = Object.freeze(session());
    const paused = pauseSession(frozenRunning, BASE_TIME + 5 * MIN);
    expect(frozenRunning).toEqual(session());

    const frozenPaused = Object.freeze(paused);
    const resumed = resumeSession(frozenPaused, BASE_TIME + 10 * MIN);
    expect(frozenPaused).toEqual(session({ pausedAt: BASE_TIME + 5 * MIN }));

    const frozenResumed = Object.freeze(resumed);
    stopSession(frozenResumed, BASE_TIME + 20 * MIN);
    expect(frozenResumed).toEqual(session({ pausedMs: 5 * MIN }));

    stopSession(frozenPaused, BASE_TIME + 20 * MIN);
    expect(frozenPaused).toEqual(session({ pausedAt: BASE_TIME + 5 * MIN }));
  });
});
