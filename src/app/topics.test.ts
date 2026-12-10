import { describe, expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../storage/index.ts';
import { createAppServices } from './index.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function setup() {
  let clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });
  const listener = vi.fn();
  const unsubscribe = services.topics.subscribe(listener);

  return {
    repos,
    services,
    listener,
    unsubscribe,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('topic service', () => {
  it('Q1: marks open topic done with current clock, removes it from listOpen, and emits', async () => {
    const { repos, services, listener, getClock } = setup();
    const start = Date.UTC(2026, 5, 10, 10, 0);
    await repos.sessions.save({
      id: 'ses-1',
      subjectId: 'A',
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'x',
    });

    await services.topics.setDone('ses-1', true);

    const saved = await repos.sessions.get('ses-1');
    expect(saved?.noteDoneAt).toBe(getClock());
    expect(await services.topics.listOpen('A')).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('Q2: keeps existing noteDoneAt unchanged when setDone(true) is called again', async () => {
    const { repos, services, listener, getClock } = setup();
    const start = Date.UTC(2026, 5, 10, 10, 0);
    const doneAt = getClock() - HOUR;
    await repos.sessions.save({
      id: 'ses-1',
      subjectId: 'A',
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'x',
      noteDoneAt: doneAt,
    });

    await services.topics.setDone('ses-1', true);

    const saved = await repos.sessions.get('ses-1');
    expect(saved?.noteDoneAt).toBe(doneAt);
    expect(listener).not.toHaveBeenCalled();
  });

  it('Q3: removes noteDoneAt key on setDone(false) and restores topic in listOpen', async () => {
    const { repos, services, listener } = setup();
    const start = Date.UTC(2026, 5, 10, 10, 0);
    await repos.sessions.save({
      id: 'ses-1',
      subjectId: 'A',
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'x',
    });

    await services.topics.setDone('ses-1', true);
    listener.mockClear();

    await services.topics.setDone('ses-1', false);

    const saved = await repos.sessions.get('ses-1');
    expect(saved).toBeDefined();
    expect(saved && 'noteDoneAt' in saved).toBe(false);
    expect(await services.topics.listOpen('A')).toEqual([
      { sessionId: 'ses-1', note: 'x', date: '2026-06-10' },
    ]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('Q4: rejects setDone for missing session, session without note, and active session', async () => {
    const { repos, services } = setup();
    const start = Date.UTC(2026, 5, 10, 10, 0);
    await repos.sessions.save({
      id: 'ses-no-note',
      subjectId: 'A',
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
    });
    await repos.sessions.save({
      id: 'ses-active',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 5, 14, 10, 0),
      pausedMs: 0,
      source: 'timer',
      note: 'w',
    });

    await expect(services.topics.setDone('missing', true)).rejects.toThrow();
    await expect(services.topics.setDone('ses-no-note', true)).rejects.toThrow();
    await expect(services.topics.setDone('ses-active', true)).rejects.toThrow();
  });
});
