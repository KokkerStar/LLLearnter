// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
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

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const goalsRegion = screen.getByRole('region', { name: 'Cele tygodniowe' });
    expect(await within(goalsRegion).findByText('0 min / 2 h')).toBeTruthy();

    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    expect(await within(goalsRegion).findByText('45 min / 2 h')).toBeTruthy();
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
});
