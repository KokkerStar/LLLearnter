import { describe, expect, it, vi } from 'vitest';
import {
  createBackup,
  parseBackup,
  type ReviewTopic,
  type StudySession,
  type Subject,
} from '../domain/index.ts';
import { createMemoryRepositories } from '../storage/index.ts';
import { createBackupService } from './backup.ts';
import { createAppServices } from './index.ts';

const MIN = 60 * 1000;

function setup(tz = 'Europe/Warsaw') {
  const clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const backup = createBackupService({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => tz,
  });

  return { repos, backup, clock };
}

function sampleE1(clock: number): { subjects: Subject[]; sessions: StudySession[] } {
  const subjects: Subject[] = [
    {
      id: 'sub-a',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
      createdAt: clock - 200 * MIN,
    },
    {
      id: 'sub-b',
      name: 'Fizyka',
      color: '#10b981',
      archivedAt: clock - 10 * MIN,
      createdAt: clock - 150 * MIN,
    },
  ];
  const sessions: StudySession[] = [
    {
      id: 'ses-1',
      subjectId: 'sub-a',
      startedAt: clock - 120 * MIN,
      endedAt: clock - 90 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'rozdział 3',
    },
    {
      id: 'ses-2',
      subjectId: 'sub-b',
      startedAt: clock - 80 * MIN,
      endedAt: clock - 60 * MIN,
      pausedMs: 0,
      source: 'timer',
    },
    {
      id: 'ses-3',
      subjectId: 'sub-a',
      startedAt: clock - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    },
  ];
  return { subjects, sessions };
}

describe('createBackupService', () => {
  it('E1: exports all subjects including archived and all sessions including active with local date filename', async () => {
    const { repos, backup, clock } = setup();
    const { subjects, sessions } = sampleE1(clock);

    for (const item of subjects) {
      await repos.subjects.save(item);
    }
    for (const item of sessions) {
      await repos.sessions.save(item);
    }

    const exported = await backup.exportData();

    expect(exported.fileName).toBe('lllearnter-2026-06-14.json');
    expect(JSON.parse(exported.json)).toEqual(createBackup(subjects, sessions, clock));
  });

  it('E2: exports empty subjects and sessions arrays on empty database', async () => {
    const { backup, clock } = setup();

    const exported = await backup.exportData();

    expect(exported.fileName).toBe('lllearnter-2026-06-14.json');
    expect(JSON.parse(exported.json)).toEqual(createBackup([], [], clock));
  });

  it('E3: imports parsed backup from R1 into R2 replacing previous R2 data', async () => {
    const r1 = setup();
    const { subjects, sessions } = sampleE1(r1.clock);
    for (const item of subjects) {
      await r1.repos.subjects.save(item);
    }
    for (const item of sessions) {
      await r1.repos.sessions.save(item);
    }

    const exported = await r1.backup.exportData();
    const parsed = parseBackup(exported.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }

    const r2 = setup();
    await r2.repos.subjects.save({
      id: 'sub-old',
      name: 'Stary przedmiot',
      color: '#ef4444',
      createdAt: r2.clock - 500 * MIN,
    });
    await r2.repos.sessions.save({
      id: 'ses-old',
      subjectId: 'sub-old',
      startedAt: r2.clock - 400 * MIN,
      endedAt: r2.clock - 350 * MIN,
      pausedMs: 0,
      source: 'manual',
    });

    await r2.backup.importData(parsed.backup);

    expect(await r2.repos.subjects.list({ includeArchived: true })).toEqual(subjects);
    expect(await r2.repos.sessions.listAll()).toEqual(sessions);
  });

  it('E4: propagates rejection when repos.replaceAll fails', async () => {
    const { repos, backup, clock } = setup();
    vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('x'));

    await expect(backup.importData(createBackup([], [], clock))).rejects.toThrow('x');
  });

  it('L4: exports and imports subject topics with doneAt intact without changing sessions', async () => {
    let clock = Date.UTC(2026, 5, 14, 12, 0);
    let seq = 0;
    const repos1 = createMemoryRepositories();
    const services1 = createAppServices({
      repos: repos1,
      now: () => clock,
      newId: () => `id-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    const math = await services1.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    if (!math.ok) return;

    const start = Date.UTC(2026, 5, 10, 10, 0);
    await repos1.sessions.save({
      id: 'ses-1',
      subjectId: math.subject.id,
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'Notatka sesji',
    });

    const openAdded = await services1.topics.add(math.subject.id, 'Całki');
    clock += 10 * MIN;
    const doneAdded = await services1.topics.add(math.subject.id, 'Macierze');
    if (!openAdded.ok || !doneAdded.ok) return;
    clock += 5 * MIN;
    await services1.topics.setTopicDone(doneAdded.topic.id, true);

    const exported = await services1.backup.exportData();
    const parsed = parseBackup(exported.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const repos2 = createMemoryRepositories();
    const services2 = createAppServices({
      repos: repos2,
      now: () => clock,
      newId: () => `id2-${++seq}`,
      timeZone: () => 'Europe/Warsaw',
    });

    await services2.backup.importData(parsed.backup);

    const expectedTopics = await repos1.topics.listAll();
    const expectedSessions = await repos1.sessions.listAll();
    expect(await repos2.topics.listAll()).toEqual(expectedTopics);
    expect(await repos2.sessions.listAll()).toEqual(expectedSessions);
  });

  function sampleM2(clock: number): {
    local: { subjects: Subject[]; sessions: StudySession[]; topics: ReviewTopic[] };
    incoming: ReturnType<typeof createBackup>;
  } {
    const baseCreated = Date.UTC(2026, 5, 1, 8, 0);
    const localSubjects: Subject[] = [
      {
        id: 'L1',
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
        createdAt: baseCreated,
      },
    ];
    const localSessions: StudySession[] = [
      {
        id: 'Ls1',
        subjectId: 'L1',
        startedAt: Date.UTC(2026, 5, 10, 10, 0),
        endedAt: Date.UTC(2026, 5, 10, 11, 0),
        pausedMs: 0,
        source: 'manual',
        note: 'Pochodne',
      },
    ];
    const localTopics: ReviewTopic[] = [
      {
        id: 'Lt1',
        subjectId: 'L1',
        text: 'Granice funkcji',
        createdAt: baseCreated + 10 * MIN,
      },
    ];

    const incoming = createBackup(
      [
        { id: 'P1', name: ' matematyka ', color: '#ef4444', createdAt: baseCreated },
        { id: 'P2', name: 'Fizyka', color: '#10b981', createdAt: baseCreated },
      ],
      [
        {
          id: 'Ps1',
          subjectId: 'P1',
          startedAt: Date.UTC(2026, 5, 11, 10, 0),
          endedAt: Date.UTC(2026, 5, 11, 11, 0),
          pausedMs: 0,
          source: 'manual',
          note: 'Całki',
        },
      ],
      clock,
      [
        {
          id: 'Pt1',
          subjectId: 'P1',
          text: 'Szeregi',
          createdAt: baseCreated + 20 * MIN,
        },
      ],
    );

    return {
      local: { subjects: localSubjects, sessions: localSessions, topics: localTopics },
      incoming,
    };
  }

  it('T17-B1: previewMerge computes M2 merge summary without modifying repositories', async () => {
    const { repos, backup, clock } = setup();
    const { local, incoming } = sampleM2(clock);

    await repos.replaceAll(local);

    const summary = await backup.previewMerge(incoming);

    expect(summary).toEqual({
      added: { subjects: 1, sessions: 1, topics: 1 },
      joinedSubjects: 1,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(await repos.subjects.list({ includeArchived: true })).toEqual(local.subjects);
    expect(await repos.sessions.listAll()).toEqual(local.sessions);
    expect(await repos.topics.listAll()).toEqual(local.topics);
  });

  it('T17-B2: mergeData persists merged records so subsequent exportData contains local and added data', async () => {
    const { repos, backup, clock } = setup();
    const { local, incoming } = sampleM2(clock);

    await repos.replaceAll(local);

    const preview = await backup.previewMerge(incoming);
    const merged = await backup.mergeData(incoming);

    expect(merged).toEqual(preview);

    const exported = await backup.exportData();
    const parsed = parseBackup(exported.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }

    expect(parsed.backup.subjects).toEqual([...local.subjects, incoming.subjects[1]!]);
    expect(parsed.backup.sessions).toEqual([
      ...local.sessions,
      { ...incoming.sessions[0]!, subjectId: 'L1' },
    ]);
    expect(parsed.backup.topics).toEqual([
      ...local.topics,
      { ...incoming.topics[0]!, subjectId: 'L1' },
    ]);
  });

  it('T17-B3: mergeData propagates rejection when repos.replaceAll fails and keeps local data intact', async () => {
    const { repos, backup, clock } = setup();
    const { local, incoming } = sampleM2(clock);

    await repos.replaceAll(local);
    vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('disk full'));

    await expect(backup.mergeData(incoming)).rejects.toThrow('disk full');

    expect(await repos.subjects.list({ includeArchived: true })).toEqual(local.subjects);
    expect(await repos.sessions.listAll()).toEqual(local.sessions);
    expect(await repos.topics.listAll()).toEqual(local.topics);
  });
});
