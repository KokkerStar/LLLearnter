import { describe, expect, it, vi } from 'vitest';
import type { StudySession } from '../domain/index.ts';
import { createMemoryRepositories } from '../storage/index.ts';
import { createSubjectService } from './subjects.ts';

function setup(now: () => number = () => 1_000_000) {
  let seq = 0;
  const repos = createMemoryRepositories();
  const service = createSubjectService({
    repos,
    now,
    newId: () => `id-${++seq}`,
  });

  return { repos, service };
}

describe('subject service', () => {
  it('A1: creates a valid normalized subject without archivedAt key', async () => {
    const { repos, service } = setup();

    const result = await service.create({
      name: '  Matematyka  ',
      color: '#3B82F6',
      weeklyGoalMinutes: 300,
    });

    expect(result).toEqual({
      ok: true,
      subject: {
        id: 'id-1',
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 300,
        createdAt: 1_000_000,
      },
    });

    const saved = await repos.subjects.get('id-1');
    expect(saved).toEqual({
      id: 'id-1',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 300,
      createdAt: 1_000_000,
    });
    expect(saved && 'archivedAt' in saved).toBe(false);
  });

  it('A2: rejects invalid input and leaves repository unchanged', async () => {
    const { repos, service } = setup();

    const result = await service.create({
      name: '   ',
      color: 'not-a-color',
      weeklyGoalMinutes: 0,
    });

    expect(result).toEqual({
      ok: false,
      errors: {
        name: 'nameRequired',
        color: 'colorInvalid',
        weeklyGoalMinutes: 'goalInvalid',
      },
    });
    expect(await repos.subjects.list({ includeArchived: true })).toEqual([]);
  });

  it('A3: updates name and removes goal while preserving id, createdAt, archivedAt, and own name', async () => {
    let clock = 1_000_000;
    const { repos, service } = setup(() => clock);

    await service.create({
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 240,
    });

    // Updating with own name does not fail with nameTaken and omits removed weeklyGoalMinutes
    const sameNameResult = await service.update('id-1', {
      name: '  Matematyka ',
      color: '#EF4444',
    });
    expect(sameNameResult).toEqual({
      ok: true,
      subject: {
        id: 'id-1',
        name: 'Matematyka',
        color: '#ef4444',
        createdAt: 1_000_000,
      },
    });

    const savedAfterSameName = await repos.subjects.get('id-1');
    expect(savedAfterSameName).toBeDefined();
    expect(savedAfterSameName && 'weeklyGoalMinutes' in savedAfterSameName).toBe(false);

    // Preserves archivedAt when updating an archived subject
    clock = 2_000_000;
    await service.archive('id-1');
    const renamedArchived = await service.update('id-1', {
      name: 'Analiza matematyczna',
      color: '#10B981',
    });

    expect(renamedArchived).toEqual({
      ok: true,
      subject: {
        id: 'id-1',
        name: 'Analiza matematyczna',
        color: '#10b981',
        createdAt: 1_000_000,
        archivedAt: 2_000_000,
      },
    });
    const savedArchived = await repos.subjects.get('id-1');
    expect(savedArchived && 'weeklyGoalMinutes' in savedArchived).toBe(false);
  });

  it('A4: archives idempotently, hides from active list, and keeps sessions intact', async () => {
    let clock = 1_000_000;
    const { repos, service } = setup(() => clock);

    await service.create({ name: 'Fizyka', color: '#3b82f6' });
    const session: StudySession = {
      id: 'ses-1',
      subjectId: 'id-1',
      startedAt: 1_100_000,
      endedAt: 1_200_000,
      pausedMs: 0,
      source: 'timer',
    };
    await repos.sessions.save(session);

    clock = 2_000_000;
    await service.archive('id-1');
    clock = 3_000_000;
    await service.archive('id-1');

    const saved = await repos.subjects.get('id-1');
    expect(saved?.archivedAt).toBe(2_000_000);
    expect(await service.list()).toEqual([]);
    expect(await service.list({ includeArchived: true })).toEqual([saved]);
    expect(await repos.sessions.listAll()).toEqual([session]);
  });

  it('A5: restores archived subject without archivedAt key and rejects restore on active name conflict', async () => {
    let clock = 1_000_000;
    const { repos, service } = setup(() => clock);

    await service.create({ name: 'Chemia', color: '#3b82f6', weeklyGoalMinutes: 120 });
    clock = 2_000_000;
    await service.archive('id-1');

    const restored = await service.restore('id-1');
    expect(restored).toEqual({
      ok: true,
      subject: {
        id: 'id-1',
        name: 'Chemia',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
        createdAt: 1_000_000,
      },
    });
    const savedRestored = await repos.subjects.get('id-1');
    expect(savedRestored && 'archivedAt' in savedRestored).toBe(false);

    // Archive again, create conflicting active subject, and try to restore
    clock = 3_000_000;
    await service.archive('id-1');
    await service.create({ name: 'chemia', color: '#ef4444' });

    const conflict = await service.restore('id-1');
    expect(conflict).toEqual({
      ok: false,
      errors: { name: 'nameTaken' },
    });
    expect((await repos.subjects.get('id-1'))?.archivedAt).toBe(3_000_000);
  });

  it('A6: rejects update, archive, and restore when id does not exist', async () => {
    const { service } = setup();

    await expect(service.update('missing', { name: 'Test', color: '#3b82f6' })).rejects.toThrow();
    await expect(service.archive('missing')).rejects.toThrow();
    await expect(service.restore('missing')).rejects.toThrow();
  });

  it('A7: notifies subscribers on successful mutations only and stops after unsubscribe', async () => {
    const { service } = setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);

    await service.create({ name: 'Matematyka', color: '#3b82f6' });
    await service.update('id-1', { name: 'Analiza', color: '#ef4444' });
    await service.archive('id-1');
    await service.archive('id-1'); // idempotent — must not notify
    await service.restore('id-1');

    expect(listener).toHaveBeenCalledTimes(4);

    // Failed create must not notify
    await service.create({ name: '   ', color: '#3b82f6' });
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
    await service.create({ name: 'Fizyka', color: '#10b981' });
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
