import {
  DAY_PART_DAYS,
  STATS_WEEKS,
  addDays,
  completedWeeksAverage,
  dailySummaries,
  dayPartTotals,
  effectiveMs,
  startOfDay,
  toDateKey,
  weekRange,
  weekdayTotals,
  weeklyTotals,
  type DateKey,
  type DayPart,
  type WeekTotal,
} from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export type StatsOverview = {
  weeks: WeekTotal[];
  averageWeekMs: number;
  weekdayMs: number[];
  dayParts: Record<DayPart, number>;
  dayPartsFrom: DateKey;
  dayPartsTo: DateKey;
  hasData: boolean;
};

export type StatsService = {
  getOverview(): Promise<StatsOverview>;
  subscribe(listener: () => void): () => void;
};

export function createStatsService(deps: AppDeps, events: ChangeEmitter): StatsService {
  const { repos, now } = deps;

  return {
    async getOverview() {
      const sessions = await repos.sessions.listAll();
      const nowMs = now();
      const timeZone = resolveTimeZone(deps);
      const opts = { timeZone, now: nowMs };
      const today = toDateKey(nowMs, timeZone);
      const currentWeek = weekRange(today);
      const firstMonday = addDays(currentWeek.from, -7 * (STATS_WEEKS - 1));

      const days = dailySummaries(sessions, firstMonday, currentWeek.to, opts);
      const weeks = weeklyTotals(days, firstMonday, STATS_WEEKS);
      const averageWeekMs = completedWeeksAverage(weeks);
      const weekdayMs = weekdayTotals(days.filter((day) => day.date <= today));

      const dayPartsFrom = addDays(today, -(DAY_PART_DAYS - 1));
      const dayPartsTo = today;
      const dayParts = dayPartTotals(sessions, startOfDay(dayPartsFrom, timeZone), nowMs, opts);
      const hasData = sessions.some((session) => effectiveMs(session, nowMs) > 0);

      return {
        weeks,
        averageWeekMs,
        weekdayMs,
        dayParts,
        dayPartsFrom,
        dayPartsTo,
        hasData,
      };
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
