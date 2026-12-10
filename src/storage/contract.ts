import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReviewTopic, StudySession, Subject } from '../domain/index.ts';
import type { Repositories } from './types.ts';

const HOUR_MS = 60 * 60 * 1000;

function subject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: 'sub-1',
    name: 'Mathematics',
    color: '#3b82f6',
    createdAt: 1_000,
    ...overrides,
  };
}

function session(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 'ses-1',
    subjectId: 'sub-1',
    startedAt: 10_000,
    pausedMs: 0,
    source: 'timer',
    ...overrides,
  };
}

function topic(overrides: Partial<ReviewTopic> = {}): ReviewTopic {
  return {
    id: 'top-1',
    subjectId: 'sub-1',
    text: 'Integrals',
    createdAt: 10_000,
    ...overrides,
  };
}

export function runRepositoryContract(name: string, create: () => Promise<Repositories>): void {
  describe(name, () => {
    let repos: Repositories;

    beforeEach(async () => {
      repos = await create();
    });

    afterEach(() => {
      repos.close();
    });

    it('S1: returns empty results on an empty database', async () => {
      expect(await repos.subjects.list()).toEqual([]);
      expect(await repos.subjects.list({ includeArchived: true })).toEqual([]);
      expect(await repos.subjects.get('x')).toBeUndefined();

      expect(await repos.sessions.listAll()).toEqual([]);
      expect(await repos.sessions.listOverlapping(0, 100_000)).toEqual([]);
      expect(await repos.sessions.getActive()).toBeUndefined();
      expect(await repos.sessions.get('x')).toBeUndefined();
    });

    it('S2: saves and retrieves subjects and sessions with and without optional fields', async () => {
      const minimalSubject = subject({ id: 'sub-min' });
      const fullSubject = subject({
        id: 'sub-full',
        name: 'Physics',
        color: '#ef4444',
        weeklyGoalMinutes: 300,
        archivedAt: 2_000,
        createdAt: 1_500,
      });

      const minimalSession = session({ id: 'ses-min', subjectId: 'sub-min' });
      const fullSession = session({
        id: 'ses-full',
        subjectId: 'sub-full',
        startedAt: 20_000,
        endedAt: 50_000,
        pausedMs: 5_000,
        pausedAt: 35_000,
        source: 'manual',
        note: 'Chapter 3 exercises',
      });

      await repos.subjects.save(minimalSubject);
      await repos.subjects.save(fullSubject);
      await repos.sessions.save(minimalSession);
      await repos.sessions.save(fullSession);

      expect(await repos.subjects.get('sub-min')).toEqual(minimalSubject);
      expect(await repos.subjects.get('sub-full')).toEqual(fullSubject);
      expect(await repos.sessions.get('ses-min')).toEqual(minimalSession);
      expect(await repos.sessions.get('ses-full')).toEqual(fullSession);
    });

    it('S3: upserts when saving twice with the same id', async () => {
      await repos.subjects.save(subject({ id: 'sub-1', name: 'Old Name', color: '#111111' }));
      const updatedSubject = subject({
        id: 'sub-1',
        name: 'New Name',
        color: '#222222',
        weeklyGoalMinutes: 180,
      });
      await repos.subjects.save(updatedSubject);

      expect(await repos.subjects.get('sub-1')).toEqual(updatedSubject);
      expect(await repos.subjects.list({ includeArchived: true })).toEqual([updatedSubject]);

      await repos.sessions.save(session({ id: 'ses-1', pausedMs: 0 }));
      const updatedSession = session({
        id: 'ses-1',
        pausedMs: 1_200,
        endedAt: 25_000,
        note: 'Updated',
      });
      await repos.sessions.save(updatedSession);

      expect(await repos.sessions.get('ses-1')).toEqual(updatedSession);
      expect(await repos.sessions.listAll()).toEqual([updatedSession]);
    });

    it('S4: excludes archived subjects by default and includes them when requested', async () => {
      const active = subject({ id: 'sub-active', name: 'Active', createdAt: 1_000 });
      const archived = subject({
        id: 'sub-archived',
        name: 'Archived',
        createdAt: 2_000,
        archivedAt: 3_000,
      });

      await repos.subjects.save(active);
      await repos.subjects.save(archived);

      expect(await repos.subjects.list()).toEqual([active]);
      expect(await repos.subjects.list({ includeArchived: false })).toEqual([active]);
      expect(await repos.subjects.list({ includeArchived: true })).toEqual([active, archived]);
    });

    it('S5: sorts subjects by createdAt and sessions by startedAt ascending', async () => {
      const subC = subject({ id: 'sub-c', createdAt: 3_000 });
      const subA = subject({ id: 'sub-a', createdAt: 1_000 });
      const subB = subject({ id: 'sub-b', createdAt: 2_000 });

      await repos.subjects.save(subC);
      await repos.subjects.save(subA);
      await repos.subjects.save(subB);

      expect((await repos.subjects.list()).map((item) => item.id)).toEqual([
        'sub-a',
        'sub-b',
        'sub-c',
      ]);

      const sesC = session({ id: 'ses-c', startedAt: 30_000, endedAt: 35_000 });
      const sesA = session({ id: 'ses-a', startedAt: 10_000, endedAt: 15_000 });
      const sesB = session({ id: 'ses-b', startedAt: 20_000, endedAt: 25_000 });

      await repos.sessions.save(sesC);
      await repos.sessions.save(sesA);
      await repos.sessions.save(sesB);

      expect((await repos.sessions.listAll()).map((item) => item.id)).toEqual([
        'ses-a',
        'ses-b',
        'ses-c',
      ]);
      expect((await repos.sessions.listOverlapping(0, 100_000)).map((item) => item.id)).toEqual([
        'ses-a',
        'ses-b',
        'ses-c',
      ]);
    });

    it('S6: returns sessions overlapping [from, to) sorted by startedAt', async () => {
      const T = Date.UTC(2026, 5, 14, 12, 0);
      const from = T;
      const to = T + 10 * HOUR_MS;

      const items: StudySession[] = [
        session({ id: 'a', startedAt: T - HOUR_MS, endedAt: T + HOUR_MS }),
        session({ id: 'b', startedAt: T - 2 * HOUR_MS, endedAt: T }),
        session({ id: 'c', startedAt: T + 10 * HOUR_MS, endedAt: T + 11 * HOUR_MS }),
        session({ id: 'd', startedAt: T + 5 * HOUR_MS }),
        session({ id: 'e', startedAt: T - 5 * HOUR_MS }),
      ];

      for (const item of items) {
        await repos.sessions.save(item);
      }

      const overlapping = await repos.sessions.listOverlapping(from, to);
      expect(overlapping.map((item) => item.id)).toEqual(['e', 'a', 'd']);
    });

    it('S7: returns active session without endedAt and undefined once finished', async () => {
      const finished = session({ id: 'ses-done', startedAt: 1_000, endedAt: 2_000 });
      const active = session({ id: 'ses-active', startedAt: 3_000 });

      await repos.sessions.save(finished);
      await repos.sessions.save(active);

      expect(await repos.sessions.getActive()).toEqual(active);

      await repos.sessions.save({ ...active, endedAt: 4_000 });

      expect(await repos.sessions.getActive()).toBeUndefined();
    });

    it('S8: deletes existing session and ignores missing id', async () => {
      const item = session({ id: 'ses-del', startedAt: 5_000, endedAt: 6_000 });
      await repos.sessions.save(item);

      await repos.sessions.delete('ses-del');

      expect(await repos.sessions.get('ses-del')).toBeUndefined();
      expect(await repos.sessions.listAll()).toEqual([]);

      await expect(repos.sessions.delete('does-not-exist')).resolves.toBeUndefined();
    });

    it('S9: isolates stored records from external mutations after save and get', async () => {
      const subInput = subject({ id: 'sub-iso', name: 'Original Subject' });
      const sesInput = session({ id: 'ses-iso', note: 'Original Note' });

      await repos.subjects.save(subInput);
      await repos.sessions.save(sesInput);

      subInput.name = 'Mutated Input';
      sesInput.note = 'Mutated Note';

      const fetchedSub = await repos.subjects.get('sub-iso');
      const fetchedSes = await repos.sessions.get('ses-iso');

      expect(fetchedSub?.name).toBe('Original Subject');
      expect(fetchedSes?.note).toBe('Original Note');

      if (fetchedSub) {
        fetchedSub.name = 'Mutated After Get';
      }
      if (fetchedSes) {
        fetchedSes.note = 'Mutated After Get';
      }

      expect((await repos.subjects.get('sub-iso'))?.name).toBe('Original Subject');
      expect((await repos.sessions.get('ses-iso'))?.note).toBe('Original Note');
    });

    it('S11: replaces all subjects and sessions atomically', async () => {
      const subjectX = subject({ id: 'sub-x', name: 'X' });
      const activeSession = session({ id: 'ses-active', subjectId: 'sub-x', startedAt: 1_000 });
      await repos.subjects.save(subjectX);
      await repos.sessions.save(activeSession);

      const subjectY = subject({ id: 'sub-y', name: 'Y', createdAt: 2_000 });
      const finishedSession = session({
        id: 'ses-2',
        subjectId: 'sub-y',
        startedAt: 5_000,
        endedAt: 8_000,
      });

      await repos.replaceAll({ subjects: [subjectY], sessions: [finishedSession] });

      expect(await repos.subjects.list({ includeArchived: true })).toEqual([subjectY]);
      expect(await repos.sessions.listAll()).toEqual([finishedSession]);
      expect(await repos.sessions.getActive()).toBeUndefined();
    });

    it('S12: clears all subjects and sessions when replaceAll receives empty arrays', async () => {
      await repos.subjects.save(subject({ id: 'sub-1' }));
      await repos.sessions.save(session({ id: 'ses-1', endedAt: 20_000 }));

      await repos.replaceAll({ subjects: [], sessions: [] });

      expect(await repos.subjects.list({ includeArchived: true })).toEqual([]);
      expect(await repos.sessions.listAll()).toEqual([]);
      expect(await repos.sessions.getActive()).toBeUndefined();
    });

    it('S13: rejects and preserves previous data when replaceAll receives a session without id', async () => {
      const prevSubject = subject({ id: 'sub-prev', name: 'Previous' });
      const prevSession = session({
        id: 'ses-prev',
        subjectId: 'sub-prev',
        startedAt: 1_000,
        endedAt: 2_000,
      });
      await repos.subjects.save(prevSubject);
      await repos.sessions.save(prevSession);

      const badSession: StudySession = {
        ...session({ id: 'ses-bad', subjectId: 'sub-new', startedAt: 3_000, endedAt: 4_000 }),
        id: undefined as unknown as string,
      };

      await expect(
        repos.replaceAll({
          subjects: [subject({ id: 'sub-new', name: 'New' })],
          sessions: [badSession],
        }),
      ).rejects.toThrow();

      expect(await repos.subjects.list({ includeArchived: true })).toEqual([prevSubject]);
      expect(await repos.sessions.listAll()).toEqual([prevSession]);
    });

    it('S14: saves, upserts, retrieves, and sorts review topics by createdAt ascending', async () => {
      const topicLater = topic({ id: 'top-2', text: 'Second', createdAt: 20 });
      const topicEarlier = topic({ id: 'top-1', text: 'First', createdAt: 10 });

      await repos.topics.save(topicLater);
      await repos.topics.save(topicEarlier);

      const updated = topic({ id: 'top-2', text: 'Second updated', createdAt: 20, doneAt: 30 });
      await repos.topics.save(updated);

      expect(await repos.topics.listAll()).toEqual([topicEarlier, updated]);
      expect(await repos.topics.get('top-2')).toEqual(updated);
      expect(await repos.topics.get('missing')).toBeUndefined();

      // Verify external mutation isolation like S9
      updated.text = 'Mutated';
      const fetched = await repos.topics.get('top-2');
      expect(fetched?.text).toBe('Second updated');
      if (fetched) {
        fetched.text = 'Mutated After Get';
      }
      expect((await repos.topics.get('top-2'))?.text).toBe('Second updated');
    });

    it('S15: replaces topics when provided to replaceAll and clears them when omitted', async () => {
      const t = topic({ id: 'top-1', subjectId: 'sub-1', text: 'Matrices', createdAt: 5_000 });

      await repos.replaceAll({ subjects: [], sessions: [], topics: [t] });
      expect(await repos.topics.listAll()).toEqual([t]);

      await repos.replaceAll({ subjects: [], sessions: [] });
      expect(await repos.topics.listAll()).toEqual([]);
    });

    it('S16: rejects and preserves previous subjects, sessions, and topics when replaceAll receives a topic without id', async () => {
      const prevSubject = subject({ id: 'sub-prev', name: 'Previous' });
      const prevSession = session({
        id: 'ses-prev',
        subjectId: 'sub-prev',
        startedAt: 1_000,
        endedAt: 2_000,
      });
      const prevTopic = topic({
        id: 'top-prev',
        subjectId: 'sub-prev',
        text: 'Keep me',
        createdAt: 3_000,
      });

      await repos.subjects.save(prevSubject);
      await repos.sessions.save(prevSession);
      await repos.topics.save(prevTopic);

      const badTopic: ReviewTopic = {
        ...topic({ id: 'top-bad', subjectId: 'sub-new', text: 'Bad', createdAt: 4_000 }),
        id: undefined as unknown as string,
      };

      await expect(
        repos.replaceAll({
          subjects: [subject({ id: 'sub-new', name: 'New' })],
          sessions: [session({ id: 'ses-new', subjectId: 'sub-new', endedAt: 5_000 })],
          topics: [badTopic],
        }),
      ).rejects.toThrow();

      expect(await repos.subjects.list({ includeArchived: true })).toEqual([prevSubject]);
      expect(await repos.sessions.listAll()).toEqual([prevSession]);
      expect(await repos.topics.listAll()).toEqual([prevTopic]);
    });

    it('S18: deletes existing topic and ignores missing id', async () => {
      const first = topic({ id: 'top-1', text: 'Integrals', createdAt: 10_000 });
      const second = topic({ id: 'top-2', text: 'Derivatives', createdAt: 20_000 });
      await repos.topics.save(first);
      await repos.topics.save(second);

      await repos.topics.delete('top-1');

      expect(await repos.topics.listAll()).toEqual([second]);
      expect(await repos.topics.get('top-1')).toBeUndefined();
      await expect(repos.topics.delete('missing')).resolves.toBeUndefined();
    });
  });
}
