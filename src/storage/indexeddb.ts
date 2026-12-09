import { openDB, type DBSchema } from 'idb';
import type { StudySession, Subject } from '../domain/index.ts';
import type { Repositories, SessionRepository, SubjectRepository } from './types.ts';

export const DB_VERSION = 1;
const DEFAULT_DB_NAME = 'study-tracker';

interface StudyTrackerDbSchema extends DBSchema {
  subjects: {
    key: string;
    value: Subject;
  };
  sessions: {
    key: string;
    value: StudySession;
    indexes: {
      startedAt: number;
    };
  };
}

export async function openIndexedDbRepositories(
  dbName: string = DEFAULT_DB_NAME,
): Promise<Repositories> {
  const db = await openDB<StudyTrackerDbSchema>(dbName, DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('subjects', { keyPath: 'id' });
        const sessionsStore = database.createObjectStore('sessions', { keyPath: 'id' });
        sessionsStore.createIndex('startedAt', 'startedAt');
      }
    },
  });

  const subjects: SubjectRepository = {
    async list(opts) {
      const includeArchived = opts?.includeArchived ?? false;
      const items = await db.getAll('subjects');
      return items
        .filter((item) => includeArchived || item.archivedAt === undefined)
        .sort((a, b) => a.createdAt - b.createdAt);
    },

    async get(id) {
      return db.get('subjects', id);
    },

    async save(subject) {
      await db.put('subjects', subject);
    },
  };

  const sessions: SessionRepository = {
    async listAll() {
      return db.getAllFromIndex('sessions', 'startedAt');
    },

    async listOverlapping(from, to) {
      const candidates = await db.getAllFromIndex(
        'sessions',
        'startedAt',
        IDBKeyRange.upperBound(to, true),
      );
      return candidates.filter((item) => (item.endedAt ?? Infinity) > from);
    },

    async get(id) {
      return db.get('sessions', id);
    },

    async getActive() {
      const items = await db.getAll('sessions');
      return items.find((item) => item.endedAt === undefined);
    },

    async save(session) {
      await db.put('sessions', session);
    },

    async delete(id) {
      await db.delete('sessions', id);
    },
  };

  return {
    subjects,
    sessions,
    async replaceAll(data) {
      const tx = db.transaction(['subjects', 'sessions'], 'readwrite');
      const pending: Promise<unknown>[] = [];
      try {
        const subjectStore = tx.objectStore('subjects');
        const sessionStore = tx.objectStore('sessions');
        pending.push(subjectStore.clear(), sessionStore.clear());
        for (const item of data.subjects) {
          pending.push(subjectStore.put(item));
        }
        for (const item of data.sessions) {
          pending.push(sessionStore.put(item));
        }
        await Promise.all([...pending, tx.done]);
      } catch (error) {
        for (const op of pending) {
          void op.catch(() => undefined);
        }
        try {
          tx.abort();
        } catch {
          // Transaction already finished.
        }
        await tx.done.catch(() => undefined);
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}
