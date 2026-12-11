import { isNameTaken } from './subject.ts';
import type { ReviewTopic, StudySession, Subject } from './types.ts';

export type DataSet = {
  subjects: Subject[];
  sessions: StudySession[];
  topics: ReviewTopic[];
};

export type MergeSummary = {
  added: { subjects: number; sessions: number; topics: number };
  joinedSubjects: number;
  skipped: { existing: number; overlapping: number; active: number };
};

type Interval = { startedAt: number; endedAt: number };

export function mergeData(
  local: DataSet,
  incoming: DataSet,
): { data: DataSet; summary: MergeSummary } {
  const subjects: Subject[] = [...local.subjects];
  const sessions: StudySession[] = [...local.sessions];
  const topics: ReviewTopic[] = [...local.topics];

  const summary: MergeSummary = {
    added: { subjects: 0, sessions: 0, topics: 0 },
    joinedSubjects: 0,
    skipped: { existing: 0, overlapping: 0, active: 0 },
  };

  const knownSubjectIds = new Set(local.subjects.map((item) => item.id));
  const subjectIdMap = new Map<string, string>();

  for (const item of incoming.subjects) {
    if (knownSubjectIds.has(item.id)) {
      subjectIdMap.set(item.id, item.id);
      summary.skipped.existing += 1;
      continue;
    }

    if (item.archivedAt === undefined && isNameTaken(item.name, subjects)) {
      const normalized = item.name.trim().toLowerCase();
      const target = subjects.find(
        (candidate) =>
          candidate.archivedAt === undefined && candidate.name.trim().toLowerCase() === normalized,
      );
      if (target) {
        subjectIdMap.set(item.id, target.id);
        summary.joinedSubjects += 1;
        continue;
      }
    }

    subjects.push({ ...item });
    knownSubjectIds.add(item.id);
    subjectIdMap.set(item.id, item.id);
    summary.added.subjects += 1;
  }

  const knownSessionIds = new Set(local.sessions.map((item) => item.id));
  const intervalsBySubject = new Map<string, Interval[]>();

  function recordInterval(subjectId: string, interval: Interval): void {
    const existing = intervalsBySubject.get(subjectId);
    if (existing) {
      existing.push(interval);
    } else {
      intervalsBySubject.set(subjectId, [interval]);
    }
  }

  for (const item of local.sessions) {
    if (item.endedAt !== undefined) {
      recordInterval(item.subjectId, { startedAt: item.startedAt, endedAt: item.endedAt });
    }
  }

  const sortedIncomingSessions = [...incoming.sessions].sort((a, b) => a.startedAt - b.startedAt);
  for (const item of sortedIncomingSessions) {
    if (knownSessionIds.has(item.id)) {
      summary.skipped.existing += 1;
      continue;
    }

    const { endedAt } = item;
    if (endedAt === undefined) {
      summary.skipped.active += 1;
      continue;
    }

    const subjectId = subjectIdMap.get(item.subjectId) ?? item.subjectId;
    const subjectIntervals = intervalsBySubject.get(subjectId);
    const hasOverlap =
      subjectIntervals?.some(
        (other) => item.startedAt < other.endedAt && other.startedAt < endedAt,
      ) ?? false;

    if (hasOverlap) {
      summary.skipped.overlapping += 1;
      continue;
    }

    sessions.push({ ...item, subjectId });
    knownSessionIds.add(item.id);
    recordInterval(subjectId, { startedAt: item.startedAt, endedAt });
    summary.added.sessions += 1;
  }

  const knownTopicIds = new Set(local.topics.map((item) => item.id));
  for (const item of incoming.topics) {
    if (knownTopicIds.has(item.id)) {
      summary.skipped.existing += 1;
      continue;
    }

    const subjectId = subjectIdMap.get(item.subjectId) ?? item.subjectId;
    topics.push({ ...item, subjectId });
    knownTopicIds.add(item.id);
    summary.added.topics += 1;
  }

  return {
    data: { subjects, sessions, topics },
    summary,
  };
}
