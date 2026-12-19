// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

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

async function seedS2P2(ctx: {
  repos: Repositories;
  services: AppServices;
  getClock: () => number;
}) {
  const math = await ctx.services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
  const physics = await ctx.services.subjects.create({ name: 'Fizyka', color: '#10b981' });
  if (!math.ok || !physics.ok) {
    throw new Error('Failed to seed subjects');
  }

  const clock = ctx.getClock();
  const entries = [
    { id: 's-1', subjectId: math.subject.id, daysAgo: 0, durationMs: 30 * MIN },
    { id: 's-2', subjectId: physics.subject.id, daysAgo: 3, durationMs: 60 * MIN },
    { id: 's-3', subjectId: math.subject.id, daysAgo: 10, durationMs: 45 * MIN },
    { id: 's-4', subjectId: physics.subject.id, daysAgo: 40, durationMs: 20 * MIN },
  ];

  for (const entry of entries) {
    const startedAt = clock - entry.daysAgo * DAY - 2 * HOUR;
    await ctx.repos.sessions.save({
      id: entry.id,
      subjectId: entry.subjectId,
      startedAt,
      endedAt: startedAt + entry.durationMs,
      pausedMs: 0,
      source: 'manual',
    });
  }
}

describe('SummaryPage', () => {
  it('P1: renders 4 zero tiles, empty breakdown state, and 7 dni selected by default when there are no sessions', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    expect(await within(region).findByText('Brak nauki w tym okresie.')).toBeTruthy();

    expect(
      within(region).getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('0 min');
    expect(
      within(region).getByText('Ostatnie 7 dni', { selector: 'dt' }).nextElementSibling
        ?.textContent,
    ).toBe('0 min');
    expect(
      within(region).getByText('Ostatnie 30 dni', { selector: 'dt' }).nextElementSibling
        ?.textContent,
    ).toBe('0 min');
    expect(
      within(region).getByText('Łącznie', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('0 min');

    expect(within(region).getByRole('button', { name: '7 dni', pressed: true })).toBeTruthy();
  });

  it('P2: displays period tiles, 7-day subject breakdown ordered by duration, and date range', async () => {
    await renderApp(seedS2P2);

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    const list = await within(region).findByRole('list', { name: 'Podział na przedmioty' });

    expect(
      within(region).getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('30 min');
    expect(
      within(region).getByText('Ostatnie 7 dni', { selector: 'dt' }).nextElementSibling
        ?.textContent,
    ).toBe('1 h 30 min');
    expect(
      within(region).getByText('Ostatnie 30 dni', { selector: 'dt' }).nextElementSibling
        ?.textContent,
    ).toBe('2 h 15 min');
    expect(
      within(region).getByText('Łącznie', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('2 h 35 min');

    expect(within(region).getByText('08.06.2026–14.06.2026')).toBeTruthy();

    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Fizyka');
    expect(items[0]?.textContent).toContain('1 h');
    expect(items[0]?.textContent).toContain('67%');
    expect(items[1]?.textContent).toContain('Matematyka');
    expect(items[1]?.textContent).toContain('30 min');
    expect(items[1]?.textContent).toContain('33%');
  });

  it('P3: switches breakdown and pressed state when selecting 30 dni', async () => {
    const { user } = await renderApp(seedS2P2);

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    await within(region).findByRole('list', { name: 'Podział na przedmioty' });

    await user.click(within(region).getByRole('button', { name: '30 dni' }));

    expect(within(region).getByRole('button', { name: '30 dni', pressed: true })).toBeTruthy();

    const list = within(region).getByRole('list', { name: 'Podział na przedmioty' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Matematyka');
    expect(items[0]?.textContent).toContain('1 h 15 min');
    expect(items[0]?.textContent).toContain('56%');
    expect(items[1]?.textContent).toContain('Fizyka');
    expect(items[1]?.textContent).toContain('1 h');
    expect(items[1]?.textContent).toContain('44%');
  });

  it('P4: labels archived subjects with (archiwum) and unknown subjects as Nieznany przedmiot', async () => {
    await renderApp(async ({ repos, services, getClock }) => {
      const physics = await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      if (!physics.ok) {
        throw new Error('Failed to create subject');
      }
      await services.subjects.archive(physics.subject.id);

      const clock = getClock();
      await repos.sessions.save({
        id: 's-arch',
        subjectId: physics.subject.id,
        startedAt: clock - 3 * HOUR,
        endedAt: clock - 2 * HOUR,
        pausedMs: 0,
        source: 'manual',
      });
      await repos.sessions.save({
        id: 's-missing',
        subjectId: 'missing',
        startedAt: clock - 2 * HOUR,
        endedAt: clock - 90 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    const list = await within(region).findByRole('list', { name: 'Podział na przedmioty' });
    const items = within(list).getAllByRole('listitem');

    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Fizyka (archiwum)');
    expect(items[1]?.textContent).toContain('Nieznany przedmiot');
  });

  it('P5: updates Dziś tile without reload after stopping timer in TimerPanel', async () => {
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });
    await within(summaryRegion).findByText('Brak nauki w tym okresie.');

    await user.click(await screen.findByRole('button', { name: 'Start sesji' }));
    const startDialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(startDialog).getByRole('radio', { name: 'Matematyka' }));
    await user.click(within(startDialog).getByRole('button', { name: 'Otwórz przedmiot' }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await within(timerRegion).findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    const returnedSummary = await screen.findByRole('region', { name: 'Podsumowanie' });

    const list = await within(returnedSummary).findByRole('list', {
      name: 'Podział na przedmioty',
    });
    expect(within(list).getByText('45 min')).toBeTruthy();
    expect(
      within(returnedSummary).getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('45 min');
  });

  it('P6: reflects updated subject name in breakdown without reload', async () => {
    let subjectId = '';
    const { services } = await renderApp(async ({ repos, services: svc, getClock }) => {
      const created = await svc.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      if (!created.ok) {
        throw new Error('Failed to create subject');
      }
      subjectId = created.subject.id;

      const clock = getClock();
      await repos.sessions.save({
        id: 's-1',
        subjectId,
        startedAt: clock - 2 * HOUR,
        endedAt: clock - HOUR,
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    const list = await within(region).findByRole('list', { name: 'Podział na przedmioty' });
    expect(within(list).getByText('Matematyka')).toBeTruthy();

    await act(async () => {
      await services.subjects.update(subjectId, {
        name: 'Analiza matematyczna',
        color: '#ef4444',
      });
    });

    expect(await within(list).findByText('Analiza matematyczna')).toBeTruthy();
  });

  it('P7: displays load error alert in Podsumowanie region when sessions.listAll rejects', async () => {
    await renderApp(async ({ repos }) => {
      vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });

    const region = screen.getByRole('region', { name: 'Podsumowanie' });
    expect(
      await within(region).findByText('Nie udało się wczytać danych. Odśwież stronę.'),
    ).toBeTruthy();
  });
});
