import { toDateKey } from './time.ts';
import type { DateKey, ReviewTopic, StudySession } from './types.ts';

export const TOPIC_TEXT_MAX = 200;

export type TopicTextError = 'textEmpty' | 'textTooLong';

export function normalizeTopicText(
  text: string,
): { ok: true; text: string } | { ok: false; error: TopicTextError } {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'textEmpty' };
  }
  if (trimmed.length > TOPIC_TEXT_MAX) {
    return { ok: false, error: 'textTooLong' };
  }
  return { ok: true, text: trimmed };
}

export type OpenTopic =
  | { kind: 'session'; sessionId: string; note: string; date: DateKey }
  | { kind: 'subject'; topicId: string; note: string; date: DateKey };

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

type TimedOpenTopic = {
  time: number;
  item: OpenTopic;
};

export function openTopics(
  sessions: StudySession[],
  subjectId: string,
  timeZone: string,
  topics: ReviewTopic[] = [],
): OpenTopic[] {
  const entries: TimedOpenTopic[] = [];

  for (const session of sessions) {
    if (isOpenTopicSession(session, subjectId)) {
      entries.push({
        time: session.startedAt,
        item: {
          kind: 'session',
          sessionId: session.id,
          note: session.note,
          date: toDateKey(session.startedAt, timeZone),
        },
      });
    }
  }

  for (const topic of topics) {
    if (topic.subjectId === subjectId && topic.doneAt === undefined) {
      entries.push({
        time: topic.createdAt,
        item: {
          kind: 'subject',
          topicId: topic.id,
          note: topic.text,
          date: toDateKey(topic.createdAt, timeZone),
        },
      });
    }
  }

  entries.sort((a, b) => b.time - a.time);
  return entries.map((entry) => entry.item);
}
