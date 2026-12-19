import { describe, expect, it, vi } from 'vitest';
import { startOfDay } from '../domain/index.ts';
import { createMemoryRepositories } from '../storage/index.ts';
import { createChangeEmitter } from './events.ts';
import { createAppServices } from './index.ts';
import { createStatsService } from './stats.ts';
import { createSubjectService } from './subjects.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function setup(tz = 'Europe/Warsaw', initialClock = Date.UTC(2026, 5, 14, 12, 0)) {
  const clock = initialClock;
  let seq = 0;
  const repos = createMemoryRepositories();
  const events = createChangeEmitter();
  const deps = {
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => tz,
  };
  const subjects = createSubjectService(deps);
  const stats = createStatsService(deps, events);

  return {
    repos,
    events,
    subjects,
    stats,
    clock,
  };
}

describe('createStatsService', () => {
  it('T26-A1: returns empty stats overview with 12 zero weeks and zero breakdowns when there are no sessions', async () => {
    const { stats } = setup();

    const overview = await stats.getOverview();

    expect(overview.hasData).toBe(false);
    expect(overview.weeks).toHaveLength(12);
    for (const week of overview.weeks) {
      expect(week.ms).toBe(0);
    }
    expect(overview.averageWeekMs).toBe(0);
    expect(overview.weekdayMs).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(overview.dayParts).toEqual({
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: 0,
    });
    expect(overview.dayPartsFrom).toBe('2026-05-16');
    expect(overview.dayPartsTo).toBe('2026-06-14');
  });

  it('T26-A2: aggregates current and past weeks including archived subject sessions and computes average and 30-day window', async () => {
    const tz = 'Europe/Warsaw';
    const { repos, subjects, stats } = setup(tz);

    const active = await subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    const archived = await subjects.create({ name: 'Fizyka', color: '#10b981' });
    expect(active.ok && archived.ok).toBe(true);
    if (!active.ok || !archived.ok) {
      return;
    }

    await subjects.archive(archived.subject.id);

    // 2 weeks earlier: 2026-05-27 (Wednesday) 10:00–12:00 local (archived subject)
    const wedStart = startOfDay('2026-05-27', tz);
    await repos.sessions.save({
      id: 's-past',
      subjectId: archived.subject.id,
      startedAt: wedStart + 10 * HOUR,
      endedAt: wedStart + 12 * HOUR,
      pausedMs: 0,
      source: 'manual',
    });

    // Current week: 2026-06-14 (Sunday) 09:00–10:00 local (active subject)
    const sunStart = startOfDay('2026-06-14', tz);
    await repos.sessions.save({
      id: 's-current',
      subjectId: active.subject.id,
      startedAt: sunStart + 9 * HOUR,
      endedAt: sunStart + 10 * HOUR,
      pausedMs: 0,
      source: 'manual',
    });

    const overview = await stats.getOverview();

    expect(overview.hasData).toBe(true);
    expect(overview.weeks).toHaveLength(12);
    expect(overview.weeks[11]).toEqual({
      from: '2026-06-08',
      to: '2026-06-14',
      ms: HOUR,
    });
    expect(overview.weeks[10]).toEqual({
      from: '2026-06-01',
      to: '2026-06-07',
      ms: 0,
    });
    expect(overview.weeks[9]).toEqual({
      from: '2026-05-25',
      to: '2026-05-31',
      ms: 2 * HOUR,
    });
    expect(overview.averageWeekMs).toBe(HOUR);
    expect(overview.weekdayMs).toEqual([0, 0, 2 * HOUR, 0, 0, 0, HOUR]);
    expect(overview.dayPartsFrom).toBe('2026-05-16');
    expect(overview.dayPartsTo).toBe('2026-06-14');
    expect(overview.dayParts).toEqual({
      morning: 3 * HOUR,
      afternoon: 0,
      evening: 0,
      night: 0,
    });
  });

  it('T26-A3: notifies stats.subscribe listeners when a session is added via sessions service', async () => {
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const services = createAppServices({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    const created = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const listener = vi.fn();
    const unsubscribe = services.stats.subscribe(listener);

    await services.sessions.add({
      subjectId: created.subject.id,
      startedAt: clock - 2 * HOUR,
      endedAt: clock - HOUR,
    });

    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
