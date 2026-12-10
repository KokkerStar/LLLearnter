import type { ReviewTopic, StudySession, Subject } from '../domain/index.ts';
import type {
  Repositories,
  SessionRepository,
  SubjectRepository,
  TopicRepository,
} from './types.ts';

export function createMemoryRepositories(): Repositories {
  const subjectStore = new Map<string, Subject>();
  const sessionStore = new Map<string, StudySession>();
  const topicStore = new Map<string, ReviewTopic>();

  const subjects: SubjectRepository = {
    async list(opts) {
      const includeArchived = opts?.includeArchived ?? false;
      const items = [...subjectStore.values()].filter(
        (item) => includeArchived || item.archivedAt === undefined,
      );
      items.sort((a, b) => a.createdAt - b.createdAt);
      return items.map((item) => structuredClone(item));
    },

    async get(id) {
      const item = subjectStore.get(id);
      return item ? structuredClone(item) : undefined;
    },

    async save(subject) {
      subjectStore.set(subject.id, structuredClone(subject));
    },
  };

  const sessions: SessionRepository = {
    async listAll() {
      const items = [...sessionStore.values()];
      items.sort((a, b) => a.startedAt - b.startedAt);
      return items.map((item) => structuredClone(item));
    },

    async listOverlapping(from, to) {
      const items = [...sessionStore.values()].filter(
        (item) => item.startedAt < to && (item.endedAt ?? Infinity) > from,
      );
      items.sort((a, b) => a.startedAt - b.startedAt);
      return items.map((item) => structuredClone(item));
    },

    async get(id) {
      const item = sessionStore.get(id);
      return item ? structuredClone(item) : undefined;
    },

    async getActive() {
      for (const item of sessionStore.values()) {
        if (item.endedAt === undefined) {
          return structuredClone(item);
        }
      }
      return undefined;
    },

    async save(session) {
      sessionStore.set(session.id, structuredClone(session));
    },

    async delete(id) {
      sessionStore.delete(id);
    },
  };

  const topics: TopicRepository = {
    async listAll() {
      const items = [...topicStore.values()];
      items.sort((a, b) => a.createdAt - b.createdAt);
      return items.map((item) => structuredClone(item));
    },

    async get(id) {
      const item = topicStore.get(id);
      return item ? structuredClone(item) : undefined;
    },

    async save(topic) {
      topicStore.set(topic.id, structuredClone(topic));
    },

    async delete(id) {
      topicStore.delete(id);
    },
  };

  return {
    subjects,
    sessions,
    topics,
    async replaceAll(data) {
      const nextSubjects: Subject[] = [];
      for (const item of data.subjects) {
        if (typeof item.id !== 'string' || item.id.length === 0) {
          throw new Error('Subject id must be a non-empty string');
        }
        nextSubjects.push(structuredClone(item));
      }

      const nextSessions: StudySession[] = [];
      for (const item of data.sessions) {
        if (typeof item.id !== 'string' || item.id.length === 0) {
          throw new Error('Session id must be a non-empty string');
        }
        nextSessions.push(structuredClone(item));
      }

      const nextTopics: ReviewTopic[] = [];
      for (const item of data.topics ?? []) {
        if (typeof item.id !== 'string' || item.id.length === 0) {
          throw new Error('Topic id must be a non-empty string');
        }
        nextTopics.push(structuredClone(item));
      }

      subjectStore.clear();
      sessionStore.clear();
      topicStore.clear();
      for (const item of nextSubjects) {
        subjectStore.set(item.id, item);
      }
      for (const item of nextSessions) {
        sessionStore.set(item.id, item);
      }
      for (const item of nextTopics) {
        topicStore.set(item.id, item);
      }
    },
    close() {
      // No external resources to release for in-memory repositories.
    },
  };
}
