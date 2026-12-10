// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;

afterEach(cleanup);

async function renderApp(
  seed?: (ctx: {
    repos: Repositories;
    services: AppServices;
    getClock: () => number;
  }) => Promise<void>,
) {
  let clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });

  const getClock = () => clock;
  const advance = (ms: number) => {
    clock += ms;
  };

  if (seed) {
    await seed({ repos, services, getClock });
  }

  render(<App services={services} />);

  return {
    repos,
    services,
    getClock,
    advance,
    user: userEvent.setup(),
  };
}

async function seedSubjectsAndTopics(ctx: { repos: Repositories; services: AppServices }) {
  const math = await ctx.services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
  const physics = await ctx.services.subjects.create({ name: 'Fizyka', color: '#10b981' });
  if (!math.ok || !physics.ok) return;

  const s1Start = Date.UTC(2026, 5, 10, 10, 0);
  const s2Start = Date.UTC(2026, 5, 12, 10, 0);
  const s3Start = Date.UTC(2026, 5, 13, 10, 0);
  const s4Start = Date.UTC(2026, 5, 11, 10, 0);

  await ctx.repos.sessions.save({
    id: 'ses-x',
    subjectId: math.subject.id,
    startedAt: s1Start,
    endedAt: s1Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'x',
  });
  await ctx.repos.sessions.save({
    id: 'ses-y',
    subjectId: math.subject.id,
    startedAt: s2Start,
    endedAt: s2Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'y',
  });
  await ctx.repos.sessions.save({
    id: 'ses-empty',
    subjectId: math.subject.id,
    startedAt: s3Start,
    endedAt: s3Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
  });
  await ctx.repos.sessions.save({
    id: 'ses-z',
    subjectId: physics.subject.id,
    startedAt: s4Start,
    endedAt: s4Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'z',
  });
}

describe('OpenTopics', () => {
  it('Z1: displays open topics for selected subject ordered newest first with formatted dates', async () => {
    await renderApp(seedSubjectsAndTopics);

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const list = await within(topicsRegion).findByRole('list', {
      name: 'Zagadnienia do powtórki',
    });

    const checkboxes = within(list).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(within(list).getByRole('checkbox', { name: 'y' })).toBe(checkboxes[0]);
    expect(within(list).getByRole('checkbox', { name: 'x' })).toBe(checkboxes[1]);
    expect(within(list).getByText('12.06.2026')).toBeTruthy();
    expect(within(list).getByText('10.06.2026')).toBeTruthy();
  });

  it('Z2: removes topic from list without reload when marked done', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const checkboxY = await within(topicsRegion).findByRole('checkbox', { name: 'y' });

    await user.click(checkboxY);

    await waitFor(() => {
      expect(within(topicsRegion).queryByRole('checkbox', { name: 'y' })).toBeNull();
    });
    expect(within(topicsRegion).getByRole('checkbox', { name: 'x' })).toBeTruthy();
  });

  it('Z3: updates open topics list when switching selected subject in TimerPanel', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await within(topicsRegion).findByRole('checkbox', { name: 'y' });

    const select = within(timerRegion).getByLabelText('Przedmiot');
    await user.selectOptions(select, 'id-2');

    expect(await within(topicsRegion).findByRole('checkbox', { name: 'z' })).toBeTruthy();
    expect(within(topicsRegion).queryByRole('checkbox', { name: 'y' })).toBeNull();
  });

  it('Z4: renders empty state message when selected subject has no open topics', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByText('Brak zagadnień do powtórki.')).toBeTruthy();
  });

  it('Z6: shows load error alert inside Do powtórki when listAll rejects', async () => {
    await renderApp(async ({ repos, services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const alert = await within(topicsRegion).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać zagadnień.');
  });
});
