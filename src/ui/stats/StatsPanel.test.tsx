// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { startOfDay } from '../../domain/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const TZ = 'Europe/Warsaw';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

async function setupApp(
  seed?: (ctx: { repos: Repositories; services: AppServices }) => Promise<void>,
) {
  const clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => TZ,
  });

  if (seed) {
    await seed({ repos, services });
  }

  return {
    repos,
    services,
    user: userEvent.setup(),
  };
}

async function seedTwoSundays(ctx: { repos: Repositories; services: AppServices }) {
  const math = await ctx.services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
  if (!math.ok) {
    throw new Error('Failed to seed subject');
  }

  // 14.06.2026 10:00–11:00 local (current week: 08.06–14.06)
  const jun14 = startOfDay('2026-06-14', TZ);
  await ctx.repos.sessions.save({
    id: 's-current',
    subjectId: math.subject.id,
    startedAt: jun14 + 10 * HOUR,
    endedAt: jun14 + 11 * HOUR,
    pausedMs: 0,
    source: 'manual',
  });

  // 07.06.2026 08:00–10:00 local (previous week: 01.06–07.06)
  const jun07 = startOfDay('2026-06-07', TZ);
  await ctx.repos.sessions.save({
    id: 's-prev',
    subjectId: math.subject.id,
    startedAt: jun07 + 8 * HOUR,
    endedAt: jun07 + 10 * HOUR,
    pausedMs: 0,
    source: 'manual',
  });
}

describe('StatsPanel', () => {
  it('T26-U1: opens Statystyki dialog from Podsumowanie and shows empty state when there are no sessions', async () => {
    const { services, user } = await setupApp();
    render(<App services={services} />);

    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });
    const openBtn = await within(summaryRegion).findByRole('button', { name: 'Statystyki' });
    await user.click(openBtn);

    const dialog = screen.getByRole('dialog', { name: 'Statystyki' });
    expect(
      await within(dialog).findByText(
        'Brak danych do statystyk. Zacznij sesję, a pojawią się tutaj.',
      ),
    ).toBeTruthy();
  });

  it('T26-U2: shows weekly average summary, 12 week bars, and accessible current week label', async () => {
    const { services, user } = await setupApp(seedTwoSundays);
    render(<App services={services} />);

    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });
    await user.click(await within(summaryRegion).findByRole('button', { name: 'Statystyki' }));

    const dialog = screen.getByRole('dialog', { name: 'Statystyki' });
    expect(
      await within(dialog).findByText('Średnio 2 h tygodniowo · ten tydzień: 1 h'),
    ).toBeTruthy();

    const weeksList = within(dialog).getByRole('list', { name: 'Ostatnie 12 tygodni' });
    const weekItems = within(weeksList).getAllByRole('listitem');
    expect(weekItems).toHaveLength(12);
    expect(within(weeksList).getByText('Tydzień 08.06–14.06.2026: 1 h')).toBeTruthy();
  });

  it('T26-U3: shows weekday and day-part breakdown rows with durations and shares', async () => {
    const { services, user } = await setupApp(seedTwoSundays);
    render(<App services={services} />);

    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });
    await user.click(await within(summaryRegion).findByRole('button', { name: 'Statystyki' }));

    const dialog = screen.getByRole('dialog', { name: 'Statystyki' });
    await within(dialog).findByText('Średnio 2 h tygodniowo · ten tydzień: 1 h');

    const weekdayList = within(dialog).getByRole('list', { name: 'Dni tygodnia (12 tygodni)' });
    const weekdayItems = within(weekdayList).getAllByRole('listitem');
    expect(weekdayItems).toHaveLength(7);
    expect(weekdayItems[0]?.textContent).toContain('Pn');
    expect(weekdayItems[0]?.textContent).toContain('0 min (0%)');
    expect(weekdayItems[6]?.textContent).toContain('Nd');
    expect(weekdayItems[6]?.textContent).toContain('3 h (100%)');

    const dayPartList = within(dialog).getByRole('list', { name: 'Pora dnia (30 dni)' });
    const dayPartItems = within(dayPartList).getAllByRole('listitem');
    expect(dayPartItems).toHaveLength(4);
    expect(dayPartItems[0]?.textContent).toContain('Rano (5–12)');
    expect(dayPartItems[0]?.textContent).toContain('3 h (100%)');
  });

  it('T26-U4: does not call stats.getOverview while the dialog is closed at startup', async () => {
    const { services } = await setupApp();
    const getOverviewSpy = vi.spyOn(services.stats, 'getOverview');

    render(<App services={services} />);

    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });
    await within(summaryRegion).findByText('Brak nauki w tym okresie.');

    expect(getOverviewSpy).not.toHaveBeenCalled();
  });
});
