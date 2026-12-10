import {
  addDays,
  dailySummaries,
  startOfDay,
  toDateKey,
  weekRange,
  type DateKey,
  type PastWeek,
} from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export type WeekTotals = {
  from: DateKey;
  to: DateKey;
  bySubjectMs: Record<string, number>;
};

export type GoalsService = {
  getWeek(): Promise<WeekTotals>;
  getPastWeeks(count: number): Promise<PastWeek[]>;
  subscribe(listener: () => void): () => void;
};

export function createGoalsService(deps: AppDeps, events: ChangeEmitter): GoalsService {
  const { repos, now } = deps;

  return {
    async getWeek() {
      const sessions = await repos.sessions.listAll();
      const nowMs = now();
      const timeZone = resolveTimeZone(deps);
      const today = toDateKey(nowMs, timeZone);
      const { from, to } = weekRange(today);
      const days = dailySummaries(sessions, from, to, { timeZone, now: nowMs });

      const bySubjectMs: Record<string, number> = {};
      for (const day of days) {
        for (const [subjectId, ms] of Object.entries(day.bySubjectMs)) {
          if (ms > 0) {
            bySubjectMs[subjectId] = (bySubjectMs[subjectId] ?? 0) + ms;
          }
        }
      }

      return { from, to, bySubjectMs };
    },

    async getPastWeeks(count) {
      if (count <= 0) {
        return [];
      }

      const sessions = await repos.sessions.listAll();
      const nowMs = now();
      const timeZone = resolveTimeZone(deps);
      const today = toDateKey(nowMs, timeZone);
      const currentMonday = weekRange(today).from;
      const firstFrom = addDays(currentMonday, -7 * count);
      const lastTo = addDays(currentMonday, -1);
      const days = dailySummaries(sessions, firstFrom, lastTo, { timeZone, now: nowMs });

      const weeks: PastWeek[] = [];
      for (let w = 0; w < count; w += 1) {
        const from = addDays(currentMonday, -7 * (count - w));
        const to = addDays(from, 6);
        weeks.push({
          from,
          to,
          endsAt: startOfDay(addDays(to, 1), timeZone),
          bySubjectMs: {},
        });
      }

      for (let i = 0; i < days.length; i += 1) {
        const day = days[i];
        const week = weeks[Math.floor(i / 7)];
        if (!day || !week) {
          continue;
        }
        for (const [subjectId, ms] of Object.entries(day.bySubjectMs)) {
          if (ms > 0) {
            week.bySubjectMs[subjectId] = (week.bySubjectMs[subjectId] ?? 0) + ms;
          }
        }
      }

      return weeks;
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
