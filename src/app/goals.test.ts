import { describe, expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../storage/index.ts';
import { createChangeEmitter } from './events.ts';
import { createGoalsService } from './goals.ts';
import { createAppServices } from './index.ts';
import { createSubjectService } from './subjects.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function setup(tz = 'Europe/Warsaw', initialClock = Date.UTC(2026, 5, 14, 12, 0)) {
  let clock = initialClock;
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
  const goals = createGoalsService(deps, events);

  return {
    repos,
    events,
    subjects,
    goals,
    getClock: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('createGoalsService', () => {
  it('G1: returns current Monday-Sunday range and empty subject map when there are no sessions', async () => {
    const { goals } = setup();

    const week = await goals.getWeek();

    expect(week).toEqual({
      from: '2026-06-08',
      to: '2026-06-14',
      bySubjectMs: {},
    });
  });

  it('G2: sums current week sessions per subject and excludes previous week', async () => {
    const { repos, subjects, goals } = setup();

    const math = await subjects.create({
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
    });
    const physics = await subjects.create({
      name: 'Fizyka',
      color: '#10b981',
      weeklyGoalMinutes: 60,
    });
    expect(math.ok && physics.ok).toBe(true);
    if (!math.ok || !physics.ok) {
      return;
    }

    await repos.sessions.save({
      id: 's-1',
      subjectId: math.subject.id,
      startedAt: Date.UTC(2026, 5, 14, 10, 0),
      endedAt: Date.UTC(2026, 5, 14, 10, 30),
      pausedMs: 0,
      source: 'manual',
    });
    await repos.sessions.save({
      id: 's-2',
      subjectId: math.subject.id,
      startedAt: Date.UTC(2026, 5, 8, 10, 0),
      endedAt: Date.UTC(2026, 5, 8, 10, 45),
      pausedMs: 0,
      source: 'manual',
    });
    await repos.sessions.save({
      id: 's-3',
      subjectId: physics.subject.id,
      startedAt: Date.UTC(2026, 5, 7, 10, 0),
      endedAt: Date.UTC(2026, 5, 7, 11, 0),
      pausedMs: 0,
      source: 'manual',
    });

    const week = await goals.getWeek();

    expect(week).toEqual({
      from: '2026-06-08',
      to: '2026-06-14',
      bySubjectMs: { [math.subject.id]: 75 * MIN },
    });
  });

  it('G3: splits Sunday-to-Monday midnight session by configured timeZone', async () => {
    const repos = createMemoryRepositories();
    const clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;

    const subjects = createSubjectService({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
    });
    const math = await subjects.create({
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
    });
    expect(math.ok).toBe(true);
    if (!math.ok) {
      return;
    }

    await repos.sessions.save({
      id: 's-midnight',
      subjectId: math.subject.id,
      startedAt: Date.UTC(2026, 5, 7, 21, 30),
      endedAt: Date.UTC(2026, 5, 7, 22, 30),
      pausedMs: 0,
      source: 'manual',
    });

    const warsawGoals = createGoalsService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'Europe/Warsaw',
      },
      createChangeEmitter(),
    );
    const laGoals = createGoalsService(
      {
        repos,
        now: () => clock,
        newId: () => `id-${++seq}`,
        timeZone: () => 'America/Los_Angeles',
      },
      createChangeEmitter(),
    );

    const warsawWeek = await warsawGoals.getWeek();
    expect(warsawWeek.bySubjectMs).toEqual({ [math.subject.id]: 30 * MIN });

    const laWeek = await laGoals.getWeek();
    expect(laWeek.bySubjectMs).toEqual({});
  });

  it('G4: includes active session duration up to now', async () => {
    const { repos, subjects, goals, getClock } = setup();

    const math = await subjects.create({
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
    });
    expect(math.ok).toBe(true);
    if (!math.ok) {
      return;
    }

    await repos.sessions.save({
      id: 's-active',
      subjectId: math.subject.id,
      startedAt: getClock() - 30 * MIN,
      pausedMs: 0,
      source: 'manual',
    });

    const week = await goals.getWeek();
    expect(week.bySubjectMs).toEqual({ [math.subject.id]: 30 * MIN });
  });

  it('G5: notifies goals.subscribe listeners on timer start, timer stop, and manual session add', async () => {
    let clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos = createMemoryRepositories();
    const services = createAppServices({
      repos,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    const created = await services.subjects.create({
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const listener = vi.fn();
    const unsubscribe = services.goals.subscribe(listener);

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

  it('T16-A1: returns 8 completed weeks from oldest to newest with empty subject maps and Warsaw endsAt when there are no sessions', async () => {
    const { goals } = setup();

    const weeks = await goals.getPastWeeks(8);

    expect(weeks).toHaveLength(8);
    expect(weeks[0]?.from).toBe('2026-04-13');
    expect(weeks[0]?.to).toBe('2026-04-19');
    expect(weeks[7]).toEqual({
      from: '2026-06-01',
      to: '2026-06-07',
      endsAt: Date.UTC(2026, 5, 7, 22, 0),
      bySubjectMs: {},
    });
    for (const week of weeks) {
      expect(week.bySubjectMs).toEqual({});
    }
  });

  it('T16-A2: splits Sunday-to-Monday midnight session so only Sunday portion is counted in last past week and current week is excluded', async () => {
    const { repos, goals } = setup();

    await repos.subjects.save({
      id: 'sub-a',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 60,
      createdAt: Date.UTC(2026, 0, 1),
    });
    await repos.sessions.save({
      id: 's-midnight',
      subjectId: 'sub-a',
      startedAt: Date.UTC(2026, 5, 7, 21, 30),
      endedAt: Date.UTC(2026, 5, 7, 22, 30),
      pausedMs: 0,
      source: 'manual',
    });

    const weeks = await goals.getPastWeeks(8);

    expect(weeks).toHaveLength(8);
    expect(weeks[7]).toEqual({
      from: '2026-06-01',
      to: '2026-06-07',
      endsAt: Date.UTC(2026, 5, 7, 22, 0),
      bySubjectMs: { 'sub-a': 30 * MIN },
    });
    expect(weeks.some((w) => w.from === '2026-06-08')).toBe(false);
  });

  it('T16-A3: computes past weeks and DST-aware endsAt across Europe/Warsaw spring forward transition', async () => {
    const { goals } = setup('Europe/Warsaw', Date.UTC(2026, 3, 5, 12, 0));

    const weeks = await goals.getPastWeeks(2);

    expect(weeks).toEqual([
      {
        from: '2026-03-16',
        to: '2026-03-22',
        endsAt: Date.UTC(2026, 2, 22, 23, 0),
        bySubjectMs: {},
      },
      {
        from: '2026-03-23',
        to: '2026-03-29',
        endsAt: Date.UTC(2026, 2, 29, 22, 0),
        bySubjectMs: {},
      },
    ]);
  });
});
