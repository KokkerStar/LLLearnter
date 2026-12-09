import { describe, expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../storage/index.ts';
import { createChangeEmitter } from './events.ts';
import { createAppServices } from './index.ts';
import { createSummaryService, SUMMARY_PERIODS } from './summary.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function setup(tz = 'Europe/Warsaw') {
  let clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const events = createChangeEmitter();
  const summary = createSummaryService(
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
    summary,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('createSummaryService', () => {
  it('S1: returns zero totals and empty subject maps for all 4 periods when there are no sessions', async () => {
    const { summary } = setup();

    const overview = await summary.getOverview();

    for (const period of SUMMARY_PERIODS) {
      expect(overview[period].totalMs).toBe(0);
      expect(overview[period].bySubjectMs).toEqual({});
      expect(overview[period].to).toBe('2026-06-14');
    }

    expect(overview.today.from).toBe('2026-06-14');
    expect(overview['7d'].from).toBe('2026-06-08');
    expect(overview['30d'].from).toBe('2026-05-16');
    expect(overview.all.from).toBe('2026-06-14');
  });

  it('S2: sums rolling periods and splits totals by subject', async () => {
    const { repos, summary, getClock } = setup();
    const clock = getClock();

    const entries = [
      { id: 's-1', subjectId: 'sub-a', daysAgo: 0, durationMs: 30 * MIN },
      { id: 's-2', subjectId: 'sub-b', daysAgo: 3, durationMs: 60 * MIN },
      { id: 's-3', subjectId: 'sub-a', daysAgo: 10, durationMs: 45 * MIN },
      { id: 's-4', subjectId: 'sub-b', daysAgo: 40, durationMs: 20 * MIN },
    ];

    for (const entry of entries) {
      const startedAt = clock - entry.daysAgo * DAY - 2 * HOUR;
      await repos.sessions.save({
        id: entry.id,
        subjectId: entry.subjectId,
        startedAt,
        endedAt: startedAt + entry.durationMs,
        pausedMs: 0,
        source: 'manual',
      });
    }

    const overview = await summary.getOverview();

    expect(overview.today.totalMs).toBe(30 * MIN);
    expect(overview.today.bySubjectMs).toEqual({ 'sub-a': 30 * MIN });

    expect(overview['7d'].totalMs).toBe(90 * MIN);
    expect(overview['7d'].bySubjectMs).toEqual({ 'sub-a': 30 * MIN, 'sub-b': 60 * MIN });

    expect(overview['30d'].totalMs).toBe(135 * MIN);
    expect(overview['30d'].bySubjectMs).toEqual({ 'sub-a': 75 * MIN, 'sub-b': 60 * MIN });

    expect(overview.all.totalMs).toBe(155 * MIN);
    expect(overview.all.bySubjectMs).toEqual({ 'sub-a': 75 * MIN, 'sub-b': 80 * MIN });
    expect(overview.all.from).toBe('2026-05-05');
    expect(overview.all.to).toBe('2026-06-14');
  });

  it('S3: respects configured timeZone for sessions crossing UTC midnight', async () => {
    const repos = createMemoryRepositories();
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;

    await repos.sessions.save({
      id: 's-1',
      subjectId: 'sub-a',
      startedAt: Date.UTC(2026, 5, 13, 23, 30),
      endedAt: Date.UTC(2026, 5, 14, 0, 30),
      pausedMs: 0,
      source: 'timer',
    });

    const warsawService = createSummaryService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'Europe/Warsaw',
      },
      createChangeEmitter(),
    );
    const laService = createSummaryService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'America/Los_Angeles',
      },
      createChangeEmitter(),
    );

    const warsawOverview = await warsawService.getOverview();
    expect(warsawOverview.today.totalMs).toBe(60 * MIN);

    const laOverview = await laService.getOverview();
    expect(laOverview.today.totalMs).toBe(0);
    expect(laOverview['7d'].totalMs).toBe(60 * MIN);
  });

  it('S4: includes currently active session up to now in today summary', async () => {
    const { repos, summary, getClock } = setup();

    await repos.sessions.save({
      id: 's-active',
      subjectId: 'sub-a',
      startedAt: getClock() - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    });

    const overview = await summary.getOverview();
    expect(overview.today.totalMs).toBe(30 * MIN);
    expect(overview.today.bySubjectMs).toEqual({ 'sub-a': 30 * MIN });
  });

  it('S5: notifies summary.subscribe listeners on timer start, timer stop, and manual session add', async () => {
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
    const unsubscribe = services.summary.subscribe(listener);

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
});
