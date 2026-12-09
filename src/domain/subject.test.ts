import { describe, expect, it } from 'vitest';
import {
  SUBJECT_NAME_MAX,
  WEEKLY_GOAL_MAX_MINUTES,
  isNameTaken,
  normalizeSubjectInput,
  validateSubjectInput,
} from './subject.ts';
import type { Subject } from './types.ts';

function subject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: 'sub-1',
    name: 'Matematyka',
    color: '#3b82f6',
    createdAt: 1_000_000,
    ...overrides,
  };
}

describe('subject validation', () => {
  it('V1: rejects whitespace-only name as nameRequired', () => {
    expect(validateSubjectInput({ name: '   ', color: '#3b82f6' }, [])).toEqual({
      name: 'nameRequired',
    });
  });

  it('V2: accepts 50-char trimmed name and rejects 51-char name as nameTooLong', () => {
    const exactMax = `  ${'a'.repeat(SUBJECT_NAME_MAX)}  `;
    const tooLong = 'a'.repeat(SUBJECT_NAME_MAX + 1);

    expect(validateSubjectInput({ name: exactMax, color: '#3b82f6' }, [])).toEqual({});
    expect(validateSubjectInput({ name: tooLong, color: '#3b82f6' }, [])).toEqual({
      name: 'nameTooLong',
    });
  });

  it('V3: rejects duplicate active name case-insensitively but allows archived and selfId', () => {
    const active = subject({ id: 'sub-active', name: 'Matematyka' });
    const archived = subject({ id: 'sub-archived', name: 'Matematyka', archivedAt: 2_000_000 });

    expect(validateSubjectInput({ name: ' matematyka ', color: '#3b82f6' }, [active])).toEqual({
      name: 'nameTaken',
    });
    expect(validateSubjectInput({ name: ' matematyka ', color: '#3b82f6' }, [archived])).toEqual(
      {},
    );
    expect(
      validateSubjectInput({ name: ' matematyka ', color: '#3b82f6' }, [active], 'sub-active'),
    ).toEqual({});
  });

  it('V4: rejects invalid hex colors and accepts uppercase 6-digit hex', () => {
    for (const color of ['red', '#fff', '#12345g']) {
      expect(validateSubjectInput({ name: 'Fizyka', color }, [])).toEqual({
        color: 'colorInvalid',
      });
    }

    expect(validateSubjectInput({ name: 'Fizyka', color: '#3B82F6' }, [])).toEqual({});
  });

  it('V5: rejects invalid weekly goals and accepts undefined, 1, and 10080', () => {
    for (const weeklyGoalMinutes of [0, -1, 1.5, WEEKLY_GOAL_MAX_MINUTES + 1, Number.NaN]) {
      expect(
        validateSubjectInput({ name: 'Fizyka', color: '#3b82f6', weeklyGoalMinutes }, []),
      ).toEqual({
        weeklyGoalMinutes: 'goalInvalid',
      });
    }

    for (const weeklyGoalMinutes of [undefined, 1, WEEKLY_GOAL_MAX_MINUTES]) {
      expect(
        validateSubjectInput({ name: 'Fizyka', color: '#3b82f6', weeklyGoalMinutes }, []),
      ).toEqual({});
    }
  });

  it('V6: normalizes name and lowercase color while omitting undefined weeklyGoalMinutes key', () => {
    const normalized = normalizeSubjectInput({ name: ' A ', color: '#ABCDEF' });

    expect(normalized).toEqual({ name: 'A', color: '#abcdef' });
    expect('weeklyGoalMinutes' in normalized).toBe(false);

    const normalizedWithUndefined = normalizeSubjectInput({
      name: ' A ',
      color: '#ABCDEF',
      weeklyGoalMinutes: undefined,
    });
    expect('weeklyGoalMinutes' in normalizedWithUndefined).toBe(false);

    expect(
      normalizeSubjectInput({ name: ' A ', color: '#ABCDEF', weeklyGoalMinutes: 120 }),
    ).toEqual({
      name: 'A',
      color: '#abcdef',
      weeklyGoalMinutes: 120,
    });
  });

  it('V7: isNameTaken checks active subjects case-insensitively and ignores archived and selfId', () => {
    const active = subject({ id: 'sub-active', name: 'Matematyka' });
    const archived = subject({ id: 'sub-archived', name: 'Matematyka', archivedAt: 2_000_000 });

    expect(isNameTaken(' matematyka ', [active])).toBe(true);
    expect(isNameTaken(' matematyka ', [archived])).toBe(false);
    expect(isNameTaken(' matematyka ', [active], 'sub-active')).toBe(false);
  });
});
