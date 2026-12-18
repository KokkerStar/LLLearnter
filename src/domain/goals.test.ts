import { describe, expect, it } from 'vitest';
import {
  goalChart,
  goalHistory,
  goalProgress,
  weekRange,
  type GoalProgress,
  type PastWeek,
} from './goals.ts';
import { addDays, startOfDay } from './time.ts';
import type { DateKey, Subject } from './types.ts';

const MIN = 60 * 1000;
const WARSAW = 'Europe/Warsaw';

function makeSubject(overrides: Partial<Subject> & Pick<Subject, 'id' | 'name'>): Subject {
  return {
    color: '#3b82f6',
    createdAt: Date.UTC(2026, 0, 1),
    ...overrides,
  };
}

function makePastWeek(
  from: DateKey,
  to: DateKey,
  bySubjectMs: Record<string, number> = {},
): PastWeek {
  return {
    from,
    to,
    endsAt: startOfDay(addDays(to, 1), WARSAW),
    bySubjectMs,
  };
}

describe('weekRange', () => {
  it('D1: returns Monday-Sunday range for both Sunday and Monday of the same week', () => {
    expect(weekRange('2026-06-14')).toEqual({ from: '2026-06-08', to: '2026-06-14' });
    expect(weekRange('2026-06-08')).toEqual({ from: '2026-06-08', to: '2026-06-14' });
  });

  it('D2: handles DST transition day and year boundary week', () => {
    expect(weekRange('2026-03-29')).toEqual({ from: '2026-03-23', to: '2026-03-29' });
    expect(weekRange('2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
});

describe('goalProgress', () => {
  it('D3: returns empty array when subjects list is empty', () => {
    expect(goalProgress([], { a: 1 })).toEqual([]);
  });

  it('D4: includes only active subjects with weeklyGoalMinutes preserving subject order', () => {
    const subjects: Subject[] = [
      makeSubject({ id: 'a', name: 'Matematyka', weeklyGoalMinutes: 120 }),
      makeSubject({ id: 'b', name: 'Historia' }),
      makeSubject({
        id: 'c',
        name: 'Biologia',
        weeklyGoalMinutes: 60,
        archivedAt: Date.UTC(2026, 5, 1),
      }),
      makeSubject({ id: 'd', name: 'Fizyka', weeklyGoalMinutes: 60 }),
    ];

    const result = goalProgress(subjects, {
      a: 30 * MIN,
      b: 50 * MIN,
      c: 60 * MIN,
    });

    expect(result).toEqual([
      { subjectId: 'a', goalMs: 7_200_000, doneMs: 1_800_000, ratio: 0.25 },
      { subjectId: 'd', goalMs: 3_600_000, doneMs: 0, ratio: 0 },
    ]);
  });

  it('D5: does not cap ratio when logged duration exceeds weekly goal', () => {
    const subjects: Subject[] = [
      makeSubject({ id: 'a', name: 'Matematyka', weeklyGoalMinutes: 60 }),
    ];

    const result = goalProgress(subjects, { a: 90 * MIN });

    expect(result).toHaveLength(1);
    expect(result[0]?.ratio).toBeCloseTo(1.5);
  });
});

describe('goalHistory', () => {
  it('T16-D1: returns empty array for no subjects, subject without goal, and archived subject with goal', () => {
    const weeks: PastWeek[] = [makePastWeek('2026-06-01', '2026-06-07', { a: 60 * MIN })];

    expect(goalHistory([], weeks)).toEqual([]);

    const noGoal = makeSubject({ id: 'a', name: 'Matematyka' });
    expect(goalHistory([noGoal], weeks)).toEqual([]);

    const archived = makeSubject({
      id: 'a',
      name: 'Matematyka',
      weeklyGoalMinutes: 60,
      archivedAt: Date.UTC(2026, 5, 1),
    });
    expect(goalHistory([archived], weeks)).toEqual([]);
  });

  it('T16-D2: marks weeks met when doneMs reaches goalMs and counts met weeks', () => {
    const subjectA = makeSubject({
      id: 'a',
      name: 'Matematyka',
      weeklyGoalMinutes: 60,
      createdAt: Date.UTC(2026, 0, 1),
    });
    const weeks: PastWeek[] = [
      makePastWeek('2026-05-18', '2026-05-24', { a: 60 * MIN }),
      makePastWeek('2026-05-25', '2026-05-31', { a: 59 * MIN }),
      makePastWeek('2026-06-01', '2026-06-07'),
    ];

    const result = goalHistory([subjectA], weeks);

    expect(result).toEqual([
      {
        subjectId: 'a',
        goalMs: 60 * MIN,
        weeks: [
          { from: '2026-05-18', to: '2026-05-24', doneMs: 60 * MIN, met: true },
          { from: '2026-05-25', to: '2026-05-31', doneMs: 59 * MIN, met: false },
          { from: '2026-06-01', to: '2026-06-07', doneMs: 0, met: false },
        ],
        metCount: 1,
      },
    ]);
  });

  it('T16-D3: excludes weeks ended before subject createdAt and includes creation week', () => {
    const subjectB = makeSubject({
      id: 'b',
      name: 'Fizyka',
      weeklyGoalMinutes: 120,
      createdAt: Date.UTC(2026, 4, 27, 10, 0),
    });
    const weeks: PastWeek[] = [
      makePastWeek('2026-05-18', '2026-05-24'),
      makePastWeek('2026-05-25', '2026-05-31'),
      makePastWeek('2026-06-01', '2026-06-07'),
    ];

    const result = goalHistory([subjectB], weeks);

    expect(result).toHaveLength(1);
    expect(result[0]?.weeks).toEqual([
      { from: '2026-05-25', to: '2026-05-31', doneMs: 0, met: false },
      { from: '2026-06-01', to: '2026-06-07', doneMs: 0, met: false },
    ]);
    expect(result[0]?.metCount).toBe(0);
  });

  it('T16-D4: excludes week when subject createdAt equals week endsAt exactly', () => {
    const weekEnded = makePastWeek('2026-05-25', '2026-05-31');
    const weekAfter = makePastWeek('2026-06-01', '2026-06-07');
    const subjectB = makeSubject({
      id: 'b',
      name: 'Fizyka',
      weeklyGoalMinutes: 120,
      createdAt: weekEnded.endsAt,
    });

    const result = goalHistory([subjectB], [weekEnded, weekAfter]);

    expect(result).toHaveLength(1);
    expect(result[0]?.weeks).toEqual([
      { from: '2026-06-01', to: '2026-06-07', doneMs: 0, met: false },
    ]);
  });
});

function makeProgress(subjectId: string, ratio: number): GoalProgress {
  const goalMs = 60 * MIN;
  return { subjectId, goalMs, doneMs: ratio * goalMs, ratio };
}

describe('goalChart', () => {
  it('T24-G1: returns neutral chart for empty progress', () => {
    expect(goalChart([])).toEqual({
      scaleMax: 1,
      bars: [],
      goalLine: 1,
      met: 0,
      total: 0,
      percent: 0,
    });
  });

  it('T24-G2: keeps scale at 1 when no ratio exceeds goal', () => {
    const chart = goalChart([makeProgress('a', 0.5), makeProgress('b', 1)]);

    expect(chart.scaleMax).toBe(1);
    expect(chart.bars).toEqual([
      { subjectId: 'a', ratio: 0.5, height: 0.5 },
      { subjectId: 'b', ratio: 1, height: 1 },
    ]);
    expect(chart.goalLine).toBe(1);
    expect(chart.met).toBe(1);
    expect(chart.total).toBe(2);
    expect(chart.percent).toBe(50);
  });

  it('T24-G3: scales axis to the highest ratio below the cap', () => {
    const chart = goalChart([makeProgress('a', 1.2), makeProgress('b', 0.3)]);

    expect(chart.scaleMax).toBe(1.2);
    expect(chart.bars[0]?.height).toBe(1);
    expect(chart.bars[1]?.height).toBeCloseTo(0.25);
    expect(chart.goalLine).toBeCloseTo(0.833, 3);
  });

  it('T24-G4: caps axis at 1.5 and clips taller bars', () => {
    const chart = goalChart([makeProgress('a', 3), makeProgress('b', 0)]);

    expect(chart.scaleMax).toBe(1.5);
    expect(chart.bars.map((bar) => bar.height)).toEqual([1, 0]);
    expect(chart.met).toBe(1);
    expect(chart.percent).toBe(50);
  });
});
