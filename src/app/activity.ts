import {
  currentStreak,
  dailySummaries,
  dayDetail,
  heatmap,
  heatmapRange,
  longestStreak,
  toDateKey,
  toWeekColumns,
  type DateKey,
  type DayDetail,
  type HeatmapColumn,
} from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export const HEATMAP_WEEKS = 53;

export type ActivityOverview = {
  today: DateKey;
  from: DateKey;
  running: boolean;
  columns: HeatmapColumn[];
  totalMs: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
};

export type ActivityService = {
  getOverview(weeks: number): Promise<ActivityOverview>;
  getDay(date: DateKey): Promise<DayDetail>;
  subscribe(listener: () => void): () => void;
};

export function createActivityService(deps: AppDeps, events: ChangeEmitter): ActivityService {
  const { repos, now } = deps;

  return {
    async getOverview(weeks) {
      const timeZone = resolveTimeZone(deps);
      const currentNow = now();
      const today = toDateKey(currentNow, timeZone);
      const { from } = heatmapRange(today, weeks);

      const sessions = await repos.sessions.listAll();
      let start = from;
      for (const session of sessions) {
        const day = toDateKey(session.startedAt, timeZone);
        if (day < start) {
          start = day;
        }
      }

      const summaries = dailySummaries(sessions, start, today, { timeZone, now: currentNow });
      const rangeSummaries = summaries.filter((summary) => summary.date >= from);
      const columns = toWeekColumns(heatmap(rangeSummaries));

      let totalMs = 0;
      let activeDays = 0;
      for (const summary of rangeSummaries) {
        if (summary.totalMs > 0) {
          totalMs += summary.totalMs;
          activeDays += 1;
        }
      }

      const running = sessions.some((s) => s.endedAt === undefined && s.pausedAt === undefined);

      return {
        today,
        from,
        running,
        columns,
        totalMs,
        activeDays,
        currentStreak: currentStreak(summaries, today),
        longestStreak: longestStreak(summaries),
      };
    },

    async getDay(date) {
      const sessions = await repos.sessions.listAll();
      return dayDetail(sessions, date, {
        timeZone: resolveTimeZone(deps),
        now: now(),
      });
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
