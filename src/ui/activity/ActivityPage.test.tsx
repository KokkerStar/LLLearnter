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
  vi.useRealTimers();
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

describe('ActivityPage', () => {
  it('V1: renders empty state, 7 weekday row headers, and today cell with level 0 when there are no sessions', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    expect(
      await within(region).findByText('Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.'),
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

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    await within(activityRegion).findByRole('cell', { name: '14.06.2026: 0 min' });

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
    const returnedActivity = await screen.findByRole('region', { name: 'Aktywność' });

    const todayCell = await within(returnedActivity).findByRole('cell', {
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

  it('T15-U1: defaults to today with empty day detail card, roving tabindex, and disabled next button', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    const card = await within(region).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });
    expect(await within(card).findByText('Brak nauki tego dnia.')).toBeTruthy();

    const todayBtn = within(region).getByRole('button', { name: '14.06.2026: 0 min' });
    const prevBtn = within(region).getByRole('button', { name: '13.06.2026: 0 min' });
    expect(todayBtn.getAttribute('aria-pressed')).toBe('true');
    expect(todayBtn.tabIndex).toBe(0);
    expect(prevBtn.getAttribute('aria-pressed')).toBe('false');
    expect(prevBtn.tabIndex).toBe(-1);

    const nextDayBtn = within(card).getByRole('button', {
      name: 'Następny dzień',
    }) as HTMLButtonElement;
    expect(nextDayBtn.disabled).toBe(true);
  });

  it('T15-U3: navigates days via roving-tabindex arrow keys and next day button', async () => {
    const { user } = await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    const todayBtn = await within(region).findByRole('button', { name: '14.06.2026: 0 min' });
    todayBtn.focus();

    await user.keyboard('{ArrowUp}');
    const june13Btn = within(region).getByRole('button', { name: '13.06.2026: 0 min' });
    expect(document.activeElement).toBe(june13Btn);
    expect(june13Btn.getAttribute('aria-pressed')).toBe('true');
    expect(await within(region).findByRole('region', { name: 'sobota, 13.06.2026' })).toBeTruthy();

    await user.keyboard('{ArrowLeft}');
    const june06Btn = within(region).getByRole('button', { name: '06.06.2026: 0 min' });
    expect(document.activeElement).toBe(june06Btn);
    expect(june06Btn.getAttribute('aria-pressed')).toBe('true');
    expect(await within(region).findByRole('region', { name: 'sobota, 06.06.2026' })).toBeTruthy();

    const june06Card = within(region).getByRole('region', { name: 'sobota, 06.06.2026' });
    await user.click(within(june06Card).getByRole('button', { name: 'Następny dzień' }));

    expect(
      await within(region).findByRole('region', { name: 'niedziela, 07.06.2026' }),
    ).toBeTruthy();
    expect(
      within(region)
        .getByRole('button', { name: '07.06.2026: 0 min' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('T15-U5: refreshes today card every 60s while timer runs and updates immediately on stop', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#2563eb' });
    });

    await user.click(await screen.findByRole('button', { name: 'Start sesji' }));
    const startDialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(startDialog).getByRole('radio', { name: 'Matematyka' }));
    await user.click(within(startDialog).getByRole('button', { name: 'Otwórz przedmiot' }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    const activityRegion = await screen.findByRole('region', { name: 'Aktywność' });
    await within(activityRegion).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });

    advance(5 * MIN);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    const card = within(activityRegion).getByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });
    expect(await within(card).findByText('Łącznie: 5 min')).toBeTruthy();
    expect(await within(card).findByText('14:00–trwa')).toBeTruthy();

    await user.click(screen.getByRole('link', { name: 'Wróć do sesji' }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });
    const returnedTimer = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(returnedTimer).findByRole('button', { name: 'Stop' }));
    await within(returnedTimer).findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    const returnedActivity = await screen.findByRole('region', { name: 'Aktywność' });
    const returnedCard = await within(returnedActivity).findByRole('region', {
      name: 'niedziela, 14.06.2026 (dziś)',
    });

    expect(await within(returnedCard).findByText('14:00–14:05')).toBeTruthy();
  });

  it('T15-U6: updates selected past day card live when a new session is added for that day', async () => {
    const { services, user } = await renderApp(async ({ services: seededServices }) => {
      await seededServices.subjects.create({ name: 'Matematyka', color: '#2563eb' });
      await seededServices.subjects.create({ name: 'Fizyka', color: '#16a34a' });
    });

    const region = screen.getByRole('region', { name: 'Aktywność' });
    await user.click(await within(region).findByRole('button', { name: '13.06.2026: 0 min' }));

    const card = await within(region).findByRole('region', { name: 'sobota, 13.06.2026' });
    expect(await within(card).findByText('Brak nauki tego dnia.')).toBeTruthy();

    await act(async () => {
      await services.sessions.add({
        subjectId: 'id-2',
        startedAt: Date.UTC(2026, 5, 13, 10, 0),
        endedAt: Date.UTC(2026, 5, 13, 10, 30),
      });
    });

    expect(await within(card).findByText('Łącznie: 30 min')).toBeTruthy();
    const sessionsList = within(card).getByRole('list', { name: 'Sesje dnia' });
    expect(within(sessionsList).getByText('12:00–12:30')).toBeTruthy();
    expect(within(sessionsList).getByText('Fizyka')).toBeTruthy();
  });

  it('T21-H1: shows today duration and current streak in Activity stats', async () => {
    await renderApp(async ({ repos, getClock }) => {
      const todayStart = getClock() - 2 * HOUR;
      await repos.sessions.save({
        id: 's-today',
        subjectId: 'sub-1',
        startedAt: todayStart,
        endedAt: todayStart + 45 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
      const yesterdayStart = getClock() - DAY - 2 * HOUR;
      await repos.sessions.save({
        id: 's-yesterday',
        subjectId: 'sub-1',
        startedAt: yesterdayStart,
        endedAt: yesterdayStart + 30 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
    });

    const region = screen.getByRole('region', { name: 'Aktywność' });
    await within(region).findByRole('cell', { name: '14.06.2026: 45 min' });

    expect(
      within(region).getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('45 min');
    expect(
      within(region).getByText('Obecna seria', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('2 dni');
  });

  it('T21-H2: shows 0 min for Dziś when there are no sessions', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Aktywność' });
    await within(region).findByRole('cell', { name: '14.06.2026: 0 min' });

    expect(
      within(region).getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent,
    ).toBe('0 min');
  });
});
