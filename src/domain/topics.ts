import { toDateKey } from './time.ts';
import type { DateKey, StudySession } from './types.ts';

export type OpenTopic = {
  sessionId: string;
  note: string;
  date: DateKey;
};

type OpenTopicSession = StudySession & {
  endedAt: number;
  note: string;
};

function isOpenTopicSession(session: StudySession, subjectId: string): session is OpenTopicSession {
  return (
    session.subjectId === subjectId &&
    session.endedAt !== undefined &&
    session.note !== undefined &&
    session.noteDoneAt === undefined
  );
}

export function openTopics(
  sessions: StudySession[],
  subjectId: string,
  timeZone: string,
): OpenTopic[] {
  return sessions
    .filter((session) => isOpenTopicSession(session, subjectId))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((session) => ({
      sessionId: session.id,
      note: session.note,
      date: toDateKey(session.startedAt, timeZone),
    }));
}
