// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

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

async function seedG2W2(ctx: { repos: Repositories; services: AppServices }) {
  const math = await ctx.services.subjects.create({
    name: 'Matematyka',
    color: '#3b82f6',
    weeklyGoalMinutes: 120,
  });
  const physics = await ctx.services.subjects.create({
    name: 'Fizyka',
    color: '#10b981',
    weeklyGoalMinutes: 60,
  });
  if (!math.ok || !physics.ok) {
    throw new Error('Failed to seed subjects');
  }

  await ctx.repos.sessions.save({
    id: 's-1',
    subjectId: math.subject.id,
    startedAt: Date.UTC(2026, 5, 14, 10, 0),
    endedAt: Date.UTC(2026, 5, 14, 10, 30),
    pausedMs: 0,
    source: 'manual',
  });
  await ctx.repos.sessions.save({
    id: 's-2',
    subjectId: math.subject.id,
    startedAt: Date.UTC(2026, 5, 8, 10, 0),
    endedAt: Date.UTC(2026, 5, 8, 10, 45),
    pausedMs: 0,
    source: 'manual',
  });
  await ctx.repos.sessions.save({
    id: 's-3',
    subjectId: physics.subject.id,
    startedAt: Date.UTC(2026, 5, 7, 10, 0),
    endedAt: Date.UTC(2026, 5, 7, 11, 0),
    pausedMs: 0,
    source: 'manual',
  });
}

describe('WeeklyGoalsPage', () => {
  it('W1: shows empty guidance and current week range when subject has no goal', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(
      await within(region).findByText('Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.'),
    ).toBeTruthy();
    expect(within(region).getByText('Tydzień 08.06.2026–14.06.2026')).toBeTruthy();
  });

  it('W2: renders current week progress, percentages, and progressbar values for subjects with goals', async () => {
    await renderApp(seedG2W2);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const list = await within(region).findByRole('list', { name: 'Postęp celów' });
    const items = within(list).getAllByRole('listitem');

    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Matematyka');
    expect(items[0]?.textContent).toContain('1 h 15 min / 2 h');
    expect(items[0]?.textContent).toContain('63%');
    expect(
      within(region).getByRole('progressbar', { name: 'Matematyka' }).getAttribute('aria-valuenow'),
    ).toBe('63');

    expect(items[1]?.textContent).toContain('Fizyka');
    expect(items[1]?.textContent).toContain('0 min / 1 h');
    expect(items[1]?.textContent).toContain('0%');
    expect(
      within(region).getByRole('progressbar', { name: 'Fizyka' }).getAttribute('aria-valuenow'),
    ).toBe('0');
  });

  it('W3: displays uncapped percentage, Cel osiągnięty badge, and caps progressbar aria-valuenow at 100 when goal exceeded', async () => {
    await renderApp(async ({ repos, services }) => {
      const math = await services.subjects.create({
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 60,
      });
      if (!math.ok) {
        throw new Error('Failed to seed subject');
      }

      await repos.sessions.save({
        id: 's-over',
        subjectId: math.subject.id,
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 11, 30),
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const list = await within(region).findByRole('list', { name: 'Postęp celów' });
    const items = within(list).getAllByRole('listitem');

    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain('150%');
    expect(items[0]?.textContent).toContain('Cel osiągnięty');
    expect(
      within(region).getByRole('progressbar', { name: 'Matematyka' }).getAttribute('aria-valuenow'),
    ).toBe('100');
  });

  it('W4: omits archived subject with goal and session from weekly goals list', async () => {
    await renderApp(async ({ repos, services }) => {
      const archived = await services.subjects.create({
        name: 'Biologia',
        color: '#8b5cf6',
        weeklyGoalMinutes: 60,
      });
      if (!archived.ok) {
        throw new Error('Failed to seed subject');
      }

      await repos.sessions.save({
        id: 's-arch',
        subjectId: archived.subject.id,
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        endedAt: Date.UTC(2026, 5, 14, 10, 30),
        pausedMs: 0,
        source: 'manual',
      });

      await services.subjects.archive(archived.subject.id);
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(
      await within(region).findByText('Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.'),
    ).toBeTruthy();
    expect(within(region).queryByText('Biologia')).toBeNull();
  });

  it('W5: updates goal progress without reload after stopping timer in TimerPanel', async () => {
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
      });
    });

    const goalsRegion = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(goalsRegion).findByText('0 min / 2 h')).toBeTruthy();

    await user.click(await screen.findByRole('link', { name: /^Matematyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await within(timerRegion).findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    const returnedGoals = await screen.findByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(returnedGoals).findByText('45 min / 2 h')).toBeTruthy();
  });

  it('W6: adds goal item without reload when weeklyGoalMinutes is set via subjects.update', async () => {
    let subjectId = '';
    const { services } = await renderApp(async ({ services: svc }) => {
      const created = await svc.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      if (!created.ok) {
        throw new Error('Failed to seed subject');
      }
      subjectId = created.subject.id;
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(
      await within(region).findByText('Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.'),
    ).toBeTruthy();

    await act(async () => {
      await services.subjects.update(subjectId, {
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 30,
      });
    });

    const bar = await within(region).findByRole('progressbar', { name: 'Matematyka' });
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
  });

  it('W7: displays load error alert in Cele tygodniowe region when sessions.listAll rejects', async () => {
    await renderApp(async ({ repos }) => {
      vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const alert = await within(region).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać danych. Odśwież stronę.');
  });

  async function seedU1(ctx: { repos: Repositories }) {
    await ctx.repos.subjects.save({
      id: 'sub-a',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 60,
      createdAt: Date.UTC(2026, 0, 1),
    });
    await ctx.repos.sessions.save({
      id: 's-u1-1',
      subjectId: 'sub-a',
      startedAt: Date.UTC(2026, 5, 3, 10, 0),
      endedAt: Date.UTC(2026, 5, 3, 11, 10),
      pausedMs: 0,
      source: 'manual',
    });
    await ctx.repos.sessions.save({
      id: 's-u1-2',
      subjectId: 'sub-a',
      startedAt: Date.UTC(2026, 4, 28, 10, 0),
      endedAt: Date.UTC(2026, 4, 28, 10, 30),
      pausedMs: 0,
      source: 'manual',
    });
  }

  it('T16-U1: renders 8 history markers with accessible labels and met counter for past weeks', async () => {
    await renderApp(seedU1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Ostatnie tygodnie: 1 z 8')).toBeTruthy();

    const historyList = within(region).getByRole('list', { name: 'Historia: Matematyka' });
    const marks = within(historyList).getAllByRole('listitem');
    expect(marks).toHaveLength(8);
    expect(marks[7]?.textContent).toBe('01.06–07.06.2026: 1 h 10 min / 1 h, osiągnięty');
    expect(marks[7]?.getAttribute('title')).toBe('01.06–07.06.2026: 1 h 10 min / 1 h, osiągnięty');
    expect(marks[6]?.textContent).toBe('25.05–31.05.2026: 30 min / 1 h, nieosiągnięty');
    expect(marks[6]?.getAttribute('title')).toBe('25.05–31.05.2026: 30 min / 1 h, nieosiągnięty');
  });

  it('T16-U2: omits weeks before subject creation and shows 0 of 2 for subject created on May 27', async () => {
    await renderApp(async ({ repos }) => {
      await repos.subjects.save({
        id: 'sub-b',
        name: 'Fizyka',
        color: '#10b981',
        weeklyGoalMinutes: 120,
        createdAt: Date.UTC(2026, 4, 27, 10, 0),
      });
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Ostatnie tygodnie: 0 z 2')).toBeTruthy();

    const historyList = within(region).getByRole('list', { name: 'Historia: Fizyka' });
    const marks = within(historyList).getAllByRole('listitem');
    expect(marks).toHaveLength(2);
  });

  it('T16-U3: shows empty history text without list for subject created in current week', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({
        name: 'Chemia',
        color: '#f59e0b',
        weeklyGoalMinutes: 60,
      });
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Brak zakończonych tygodni.')).toBeTruthy();
    expect(within(region).queryByRole('list', { name: 'Historia: Chemia' })).toBeNull();
  });

  it('T16-U4: recalculates history without reload when subject weekly goal is updated', async () => {
    const { services } = await renderApp(seedU1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Ostatnie tygodnie: 1 z 8')).toBeTruthy();

    await act(async () => {
      await services.subjects.update('sub-a', {
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 30,
      });
    });

    expect(await within(region).findByText('Ostatnie tygodnie: 2 z 8')).toBeTruthy();
  });

  it('T16-U5: updates history without reload when a manual session is added in a past week', async () => {
    const { services } = await renderApp(seedU1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Ostatnie tygodnie: 1 z 8')).toBeTruthy();

    await act(async () => {
      await services.sessions.add({
        subjectId: 'sub-a',
        startedAt: Date.UTC(2026, 4, 20, 10, 0),
        endedAt: Date.UTC(2026, 4, 20, 11, 0),
      });
    });

    expect(await within(region).findByText('Ostatnie tygodnie: 2 z 8')).toBeTruthy();
  });

  it('T16-U6: displays load error alert in Cele tygodniowe region when getPastWeeks rejects', async () => {
    await renderApp(async ({ services }) => {
      vi.spyOn(services.goals, 'getPastWeeks').mockRejectedValue(new Error('db'));
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const alert = await within(region).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać danych. Odśwież stronę.');
  });

  it('T16-U7: renders current-goal history note once below the goals list', async () => {
    await renderApp(seedU1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    await within(region).findByText('Ostatnie tygodnie: 1 z 8');

    expect(within(region).getAllByText('Historia według obecnego celu.')).toHaveLength(1);
  });
});
