import { dailySummaries, toDateKey, weekRange, type DateKey } from '../domain/index.ts';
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

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
