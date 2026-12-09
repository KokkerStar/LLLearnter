import { periodSummary, type Period, type PeriodSummary } from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export const SUMMARY_PERIODS = ['today', '7d', '30d', 'all'] as const satisfies readonly Period[];

export type SummaryOverview = Record<Period, PeriodSummary>;

export type SummaryService = {
  getOverview(): Promise<SummaryOverview>;
  subscribe(listener: () => void): () => void;
};

export function createSummaryService(deps: AppDeps, events: ChangeEmitter): SummaryService {
  const { repos, now } = deps;

  return {
    async getOverview() {
      const sessions = await repos.sessions.listAll();
      const opts = { timeZone: resolveTimeZone(deps), now: now() };
      const overview = {} as SummaryOverview;

      for (const period of SUMMARY_PERIODS) {
        overview[period] = periodSummary(sessions, period, opts);
      }

      return overview;
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
