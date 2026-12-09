import { describe, expect, it } from 'vitest';
import { goalProgress, weekRange } from './goals.ts';
import type { Subject } from './types.ts';

const MIN = 60 * 1000;

function makeSubject(overrides: Partial<Subject> & Pick<Subject, 'id' | 'name'>): Subject {
  return {
    color: '#3b82f6',
    createdAt: Date.UTC(2026, 0, 1),
    ...overrides,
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
