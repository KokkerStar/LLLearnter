import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import type { ReviewTopic, StudySession, Subject } from '../domain/index.ts';
import { runRepositoryContract } from './contract.ts';
import { openIndexedDbRepositories } from './indexeddb.ts';

runRepositoryContract('indexeddb', () => openIndexedDbRepositories(crypto.randomUUID()));

describe('indexeddb persistence', () => {
  it('S10: persists subjects and sessions across close and reopen', async () => {
    const dbName = crypto.randomUUID();

    const savedSubject: Subject = {
      id: 'sub-persist',
      name: 'Algorithms',
      color: '#10b981',
      weeklyGoalMinutes: 240,
      createdAt: 10_000,
    };

    const savedSession: StudySession = {
      id: 'ses-persist',
      subjectId: 'sub-persist',
      startedAt: 20_000,
      endedAt: 50_000,
      pausedMs: 1_000,
      source: 'timer',
      note: 'Graph traversal',
    };

    const initial = await openIndexedDbRepositories(dbName);
    try {
      await initial.subjects.save(savedSubject);
      await initial.sessions.save(savedSession);
    } finally {
      initial.close();
    }

    const reopened = await openIndexedDbRepositories(dbName);
    try {
      expect(await reopened.subjects.get('sub-persist')).toEqual(savedSubject);
      expect(await reopened.sessions.get('ses-persist')).toEqual(savedSession);
    } finally {
      reopened.close();
    }
  });

  it('S17: migrates a v1 database to v2 keeping existing subjects and sessions and enabling topics store', async () => {
    const dbName = crypto.randomUUID();

    const existingSubject: Subject = {
      id: 'sub-v1',
      name: 'Matematyka',
      color: '#3b82f6',
      createdAt: 1_000,
    };
    const existingSession: StudySession = {
      id: 'ses-v1',
      subjectId: 'sub-v1',
      startedAt: 2_000,
      endedAt: 5_000,
      pausedMs: 0,
      source: 'manual',
      note: 'Legacy note',
    };

    const legacy = await openDB(dbName, 1, {
      upgrade(db) {
        db.createObjectStore('subjects', { keyPath: 'id' });
        const sessionsStore = db.createObjectStore('sessions', { keyPath: 'id' });
        sessionsStore.createIndex('startedAt', 'startedAt');
      },
    });
    await legacy.put('subjects', existingSubject);
    await legacy.put('sessions', existingSession);
    legacy.close();

    const migrated = await openIndexedDbRepositories(dbName);
    try {
      expect(await migrated.subjects.list({ includeArchived: true })).toEqual([existingSubject]);
      expect(await migrated.sessions.listAll()).toEqual([existingSession]);
      expect(await migrated.topics.listAll()).toEqual([]);

      const newTopic: ReviewTopic = {
        id: 'top-v2',
        subjectId: 'sub-v1',
        text: 'Całki',
        createdAt: 10_000,
      };
      await migrated.topics.save(newTopic);
      expect(await migrated.topics.get('top-v2')).toEqual(newTopic);
      expect(await migrated.topics.listAll()).toEqual([newTopic]);
    } finally {
      migrated.close();
    }
  });
});
