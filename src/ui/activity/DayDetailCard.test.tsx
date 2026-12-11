// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

afterEach(cleanup);

async function renderApp(
  seed?: (ctx: {
    repos: Repositories;
    services: AppServices;
    getClock: () => number;
  }) => Promise<void>,
) {
  const clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });

  const getClock = () => clock;

  if (seed) {
    await seed({ repos, services, getClock });
  }

  render(<App services={services} />);

  return {
    repos,
    services,
    getClock,
    user: userEvent.setup(),
  };
}

describe('DayDetailCard', () => {
  it('T15-U2: shows total, subject breakdown percentages, and sessions with notes after clicking a day cell', async () => {
    const { user } = await renderApp(async ({ repos, services }) => {
      const math = await services.subjects.create({ name: 'Matematyka', color: '#2563eb' });
      const physics = await services.subjects.create({ name: 'Fizyka', color: '#16a34a' });
      if (!math.ok || !physics.ok) return;

      await repos.sessions.save({
        id: 'ses-a',
        subjectId: math.subject.id,
        startedAt: Date.UTC(2026, 5, 13, 8, 0),
        endedAt: Date.UTC(2026, 5, 13, 9, 0),
        pausedMs: 0,
        source: 'manual',
        note: 'całki',
      });
      await repos.sessions.save({
        id: 'ses-b',
        subjectId: physics.subject.id,
        startedAt: Date.UTC(2026, 5, 13, 10, 0),
        endedAt: Date.UTC(2026, 5, 13, 10, 30),
        pausedMs: 0,
        source: 'manual',
      });
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    const dayButton = await within(activityRegion).findByRole('button', {
      name: '13.06.2026: 1 h 30 min',
    });
    await user.click(dayButton);

    const card = await within(activityRegion).findByRole('region', {
      name: 'sobota, 13.06.2026',
    });
    expect(await within(card).findByText('Łącznie: 1 h 30 min')).toBeTruthy();

    const breakdown = within(card).getByRole('list', { name: 'Podział na przedmioty' });
    const breakdownItems = within(breakdown).getAllByRole('listitem');
    expect(breakdownItems).toHaveLength(2);
    expect(breakdownItems[0]?.textContent).toContain('Matematyka');
    expect(breakdownItems[0]?.textContent).toContain('1 h');
    expect(breakdownItems[0]?.textContent).toContain('67%');
    expect(breakdownItems[1]?.textContent).toContain('Fizyka');
    expect(breakdownItems[1]?.textContent).toContain('30 min');
    expect(breakdownItems[1]?.textContent).toContain('33%');

    const sessionsList = within(card).getByRole('list', { name: 'Sesje dnia' });
    const sessionItems = within(sessionsList).getAllByRole('listitem');
    expect(sessionItems).toHaveLength(2);
    expect(sessionItems[0]?.textContent).toContain('10:00–11:00');
    expect(sessionItems[0]?.textContent).toContain('Matematyka');
    expect(sessionItems[0]?.textContent).toContain('1 h');
    expect(sessionItems[0]?.textContent).toContain('całki');
    expect(sessionItems[1]?.textContent).toContain('12:00–12:30');
    expect(sessionItems[1]?.textContent).toContain('Fizyka');
    expect(sessionItems[1]?.textContent).toContain('30 min');
  });

  it('T15-U4: annotates start date on overnight session when viewing the second day', async () => {
    await renderApp(async ({ repos, services }) => {
      const math = await services.subjects.create({ name: 'Matematyka', color: '#2563eb' });
      if (!math.ok) return;

      await repos.sessions.save({
        id: 'ses-mid',
        subjectId: math.subject.id,
        startedAt: Date.UTC(2026, 5, 13, 21, 30),
        endedAt: Date.UTC(2026, 5, 13, 22, 30),
        pausedMs: 0,
        source: 'timer',
      });
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    const card = await within(activityRegion).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });

    const sessionsList = await within(card).findByRole('list', { name: 'Sesje dnia' });
    const item = within(sessionsList).getAllByRole('listitem')[0];
    expect(item?.textContent).toContain('23:30 (13.06)–00:30');
    expect(item?.textContent).toContain('30 min');
  });

  it('T15-U7: labels archived subjects with (archiwum) and missing subjects as Nieznany przedmiot', async () => {
    await renderApp(async ({ repos, services }) => {
      const physics = await services.subjects.create({ name: 'Fizyka', color: '#16a34a' });
      if (!physics.ok) return;
      await services.subjects.archive(physics.subject.id);

      await repos.sessions.save({
        id: 'ses-archived',
        subjectId: physics.subject.id,
        startedAt: Date.UTC(2026, 5, 14, 8, 0),
        endedAt: Date.UTC(2026, 5, 14, 9, 0),
        pausedMs: 0,
        source: 'manual',
      });
      await repos.sessions.save({
        id: 'ses-deleted-sub',
        subjectId: 'deleted-subject-id',
        startedAt: Date.UTC(2026, 5, 14, 9, 30),
        endedAt: Date.UTC(2026, 5, 14, 10, 0),
        pausedMs: 0,
        source: 'manual',
      });
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    const card = await within(activityRegion).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });

    const breakdown = await within(card).findByRole('list', { name: 'Podział na przedmioty' });
    expect(within(breakdown).getByText('Fizyka (archiwum)')).toBeTruthy();
    expect(within(breakdown).getByText('Nieznany przedmiot')).toBeTruthy();

    const sessionsList = within(card).getByRole('list', { name: 'Sesje dnia' });
    expect(within(sessionsList).getByText('Fizyka (archiwum)')).toBeTruthy();
    expect(within(sessionsList).getByText('Nieznany przedmiot')).toBeTruthy();
  });

  it('T15-U8: shows day detail error alert while keeping heatmap visible when getDay rejects', async () => {
    await renderApp(async ({ services }) => {
      vi.spyOn(services.activity, 'getDay').mockRejectedValue(new Error('db-day'));
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    expect(
      await within(activityRegion).findByRole('cell', { name: '14.06.2026: 0 min' }),
    ).toBeTruthy();

    const card = await within(activityRegion).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });
    const alert = await within(card).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać szczegółów dnia.');
  });

  it('T18-B1: hides day detail error immediately when changing day and shows new day content', async () => {
    let releasePrevDay: (() => void) | undefined;
    const prevDayGate = new Promise<void>((resolve) => {
      releasePrevDay = resolve;
    });

    const { user } = await renderApp(async ({ repos, services }) => {
      const math = await services.subjects.create({ name: 'Matematyka', color: '#2563eb' });
      if (!math.ok) return;

      await repos.sessions.save({
        id: 'ses-prev',
        subjectId: math.subject.id,
        startedAt: Date.UTC(2026, 5, 13, 8, 0),
        endedAt: Date.UTC(2026, 5, 13, 9, 0),
        pausedMs: 0,
        source: 'manual',
        note: 'powtórka',
      });

      const originalGetDay = services.activity.getDay.bind(services.activity);
      vi.spyOn(services.activity, 'getDay').mockImplementation((targetDate) => {
        if (targetDate === '2026-06-14') {
          return Promise.reject(new Error('db-day-14'));
        }
        const detailPromise = originalGetDay(targetDate);
        return prevDayGate.then(() => detailPromise);
      });
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    const todayCard = await within(activityRegion).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });
    const alert = await within(todayCard).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać szczegółów dnia.');

    await user.click(within(todayCard).getByRole('button', { name: 'Poprzedni dzień' }));

    const prevCard = await within(activityRegion).findByRole('region', {
      name: 'sobota, 13.06.2026',
    });
    expect(within(prevCard).queryByRole('alert')).toBeNull();

    releasePrevDay?.();
    expect(await within(prevCard).findByText('Łącznie: 1 h')).toBeTruthy();
    expect(within(prevCard).getByText('powtórka')).toBeTruthy();
    expect(within(prevCard).queryByRole('alert')).toBeNull();
  });
});
