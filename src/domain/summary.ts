import { splitByDay } from './session.ts';
import { addDays, dateRange, toDateKey } from './time.ts';
import type {
  AggregateOptions,
  DailySummary,
  DateKey,
  Period,
  PeriodSummary,
  StudySession,
} from './types.ts';

export function dailySummaries(
  sessions: StudySession[],
  from: DateKey,
  to: DateKey,
  opts: AggregateOptions,
): DailySummary[] {
  const days = dateRange(from, to);
  if (days.length === 0) {
    return [];
  }

  const byDate = new Map<DateKey, DailySummary>();
  for (const date of days) {
    byDate.set(date, { date, totalMs: 0, bySubjectMs: {} });
  }

  for (const session of sessions) {
    const parts = splitByDay(session, opts);
    for (const part of parts) {
      if (part.ms <= 0) {
        continue;
      }
      const summary = byDate.get(part.date);
      if (!summary) {
        continue;
      }
      summary.totalMs += part.ms;
      summary.bySubjectMs[session.subjectId] =
        (summary.bySubjectMs[session.subjectId] ?? 0) + part.ms;
    }
  }

  return Array.from(byDate.values());
}

function resolvePeriodFrom(
  sessions: StudySession[],
  period: Period,
  today: DateKey,
  timeZone: string,
): DateKey {
  switch (period) {
    case 'today':
      return today;
    case '7d':
      return addDays(today, -6);
    case '30d':
      return addDays(today, -29);
    case 'all': {
      let earliest: DateKey | undefined;
      for (const session of sessions) {
        const key = toDateKey(session.startedAt, timeZone);
        if (earliest === undefined || key < earliest) {
          earliest = key;
        }
      }
      return earliest ?? today;
    }
  }
}

export function periodSummary(
  sessions: StudySession[],
  period: Period,
  opts: AggregateOptions,
): PeriodSummary {
  const today = toDateKey(opts.now, opts.timeZone);
  const from = resolvePeriodFrom(sessions, period, today, opts.timeZone);
  const summaries = dailySummaries(sessions, from, today, opts);

  let totalMs = 0;
  const bySubjectMs: Record<string, number> = {};

  for (const day of summaries) {
    totalMs += day.totalMs;
    for (const [subjectId, ms] of Object.entries(day.bySubjectMs)) {
      bySubjectMs[subjectId] = (bySubjectMs[subjectId] ?? 0) + ms;
    }
  }

  return {
    from,
    to: today,
    totalMs,
    bySubjectMs,
  };
}
