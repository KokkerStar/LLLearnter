import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { StudySession, Subject } from '../domain/index.ts';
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
});
