import { describe, expect, it, vi } from 'vitest';
import { toDateKey } from '../domain/index.ts';
import { createMemoryRepositories } from '../storage/index.ts';
import { createActivityService, HEATMAP_WEEKS } from './activity.ts';
import { createChangeEmitter } from './events.ts';
import { createAppServices } from './index.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function setup(tz = 'Europe/Warsaw') {
  let clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const events = createChangeEmitter();
  const activity = createActivityService(
    {
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => tz,
    },
    events,
  );

  return {
    repos,
    events,
    activity,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('createActivityService', () => {
  it('A1: returns empty 53-week overview with 371 zero cells when there are no sessions', async () => {
    const { activity } = setup();

    const overview = await activity.getOverview(HEATMAP_WEEKS);
    const cells = overview.columns.flat().filter((cell) => cell !== null);

    expect(overview.today).toBe('2026-06-14');
    expect(overview.columns).toHaveLength(53);
    expect(cells).toHaveLength(371);
    expect(cells.every((cell) => cell.level === 0)).toBe(true);
    expect(overview.totalMs).toBe(0);
    expect(overview.activeDays).toBe(0);
    expect(overview.currentStreak).toBe(0);
    expect(overview.longestStreak).toBe(0);
  });

  it('A2: assigns session crossing UTC midnight to the local day of the configured timeZone', async () => {
    const repos = createMemoryRepositories();
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;

    await repos.sessions.save({
      id: 's-1',
      subjectId: 'sub-1',
      startedAt: Date.UTC(2026, 5, 13, 23, 30),
      endedAt: Date.UTC(2026, 5, 14, 0, 30),
      pausedMs: 0,
      source: 'timer',
    });

    const warsawService = createActivityService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'Europe/Warsaw',
      },
      createChangeEmitter(),
    );
    const laService = createActivityService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'America/Los_Angeles',
      },
      createChangeEmitter(),
    );

    const warsawOverview = await warsawService.getOverview(HEATMAP_WEEKS);
    const warsawCell = warsawOverview.columns.flat().find((c) => c?.date === '2026-06-14');
    expect(warsawCell?.totalMs).toBe(60 * MIN);

    const laOverview = await laService.getOverview(HEATMAP_WEEKS);
    const laCell = laOverview.columns.flat().find((c) => c?.date === '2026-06-13');
    expect(laCell?.totalMs).toBe(60 * MIN);
  });

  it('A3: includes currently active session up to now in today cell', async () => {
    const { repos, activity, getClock } = setup();

    await repos.sessions.save({
      id: 's-active',
      subjectId: 'sub-1',
      startedAt: getClock() - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    });

    const overview = await activity.getOverview(HEATMAP_WEEKS);
    const todayCell = overview.columns.flat().find((c) => c?.date === '2026-06-14');

    expect(todayCell?.totalMs).toBe(30 * MIN);
    expect(overview.totalMs).toBe(30 * MIN);
    expect(overview.activeDays).toBe(1);
  });

  it('A4: computes streaks from full history while scoping activeDays and columns to heatmap range', async () => {
    const { repos, activity, getClock } = setup();
    const offsets = [400, 399, 398, 1, 0];

    for (const [idx, daysAgo] of offsets.entries()) {
      const start = getClock() - daysAgo * DAY;
      await repos.sessions.save({
        id: `s-${idx + 1}`,
        subjectId: 'sub-1',
        startedAt: start,
        endedAt: start + 30 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
    }

    const overview = await activity.getOverview(HEATMAP_WEEKS);
    const allCells = overview.columns.flat();

    expect(overview.currentStreak).toBe(2);
    expect(overview.longestStreak).toBe(3);
    expect(overview.activeDays).toBe(2);
    expect(overview.totalMs).toBe(60 * MIN);
    expect(allCells.find((c) => c?.date === '2025-05-10')).toBeUndefined();
  });

  it('A5: notifies activity.subscribe listeners on timer start, timer stop, and manual session add', async () => {
    let clock = Date.UTC(2026, 5, 14, 12, 0);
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
    const unsubscribe = services.activity.subscribe(listener);

    await services.timer.start(created.subject.id);
    expect(listener).toHaveBeenCalledTimes(1);

    clock += 20 * MIN;
    await services.timer.stop();
    expect(listener).toHaveBeenCalledTimes(2);

    await services.sessions.add({
      subjectId: created.subject.id,
      startedAt: clock - 2 * HOUR,
      endedAt: clock - HOUR,
    });
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
  });

  it('A6: falls back to runtime Intl timeZone when AppDeps.timeZone is omitted', async () => {
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const activity = createActivityService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
      },
      createChangeEmitter(),
    );

    const overview = await activity.getOverview(HEATMAP_WEEKS);
    const expectedToday = toDateKey(clock, Intl.DateTimeFormat().resolvedOptions().timeZone);

    expect(overview.today).toBe(expectedToday);
  });

  it('T15-A1: returns heatmap from date and running flag for empty, running, and paused states', async () => {
    const { repos, activity, getClock } = setup();

    const emptyOverview = await activity.getOverview(HEATMAP_WEEKS);
    expect(emptyOverview.from).toBe('2025-06-09');
    expect(emptyOverview.running).toBe(false);

    await repos.sessions.save({
      id: 'ses-active',
      subjectId: 'A',
      startedAt: getClock() - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    });
    const runningOverview = await activity.getOverview(HEATMAP_WEEKS);
    expect(runningOverview.from).toBe('2025-06-09');
    expect(runningOverview.running).toBe(true);

    await repos.sessions.save({
      id: 'ses-active',
      subjectId: 'A',
      startedAt: getClock() - 30 * MIN,
      pausedAt: getClock() - 10 * MIN,
      pausedMs: 0,
      source: 'timer',
    });
    const pausedOverview = await activity.getOverview(HEATMAP_WEEKS);
    expect(pausedOverview.from).toBe('2025-06-09');
    expect(pausedOverview.running).toBe(false);
  });

  it('T15-A2: returns dayDetail for stored sessions on requested date', async () => {
    const { repos, activity } = setup();

    await repos.sessions.save({
      id: 'ses-a',
      subjectId: 'A',
      startedAt: Date.UTC(2026, 5, 13, 8, 0),
      endedAt: Date.UTC(2026, 5, 13, 9, 0),
      pausedMs: 0,
      source: 'manual',
      note: 'całki',
    });
    await repos.sessions.save({
      id: 'ses-b',
      subjectId: 'B',
      startedAt: Date.UTC(2026, 5, 13, 10, 0),
      endedAt: Date.UTC(2026, 5, 13, 10, 30),
      pausedMs: 0,
      source: 'manual',
    });

    const detail = await activity.getDay('2026-06-13');

    expect(detail).toEqual({
      date: '2026-06-13',
      totalMs: 90 * MIN,
      bySubject: [
        { subjectId: 'A', ms: 60 * MIN, share: 2 / 3 },
        { subjectId: 'B', ms: 30 * MIN, share: 1 / 3 },
      ],
      sessions: [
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
      ],
    });
  });
});
