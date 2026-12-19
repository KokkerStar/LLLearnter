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

  async function seedC1(ctx: { repos: Repositories }) {
    await ctx.repos.subjects.save({
      id: 'sub-math',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 60,
      createdAt: Date.UTC(2026, 0, 1),
    });
    await ctx.repos.subjects.save({
      id: 'sub-phys',
      name: 'Fizyka',
      color: '#10b981',
      weeklyGoalMinutes: 120,
      createdAt: Date.UTC(2026, 0, 2),
    });
    await ctx.repos.sessions.save({
      id: 's-c1-math',
      subjectId: 'sub-math',
      startedAt: Date.UTC(2026, 5, 13, 8, 0),
      endedAt: Date.UTC(2026, 5, 13, 9, 0),
      pausedMs: 0,
      source: 'manual',
    });
    await ctx.repos.sessions.save({
      id: 's-c1-phys',
      subjectId: 'sub-phys',
      startedAt: Date.UTC(2026, 5, 12, 8, 0),
      endedAt: Date.UTC(2026, 5, 12, 8, 30),
      pausedMs: 0,
      source: 'manual',
    });
  }

  it('T24-C1: shows met summary and one link per goal with done, goal and percent', async () => {
    await renderApp(seedC1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('Zrealizowano 1 z 2 celów (50%)')).toBeTruthy();
    expect(
      within(region).getByRole('figure', { name: 'Postęp celów w tym tygodniu' }),
    ).toBeTruthy();

    const mathLink = within(region).getByRole('link', { name: 'Matematyka: 1 h z 1 h (100%)' });
    const physicsLink = within(region).getByRole('link', { name: 'Fizyka: 30 min z 2 h (25%)' });
    expect(mathLink.getAttribute('href')).toBe('#/przedmiot/sub-math');
    expect(physicsLink.getAttribute('href')).toBe('#/przedmiot/sub-phys');
  });

  it('T24-C2: shows uncapped 180% label and no progressbar elements when goal exceeded', async () => {
    await renderApp(async ({ repos }) => {
      await repos.subjects.save({
        id: 'sub-math',
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 60,
        createdAt: Date.UTC(2026, 0, 1),
      });
      await repos.sessions.save({
        id: 's-over',
        subjectId: 'sub-math',
        startedAt: Date.UTC(2026, 5, 14, 8, 0),
        endedAt: Date.UTC(2026, 5, 14, 9, 48),
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(region).findByText('180%')).toBeTruthy();
    expect(
      within(region).getByRole('link', { name: 'Matematyka: 1 h 48 min z 1 h (180%)' }),
    ).toBeTruthy();
    expect(within(region).queryAllByRole('progressbar')).toHaveLength(0);
  });

  it('T24-C3: navigates to subject view after clicking the Fizyka bar', async () => {
    const { user } = await renderApp(seedC1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    await user.click(await within(region).findByRole('link', { name: /^Fizyka:/ }));

    expect(window.location.hash).toBe('#/przedmiot/sub-phys');
    expect(await screen.findByRole('heading', { level: 2, name: 'Fizyka' })).toBeTruthy();
  });

  it('T24-C4: opens Historia celów dialog with the goal history list', async () => {
    const { user } = await renderApp(seedU1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const historyButton = await within(region).findByRole('button', { name: 'Historia celów' });
    expect(historyButton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(within(region).queryByRole('list', { name: 'Historia: Matematyka' })).toBeNull();

    await user.click(historyButton);

    const dialog = screen.getByRole('dialog', { name: 'Historia celów' });
    expect(within(dialog).getByRole('list', { name: 'Historia: Matematyka' })).toBeTruthy();
    expect(within(dialog).getByText('Ostatnie tygodnie: 1 z 8')).toBeTruthy();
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
    const mathBar = await within(goalsRegion).findByRole('link', {
      name: 'Matematyka: 0 min z 2 h (0%)',
    });
    expect(mathBar).toBeTruthy();

    await user.click(mathBar);
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await within(timerRegion).findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    const returnedGoals = await screen.findByRole('region', { name: 'Cele tygodniowe' });
    expect(
      await within(returnedGoals).findByRole('link', { name: 'Matematyka: 45 min z 2 h (38%)' }),
    ).toBeTruthy();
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

    expect(
      await within(region).findByRole('link', { name: 'Matematyka: 0 min z 30 min (0%)' }),
    ).toBeTruthy();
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

  async function openGoalsHistory(user: ReturnType<typeof userEvent.setup>) {
    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    await user.click(await within(region).findByRole('button', { name: 'Historia celów' }));
    return screen.getByRole('dialog', { name: 'Historia celów' });
  }

  it('T16-U1: renders 8 history markers with accessible labels and met counter for past weeks', async () => {
    const { user } = await renderApp(seedU1);

    const region = await openGoalsHistory(user);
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
    const { user } = await renderApp(async ({ repos }) => {
      await repos.subjects.save({
        id: 'sub-b',
        name: 'Fizyka',
        color: '#10b981',
        weeklyGoalMinutes: 120,
        createdAt: Date.UTC(2026, 4, 27, 10, 0),
      });
    });

    const region = await openGoalsHistory(user);
    expect(await within(region).findByText('Ostatnie tygodnie: 0 z 2')).toBeTruthy();

    const historyList = within(region).getByRole('list', { name: 'Historia: Fizyka' });
    const marks = within(historyList).getAllByRole('listitem');
    expect(marks).toHaveLength(2);
  });

  it('T16-U3: shows empty history text without list for subject created in current week', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({
        name: 'Chemia',
        color: '#f59e0b',
        weeklyGoalMinutes: 60,
      });
    });

    const region = await openGoalsHistory(user);
    expect(await within(region).findByText('Brak zakończonych tygodni.')).toBeTruthy();
    expect(within(region).queryByRole('list', { name: 'Historia: Chemia' })).toBeNull();
  });

  it('T16-U4: recalculates history without reload when subject weekly goal is updated', async () => {
    const { services, user } = await renderApp(seedU1);

    const region = await openGoalsHistory(user);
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
    const { services, user } = await renderApp(seedU1);

    const region = await openGoalsHistory(user);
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
    const { user } = await renderApp(seedU1);

    const region = await openGoalsHistory(user);
    await within(region).findByText('Ostatnie tygodnie: 1 z 8');

    expect(within(region).getAllByText('Historia według obecnego celu.')).toHaveLength(1);
  });

  it('T25-C1: colors each bar with its subject color regardless of goal completion', async () => {
    await renderApp(seedC1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const mathLink = await within(region).findByRole('link', { name: /^Matematyka:/ });
    const physicsLink = within(region).getByRole('link', { name: /^Fizyka:/ });

    const mathBar = mathLink.querySelector<HTMLElement>('.goals-chart-bar');
    const physicsBar = physicsLink.querySelector<HTMLElement>('.goals-chart-bar');

    expect(mathBar?.style.getPropertyValue('--bar-color')).toBe('#3b82f6');
    expect(physicsBar?.style.getPropertyValue('--bar-color')).toBe('#10b981');
  });

  it('T25-C2: sets full subject name as title attribute on each goal bar link', async () => {
    await renderApp(seedC1);

    const region = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const mathLink = await within(region).findByRole('link', { name: /^Matematyka:/ });
    const physicsLink = within(region).getByRole('link', { name: /^Fizyka:/ });

    expect(mathLink.getAttribute('title')).toBe('Matematyka');
    expect(physicsLink.getAttribute('title')).toBe('Fizyka');
  });
});
