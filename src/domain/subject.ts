import type { Subject } from './types.ts';

export const SUBJECT_NAME_MAX = 50;
export const WEEKLY_GOAL_MAX_MINUTES = 7 * 24 * 60; // 10080

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/;

export type SubjectInput = {
  name: string;
  color: string;
  weeklyGoalMinutes?: number;
};

export type SubjectError =
  'nameRequired' | 'nameTooLong' | 'nameTaken' | 'colorInvalid' | 'goalInvalid';

export type SubjectErrors = Partial<Record<'name' | 'color' | 'weeklyGoalMinutes', SubjectError>>;

export function normalizeSubjectInput(input: SubjectInput): SubjectInput {
  const normalized: SubjectInput = {
    name: input.name.trim(),
    color: input.color.toLowerCase(),
  };

  if (input.weeklyGoalMinutes !== undefined) {
    normalized.weeklyGoalMinutes = input.weeklyGoalMinutes;
  }

  return normalized;
}

export function isNameTaken(name: string, existing: Subject[], selfId?: string): boolean {
  const targetName = name.trim().toLowerCase();
  return existing.some(
    (item) =>
      item.archivedAt === undefined &&
      item.id !== selfId &&
      item.name.trim().toLowerCase() === targetName,
  );
}

export function validateSubjectInput(
  input: SubjectInput,
  existing: Subject[],
  selfId?: string,
): SubjectErrors {
  const normalized = normalizeSubjectInput(input);
  const errors: SubjectErrors = {};

  if (normalized.name.length === 0) {
    errors.name = 'nameRequired';
  } else if (normalized.name.length > SUBJECT_NAME_MAX) {
    errors.name = 'nameTooLong';
  } else if (isNameTaken(normalized.name, existing, selfId)) {
    errors.name = 'nameTaken';
  }

  if (!HEX_COLOR_RE.test(normalized.color)) {
    errors.color = 'colorInvalid';
  }

  if (
    normalized.weeklyGoalMinutes !== undefined &&
    (!Number.isInteger(normalized.weeklyGoalMinutes) ||
      normalized.weeklyGoalMinutes < 1 ||
      normalized.weeklyGoalMinutes > WEEKLY_GOAL_MAX_MINUTES)
  ) {
    errors.weeklyGoalMinutes = 'goalInvalid';
  }

  return errors;
}
