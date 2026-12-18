import { weekdayIndex } from './calendar.ts';
import { addDays } from './time.ts';
import type { DateKey, Subject } from './types.ts';

const MS_PER_MINUTE = 60_000;

export const GOAL_HISTORY_WEEKS = 8;

export type GoalProgress = {
  subjectId: string;
  goalMs: number;
  doneMs: number;
  ratio: number;
};

export type PastWeek = {
  from: DateKey;
  to: DateKey;
  endsAt: number;
  bySubjectMs: Record<string, number>;
};

export type GoalWeek = {
  from: DateKey;
  to: DateKey;
  doneMs: number;
  met: boolean;
};

export type GoalHistory = {
  subjectId: string;
  goalMs: number;
  weeks: GoalWeek[];
  metCount: number;
};

type SubjectWithGoal = Subject & { weeklyGoalMinutes: number };

function isActiveWithGoal(subject: Subject): subject is SubjectWithGoal {
  return subject.archivedAt === undefined && subject.weeklyGoalMinutes !== undefined;
}

export function weekRange(today: DateKey): { from: DateKey; to: DateKey } {
  const from = addDays(today, -weekdayIndex(today));
  const to = addDays(from, 6);
  return { from, to };
}

export function goalProgress(
  subjects: Subject[],
  bySubjectMs: Record<string, number>,
): GoalProgress[] {
  return subjects.filter(isActiveWithGoal).map((subject) => {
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

export function goalHistory(subjects: Subject[], weeks: PastWeek[]): GoalHistory[] {
  return subjects.filter(isActiveWithGoal).map((subject) => {
    const goalMs = subject.weeklyGoalMinutes * MS_PER_MINUTE;
    const historyWeeks: GoalWeek[] = [];
    let metCount = 0;

    for (const week of weeks) {
      if (subject.createdAt < week.endsAt) {
        const doneMs = week.bySubjectMs[subject.id] ?? 0;
        const met = doneMs >= goalMs;
        if (met) {
          metCount += 1;
        }
        historyWeeks.push({
          from: week.from,
          to: week.to,
          doneMs,
          met,
        });
      }
    }

    return {
      subjectId: subject.id,
      goalMs,
      weeks: historyWeeks,
      metCount,
    };
  });
}

const GOAL_CHART_MAX_SCALE = 1.5;

export type GoalChart = {
  scaleMax: number;
  bars: Array<{ subjectId: string; ratio: number; height: number }>;
  goalLine: number;
  met: number;
  total: number;
  percent: number;
};

export function goalChart(progress: GoalProgress[]): GoalChart {
  const scaleMax = Math.min(GOAL_CHART_MAX_SCALE, Math.max(1, ...progress.map((p) => p.ratio)));
  const bars = progress.map((item) => ({
    subjectId: item.subjectId,
    ratio: item.ratio,
    height: Math.min(item.ratio, scaleMax) / scaleMax,
  }));
  const met = progress.filter((item) => item.ratio >= 1).length;
  const total = bars.length;

  return {
    scaleMax,
    bars,
    goalLine: 1 / scaleMax,
    met,
    total,
    percent: total === 0 ? 0 : Math.round((met / total) * 100),
  };
}
