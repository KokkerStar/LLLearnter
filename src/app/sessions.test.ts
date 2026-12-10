import { describe, expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../storage/index.ts';
import { createChangeEmitter } from './events.ts';
import { createSessionService } from './sessions.ts';
import { createSubjectService } from './subjects.ts';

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
  const events = createChangeEmitter();
  const sessions = createSessionService(deps, events);
  const listener = vi.fn();
  const unsubscribe = sessions.subscribe(listener);

  return {
    repos,
    subjects,
    sessions,
    listener,
    unsubscribe,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('session service', () => {
  it('H1: adds a valid manual session with pausedMs 0 and notifies subscribers', async () => {
    const { repos, subjects, sessions, listener, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const startedAt = getClock() - 2 * HOUR;
    const endedAt = getClock() - 30 * MIN;

    const result = await sessions.add({
      subjectId: sub.subject.id,
      startedAt,
      endedAt,
      note: '  Powtórka  ',
    });

    expect(result).toEqual({
      ok: true,
      session: {
        id: 'id-2',
        subjectId: sub.subject.id,
        startedAt,
        endedAt,
        pausedMs: 0,
        source: 'manual',
        note: 'Powtórka',
      },
    });
    expect(await repos.sessions.get('id-2')).toEqual(result.ok ? result.session : undefined);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('H2: rejects invalid session input without modifying repo or notifying subscribers', async () => {
    const { repos, subjects, sessions, listener, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const result = await sessions.add({
      subjectId: sub.subject.id,
      startedAt: getClock(),
      endedAt: getClock() - HOUR,
    });

    expect(result).toEqual({
      ok: false,
      errors: { range: 'rangeInvalid' },
    });
    expect(await repos.sessions.listAll()).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('H3: updates timer session preserving id, source, and pausedMs while omitting blank note key', async () => {
    const { repos, subjects, sessions, listener, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    await repos.sessions.save({
      id: 'ses-timer',
      subjectId: sub.subject.id,
      startedAt: getClock() - 2 * HOUR,
      endedAt: getClock() - HOUR,
      pausedMs: 5 * MIN,
      source: 'timer',
      note: 'Old note',
    });

    const newStart = getClock() - 3 * HOUR;
    const newEnd = getClock() - HOUR;
    const result = await sessions.update('ses-timer', {
      subjectId: sub.subject.id,
      startedAt: newStart,
      endedAt: newEnd,
      note: '   ',
    });

    expect(result).toEqual({
      ok: true,
      session: {
        id: 'ses-timer',
        subjectId: sub.subject.id,
        startedAt: newStart,
        endedAt: newEnd,
        pausedMs: 5 * MIN,
        source: 'timer',
      },
    });

    const saved = await repos.sessions.get('ses-timer');
    expect(saved && 'note' in saved).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('H4: rejects update and remove for active sessions and unknown ids', async () => {
    const { repos, subjects, sessions, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    await repos.sessions.save({
      id: 'ses-active',
      subjectId: sub.subject.id,
      startedAt: getClock() - HOUR,
      pausedMs: 0,
      source: 'timer',
    });

    const input = {
      subjectId: sub.subject.id,
      startedAt: getClock() - 2 * HOUR,
      endedAt: getClock() - HOUR,
    };

    await expect(sessions.update('ses-active', input)).rejects.toThrow();
    await expect(sessions.remove('ses-active')).rejects.toThrow();
    await expect(sessions.update('missing', input)).rejects.toThrow();
    await expect(sessions.remove('missing')).rejects.toThrow();
  });

  it('H5: removes a finished session and notifies subscribers', async () => {
    const { repos, subjects, sessions, listener, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const added = await sessions.add({
      subjectId: sub.subject.id,
      startedAt: getClock() - 2 * HOUR,
      endedAt: getClock() - HOUR,
    });
    if (!added.ok) return;
    listener.mockClear();

    await sessions.remove(added.session.id);

    expect(await repos.sessions.get(added.session.id)).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('H6: listRecent returns at most limit finished sessions sorted by startedAt descending', async () => {
    const { repos, subjects, sessions, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    await repos.sessions.save({
      id: 'ses-1',
      subjectId: sub.subject.id,
      startedAt: getClock() - 5 * HOUR,
      endedAt: getClock() - 4 * HOUR,
      pausedMs: 0,
      source: 'manual',
    });
    await repos.sessions.save({
      id: 'ses-2',
      subjectId: sub.subject.id,
      startedAt: getClock() - 3 * HOUR,
      endedAt: getClock() - 2 * HOUR,
      pausedMs: 0,
      source: 'timer',
    });
    await repos.sessions.save({
      id: 'ses-3',
      subjectId: sub.subject.id,
      startedAt: getClock() - 2 * HOUR,
      endedAt: getClock() - HOUR,
      pausedMs: 0,
      source: 'manual',
    });
    await repos.sessions.save({
      id: 'ses-active',
      subjectId: sub.subject.id,
      startedAt: getClock() - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    });

    const recent = await sessions.listRecent(2);
    expect(recent.map((item) => item.id)).toEqual(['ses-3', 'ses-2']);
  });

  it('Q5: preserves noteDoneAt when normalized note is unchanged and removes it when note changes or becomes blank', async () => {
    const { repos, subjects, sessions, getClock } = setup();
    const sub = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!sub.ok) return;

    const startedAt = Date.UTC(2026, 5, 10, 10, 0);
    const endedAt = startedAt + 30 * MIN;
    const doneAt = getClock() - HOUR;

    await repos.sessions.save({
      id: 'ses-topic',
      subjectId: sub.subject.id,
      startedAt,
      endedAt,
      pausedMs: 0,
      source: 'manual',
      note: 'x',
      noteDoneAt: doneAt,
    });

    // Same normalized note with extra whitespace → noteDoneAt preserved
    const same = await sessions.update('ses-topic', {
      subjectId: sub.subject.id,
      startedAt,
      endedAt,
      note: 'x ',
    });
    expect(same.ok).toBe(true);
    const afterSame = await repos.sessions.get('ses-topic');
    expect(afterSame?.noteDoneAt).toBe(doneAt);

    // Changed note → noteDoneAt removed
    const changed = await sessions.update('ses-topic', {
      subjectId: sub.subject.id,
      startedAt,
      endedAt,
      note: 'x2',
    });
    expect(changed.ok).toBe(true);
    const afterChanged = await repos.sessions.get('ses-topic');
    expect(afterChanged?.note).toBe('x2');
    expect(afterChanged && 'noteDoneAt' in afterChanged).toBe(false);

    // Re-mark done, then clear note → both noteDoneAt and note removed
    await repos.sessions.save({ ...afterChanged!, noteDoneAt: doneAt });
    const cleared = await sessions.update('ses-topic', {
      subjectId: sub.subject.id,
      startedAt,
      endedAt,
      note: '',
    });
    expect(cleared.ok).toBe(true);
    const afterCleared = await repos.sessions.get('ses-topic');
    expect(afterCleared && 'noteDoneAt' in afterCleared).toBe(false);
    expect(afterCleared && 'note' in afterCleared).toBe(false);
  });
});
