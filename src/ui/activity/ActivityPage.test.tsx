// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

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

describe('ActivityPage', () => {
  it('V1: renders empty state, 7 weekday row headers, and today cell with level 0 when there are no sessions', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    expect(
      await within(region).findByText(
        'Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.',
      ),
    ).toBeTruthy();

    expect(within(region).getAllByRole('rowheader')).toHaveLength(7);

    const todayCell = await within(region).findByRole('cell', { name: '14.06.2026: 0 min' });
    expect(todayCell.getAttribute('data-level')).toBe('0');
    expect(todayCell.getAttribute('data-today')).toBe('true');
  });

  it('V2: renders 90-minute session cell with level 3 and hides empty state message', async () => {
    await renderApp(async ({ repos }) => {
      await repos.sessions.save({
        id: 's-1',
        subjectId: 'sub-1',
        startedAt: Date.UTC(2026, 5, 13, 10, 0),
        endedAt: Date.UTC(2026, 5, 13, 11, 30),
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Aktywność' });
    const cell = await within(region).findByRole('cell', { name: '13.06.2026: 1 h 30 min' });

    expect(cell.getAttribute('data-level')).toBe('3');
    expect(
      within(region).queryByText('Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.'),
    ).toBeNull();
  });

  it('V3: displays full-history streaks and range-scoped active days count', async () => {
    await renderApp(async ({ repos, getClock }) => {
      const offsets = [400, 399, 398, 1, 0];
      for (const [idx, daysAgo] of offsets.entries()) {
        const start = getClock() - daysAgo * DAY;
        await repos.sessions.save({
          id: `s-${idx + 1}`,
          subjectId: 'sub-1',
          startedAt: start,
          endedAt: start + 30 * MIN,
          pausedMs: 0,
          source: 'manual',
        });
      }
    });

    const region = screen.getByRole('region', { name: 'Aktywność' });
    await within(region).findByRole('cell', { name: '14.06.2026: 30 min' });

    expect(within(region).getByText('Obecna seria').nextElementSibling?.textContent).toBe('2 dni');
    expect(within(region).getByText('Najdłuższa seria').nextElementSibling?.textContent).toBe(
      '3 dni',
    );
    expect(within(region).getByText('Aktywne dni').nextElementSibling?.textContent).toBe('2');
  });

  it('V4: updates today heatmap cell without reload after stopping timer in TimerPanel', async () => {
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    await within(activityRegion).findByRole('cell', { name: '14.06.2026: 0 min' });

    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    const todayCell = await within(activityRegion).findByRole('cell', {
      name: '14.06.2026: 45 min',
    });
    expect(todayCell.getAttribute('data-level')).toBe('2');
  });

  it('V5: displays load error alert in Activity region when sessions.listAll rejects', async () => {
    await renderApp(async ({ repos }) => {
      vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });

    const region = screen.getByRole('region', { name: 'Aktywność' });
    expect(
      await within(region).findByText('Nie udało się wczytać danych. Odśwież stronę.'),
    ).toBeTruthy();
  });

  it('V6: renders 12 Polish month column headers starting with lip and ending with cze', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    await within(region).findByRole('cell', { name: '14.06.2026: 0 min' });

    const months = within(region)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);

    expect(months).toHaveLength(12);
    expect(months[0]).toBe('lip');
    expect(months[11]).toBe('cze');
  });
});
