import { describe, expect, it, vi } from 'vitest';
import { effectiveMs } from '../domain/index.ts';
import { createMemoryRepositories } from '../storage/index.ts';
import { createAppServices } from './index.ts';
import { createSubjectService } from './subjects.ts';
import { createTimerService } from './timer.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function setup() {
  let clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const deps = {
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
  };
  const subjects = createSubjectService(deps);
  const timer = createTimerService(deps);

  return {
    repos,
    subjects,
    timer,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('timer service', () => {
  it('B1: starts a session for an active subject and exposes it via getActive', async () => {
    const { subjects, timer, getClock } = setup();
    const created = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await timer.start(created.subject.id);

    expect(result).toEqual({
      ok: true,
      session: {
        id: 'id-2',
        subjectId: created.subject.id,
        startedAt: getClock(),
        pausedMs: 0,
        source: 'timer',
      },
    });
    expect(await timer.getActive()).toEqual(result.ok ? result.session : undefined);
  });

  it('B2: rejects start when active session exists or subject is archived or missing', async () => {
    const { subjects, timer } = setup();
    const activeSub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    const archivedSub = await subjects.create({ name: 'Fizyka', color: '#ef4444' });
    if (!activeSub.ok || !archivedSub.ok) return;
    await subjects.archive(archivedSub.subject.id);

    expect(await timer.start(archivedSub.subject.id)).toEqual({
      ok: false,
      error: 'subjectUnavailable',
    });
    expect(await timer.start('missing-subject')).toEqual({
      ok: false,
      error: 'subjectUnavailable',
    });

    await timer.start(activeSub.subject.id);
    expect(await timer.start(activeSub.subject.id)).toEqual({
      ok: false,
      error: 'activeExists',
    });
  });

  it('B3: accumulates multiple pauses and calculates effective duration on stop', async () => {
    const { subjects, timer, getClock, advance } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const startedAt = getClock();
    await timer.start(sub.subject.id);

    advance(10 * MIN);
    await timer.pause();
    advance(5 * MIN);
    await timer.resume();

    advance(20 * MIN);
    await timer.pause();
    advance(3 * MIN);
    await timer.resume();

    // Total elapsed from start = 10 + 5 + 20 + 3 + 22 = 60 min
    advance(22 * MIN);
    const stopped = await timer.stop();

    expect(stopped.ok).toBe(true);
    if (!stopped.ok) return;

    expect(stopped.session.startedAt).toBe(startedAt);
    expect(stopped.session.endedAt).toBe(startedAt + 60 * MIN);
    expect(stopped.session.pausedMs).toBe(8 * MIN);
    expect('pausedAt' in stopped.session).toBe(false);
    expect(effectiveMs(stopped.session, getClock())).toBe(52 * MIN);
    expect(await timer.getActive()).toBeUndefined();
  });

  it('B4: returns noActive without active session and invalidState on invalid transitions', async () => {
    const { subjects, timer } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    expect(await timer.pause()).toEqual({ ok: false, error: 'noActive' });
    expect(await timer.resume()).toEqual({ ok: false, error: 'noActive' });
    expect(await timer.stop()).toEqual({ ok: false, error: 'noActive' });

    await timer.start(sub.subject.id);
    expect(await timer.resume()).toEqual({ ok: false, error: 'invalidState' });

    await timer.pause();
    expect(await timer.pause()).toEqual({ ok: false, error: 'invalidState' });
  });

  it('B5: stops a 12h 00m session directly and requires confirmation for a 12h 01m session', async () => {
    const { repos, subjects, timer, getClock, advance } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    // 12h 00m → stops directly
    await timer.start(sub.subject.id);
    advance(12 * HOUR);
    const exact12h = await timer.stop();
    expect(exact12h.ok).toBe(true);
    if (exact12h.ok) {
      expect(exact12h.session.endedAt).toBe(getClock());
    }

    // 12h 01m → requires confirmation and leaves record active
    const second = await timer.start(sub.subject.id);
    if (!second.ok) return;
    advance(12 * HOUR + MIN);

    const over12h = await timer.stop();
    expect(over12h).toEqual({ ok: false, error: 'longSessionNeedsConfirm' });

    const stored = await repos.sessions.get(second.session.id);
    expect(stored).toBeDefined();
    expect(stored?.endedAt).toBeUndefined();
  });

  it('B6: accepts valid explicit endedAt for 13h session and rejects endedAt <= startedAt or > now', async () => {
    const { subjects, timer, getClock, advance } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const startedAt = getClock();
    await timer.start(sub.subject.id);
    advance(13 * HOUR);

    expect(await timer.stop(startedAt)).toEqual({ ok: false, error: 'endInvalid' });
    expect(await timer.stop(getClock() + MIN)).toEqual({ ok: false, error: 'endInvalid' });

    const confirmedEnd = startedAt + 2 * HOUR;
    const stopped = await timer.stop(confirmedEnd);
    expect(stopped.ok).toBe(true);
    if (stopped.ok) {
      expect(stopped.session.endedAt).toBe(confirmedEnd);
    }
  });

  it('B7: allows stopping a running session even after its subject has been archived', async () => {
    const { subjects, timer, advance } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    await timer.start(sub.subject.id);
    await subjects.archive(sub.subject.id);
    advance(15 * MIN);

    const stopped = await timer.stop();
    expect(stopped.ok).toBe(true);
    if (stopped.ok) {
      expect(stopped.session.endedAt).toBeDefined();
    }
    expect(await timer.getActive()).toBeUndefined();
  });

  it('H7: notifies sessions subscribers via shared ChangeEmitter on every timer save', async () => {
    let clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const services = createAppServices({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
    });

    const sub = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const listener = vi.fn();
    services.sessions.subscribe(listener);

    await services.timer.start(sub.subject.id);
    clock += 10 * MIN;
    await services.timer.pause();
    clock += 5 * MIN;
    await services.timer.resume();
    clock += 15 * MIN;
    await services.timer.stop();

    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('T1: trims and saves note on active session and keeps it after stop', async () => {
    const { repos, subjects, timer, advance } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const started = await timer.start(sub.subject.id);
    if (!started.ok) return;

    const noted = await timer.setNote('  y  ');
    expect(noted.ok).toBe(true);
    if (!noted.ok) return;
    expect(noted.session.note).toBe('y');
    expect((await repos.sessions.get(started.session.id))?.note).toBe('y');

    advance(30 * MIN);
    const stopped = await timer.stop();
    expect(stopped.ok).toBe(true);
    if (!stopped.ok) return;
    expect(stopped.session.note).toBe('y');
    expect((await repos.sessions.get(started.session.id))?.note).toBe('y');
  });

  it('T2: clears note key on blank string, rejects over 200 chars with noteTooLong, and rejects without active session with noActive', async () => {
    const { repos, subjects, timer } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    expect(await timer.setNote('x')).toEqual({ ok: false, error: 'noActive' });

    const started = await timer.start(sub.subject.id);
    if (!started.ok) return;

    await timer.setNote('y');
    const cleared = await timer.setNote('');
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect('note' in cleared.session).toBe(false);
    }
    const saved = await repos.sessions.get(started.session.id);
    expect(saved).toBeDefined();
    expect(saved && 'note' in saved).toBe(false);

    expect(await timer.setNote('a'.repeat(201))).toEqual({ ok: false, error: 'noteTooLong' });
  });

  it('T18-D1: skips save and session events when trimmed note matches existing note, then saves and emits on change', async () => {
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const services = createAppServices({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    const sub = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    await services.timer.start(sub.subject.id);
    const initial = await services.timer.setNote('x');
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    const saveSpy = vi.spyOn(repos.sessions, 'save');
    const listener = vi.fn();
    services.sessions.subscribe(listener);

    const unchanged = await services.timer.setNote('  x ');
    expect(unchanged).toEqual({ ok: true, session: initial.session });
    expect(saveSpy).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();

    const changed = await services.timer.setNote('y');
    expect(changed.ok).toBe(true);
    if (changed.ok) {
      expect(changed.session.note).toBe('y');
    }
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('T18-D2: skips save and session events when setting whitespace-only note on active session without note', async () => {
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const services = createAppServices({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    const sub = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const started = await services.timer.start(sub.subject.id);
    if (!started.ok) return;

    const saveSpy = vi.spyOn(repos.sessions, 'save');
    const listener = vi.fn();
    services.sessions.subscribe(listener);

    const result = await services.timer.setNote('   ');
    expect(result).toEqual({ ok: true, session: started.session });
    expect(saveSpy).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });
});
