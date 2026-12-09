import { weekdayIndex } from './calendar.ts';
import { addDays } from './time.ts';
import type { DateKey, Subject } from './types.ts';

const MS_PER_MINUTE = 60_000;

export type GoalProgress = {
  subjectId: string;
  goalMs: number;
  doneMs: number;
  ratio: number;
};

export function weekRange(today: DateKey): { from: DateKey; to: DateKey } {
  const from = addDays(today, -weekdayIndex(today));
  const to = addDays(from, 6);
  return { from, to };
}

export function goalProgress(
  subjects: Subject[],
  bySubjectMs: Record<string, number>,
): GoalProgress[] {
  return subjects
    .filter(
      (subject): subject is Subject & { weeklyGoalMinutes: number } =>
        subject.archivedAt === undefined && subject.weeklyGoalMinutes !== undefined,
    )
    .map((subject) => {
      const goalMs = subject.weeklyGoalMinutes * MS_PER_MINUTE;
      const doneMs = bySubjectMs[subject.id] ?? 0;
      const ratio = doneMs / goalMs;
      return {
        subjectId: subject.id,
        goalMs,
        doneMs,
        ratio,
      };
    });
}
