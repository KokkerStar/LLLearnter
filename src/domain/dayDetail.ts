import { subjectBreakdown, type SubjectShare } from './breakdown.ts';
import { splitByDay } from './session.ts';
import { toDateKey, toLocalTime } from './time.ts';
import type { AggregateOptions, DateKey, StudySession } from './types.ts';

export type LocalMoment = { date: DateKey; time: string };

export type DaySession = {
  sessionId: string;
  subjectId: string;
  status: 'finished' | 'running' | 'paused';
  start: LocalMoment;
  end?: LocalMoment;
  dayMs: number;
  note?: string;
};

export type DayDetail = {
  date: DateKey;
  totalMs: number;
  bySubject: SubjectShare[];
  sessions: DaySession[];
};

export function dayDetail(
  sessions: StudySession[],
  date: DateKey,
  opts: AggregateOptions,
): DayDetail {
  const matched: Array<{ session: StudySession; dayMs: number }> = [];
  const bySubjectMs: Record<string, number> = {};
  let totalMs = 0;

  for (const session of sessions) {
    const part = splitByDay(session, opts).find((entry) => entry.date === date && entry.ms > 0);
    if (!part) {
      continue;
    }
    matched.push({ session, dayMs: part.ms });
    totalMs += part.ms;
    bySubjectMs[session.subjectId] = (bySubjectMs[session.subjectId] ?? 0) + part.ms;
  }

  matched.sort(
    (a, b) =>
      a.session.startedAt - b.session.startedAt ||
      (a.session.id < b.session.id ? -1 : a.session.id > b.session.id ? 1 : 0),
  );

  const daySessions: DaySession[] = matched.map(({ session, dayMs }) => {
    const status: DaySession['status'] =
      session.endedAt !== undefined
        ? 'finished'
        : session.pausedAt !== undefined
          ? 'paused'
          : 'running';

    const item: DaySession = {
      sessionId: session.id,
      subjectId: session.subjectId,
      status,
      start: {
        date: toDateKey(session.startedAt, opts.timeZone),
        time: toLocalTime(session.startedAt, opts.timeZone),
      },
      dayMs,
    };

    if (session.endedAt !== undefined) {
      item.end = {
        date: toDateKey(session.endedAt, opts.timeZone),
        time: toLocalTime(session.endedAt, opts.timeZone),
      };
    }

    if (session.note !== undefined) {
      item.note = session.note;
    }

    return item;
  });

  return {
    date,
    totalMs,
    bySubject: subjectBreakdown(bySubjectMs),
    sessions: daySessions,
  };
}
