import { openTopics, type OpenTopic, type StudySession } from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export type TopicService = {
  listOpen(subjectId: string): Promise<OpenTopic[]>;
  setDone(sessionId: string, done: boolean): Promise<void>;
  subscribe(listener: () => void): () => void;
};

export function createTopicService(deps: AppDeps, events: ChangeEmitter): TopicService {
  const { repos, now } = deps;

  return {
    async listOpen(subjectId) {
      const sessions = await repos.sessions.listAll();
      return openTopics(sessions, subjectId, resolveTimeZone(deps));
    },

    async setDone(sessionId, done) {
      const current = await repos.sessions.get(sessionId);
      if (!current || current.endedAt === undefined || current.note === undefined) {
        throw new Error(`Finished session with note not found: ${sessionId}`);
      }

      if (done) {
        if (current.noteDoneAt !== undefined) {
          return;
        }
        await repos.sessions.save({ ...current, noteDoneAt: now() });
        events.emit();
        return;
      }

      const withoutDone: StudySession = { ...current };
      delete withoutDone.noteDoneAt;
      await repos.sessions.save(withoutDone);
      events.emit();
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
