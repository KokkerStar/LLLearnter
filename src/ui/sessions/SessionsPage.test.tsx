// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '../format.ts';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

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

describe('SessionsPage', () => {
  it('R1: renders empty state when there are no finished sessions', async () => {
    await renderApp();

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    expect(await within(historyRegion).findByText('Brak zakończonych sesji.')).toBeTruthy();
  });

  it('R2: adds a manual session, shows duration and manual badge, saves to repo, and closes form', async () => {
    const { repos, getClock, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await within(historyRegion).findByText('Brak zakończonych sesji.');

    await user.click(within(historyRegion).getByRole('button', { name: 'Dodaj sesję ręcznie' }));

    const startValue = toDateTimeLocalValue(getClock() - 2 * HOUR);
    const endValue = toDateTimeLocalValue(getClock() - 30 * MIN);

    fireEvent.change(within(historyRegion).getByLabelText('Początek'), {
      target: { value: startValue },
    });
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: endValue },
    });
    await user.type(within(historyRegion).getByLabelText('Notatka'), 'Całki');
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(await within(historyRegion).findByText('1:30:00')).toBeTruthy();
    expect(within(historyRegion).getByText('ręczna')).toBeTruthy();
    expect(within(historyRegion).getByText('Całki')).toBeTruthy();
    expect(within(historyRegion).queryByRole('button', { name: 'Zapisz' })).toBeNull();

    const saved = await repos.sessions.listAll();
    expect(saved).toEqual([
      {
        id: 'id-2',
        subjectId: 'id-1',
        startedAt: fromDateTimeLocalValue(startValue),
        endedAt: fromDateTimeLocalValue(endValue),
        pausedMs: 0,
        source: 'manual',
        note: 'Całki',
      },
    ]);
  });

  it('R3: displays rangeInvalid and overlap errors without mutating repo', async () => {
    const { repos, getClock, user } = await renderApp(async ({ services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.sessions.add({
        subjectId: 'id-1',
        startedAt: now() - 2 * HOUR,
        endedAt: now() - HOUR,
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await within(historyRegion).findByText('1:00:00');

    await user.click(within(historyRegion).getByRole('button', { name: 'Dodaj sesję ręcznie' }));

    // End before start → rangeInvalid
    fireEvent.change(within(historyRegion).getByLabelText('Początek'), {
      target: { value: toDateTimeLocalValue(getClock() - 30 * MIN) },
    });
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: toDateTimeLocalValue(getClock() - HOUR) },
    });
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(historyRegion).findByText('Koniec musi być później niż początek.'),
    ).toBeTruthy();
    expect(await repos.sessions.listAll()).toHaveLength(1);

    // Overlapping existing 10:00-11:00 with 10:30-11:30 → overlap
    fireEvent.change(within(historyRegion).getByLabelText('Początek'), {
      target: { value: toDateTimeLocalValue(getClock() - 90 * MIN) },
    });
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: toDateTimeLocalValue(getClock() - 30 * MIN) },
    });
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(historyRegion).findByText('Ta sesja nakłada się na inną sesję tego przedmiotu.'),
    ).toBeTruthy();
    expect(await repos.sessions.listAll()).toHaveLength(1);
  });

  it('R4: requires confirmation checkbox for a 13h manual session before saving', async () => {
    const { repos, getClock, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await within(historyRegion).findByText('Brak zakończonych sesji.');

    await user.click(within(historyRegion).getByRole('button', { name: 'Dodaj sesję ręcznie' }));

    const startValue = toDateTimeLocalValue(getClock() - 13 * HOUR);
    const endValue = toDateTimeLocalValue(getClock());

    fireEvent.change(within(historyRegion).getByLabelText('Początek'), {
      target: { value: startValue },
    });
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: endValue },
    });

    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(historyRegion).findByText('Sesja trwa ponad 12 h. Potwierdź, aby zapisać.'),
    ).toBeTruthy();
    const checkbox = within(historyRegion).getByRole('checkbox', {
      name: 'Potwierdzam sesję dłuższą niż 12 h',
    });
    expect(await repos.sessions.listAll()).toHaveLength(0);

    await user.click(checkbox);
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(await within(historyRegion).findByText('13:00:00')).toBeTruthy();
    expect(await repos.sessions.listAll()).toHaveLength(1);
  });

  it('R5: edits an existing session end time and updates both list and repo', async () => {
    let startedAt = 0;
    const { repos, getClock, user } = await renderApp(async ({ services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      startedAt = now() - 2 * HOUR;
      await services.sessions.add({
        subjectId: 'id-1',
        startedAt,
        endedAt: now() - HOUR,
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const editButton = await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(startedAt)}`,
    });
    await user.click(editButton);

    const newEndValue = toDateTimeLocalValue(getClock() - 30 * MIN);
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: newEndValue },
    });
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(await within(historyRegion).findByText('1:30:00')).toBeTruthy();
    const updated = await repos.sessions.get('id-2');
    expect(updated?.endedAt).toBe(fromDateTimeLocalValue(newEndValue));
  });

  it('R6: requires confirmation before removing a session and supports Cancel and Delete', async () => {
    let startedAt = 0;
    const { repos, user } = await renderApp(async ({ services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      startedAt = now() - 2 * HOUR;
      await services.sessions.add({
        subjectId: 'id-1',
        startedAt,
        endedAt: now() - HOUR,
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const deleteTriggerName = `Usuń sesję z ${formatDateTime(startedAt)}`;

    // Cancel keeps session intact
    await user.click(await within(historyRegion).findByRole('button', { name: deleteTriggerName }));
    expect(within(historyRegion).getByText('Usunąć tę sesję?')).toBeTruthy();
    await user.click(within(historyRegion).getByRole('button', { name: 'Anuluj' }));

    expect(within(historyRegion).getByText('1:00:00')).toBeTruthy();
    expect(await repos.sessions.listAll()).toHaveLength(1);

    // Confirm removes session
    await user.click(within(historyRegion).getByRole('button', { name: deleteTriggerName }));
    await user.click(within(historyRegion).getByRole('button', { name: 'Usuń' }));

    expect(await within(historyRegion).findByText('Brak zakończonych sesji.')).toBeTruthy();
    expect(await repos.sessions.listAll()).toHaveLength(0);
  });

  it('R7: shows session stopped via TimerPanel in session history without reload', async () => {
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await within(historyRegion).findByText('Brak zakończonych sesji.');

    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });
    advance(45 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    expect(await within(historyRegion).findByText('0:45:00')).toBeTruthy();
  });

  it('R8: shows alert on save failure and on initial load failure', async () => {
    const { repos, getClock, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await within(historyRegion).findByText('Brak zakończonych sesji.');

    await user.click(within(historyRegion).getByRole('button', { name: 'Dodaj sesję ręcznie' }));
    fireEvent.change(within(historyRegion).getByLabelText('Początek'), {
      target: { value: toDateTimeLocalValue(getClock() - HOUR) },
    });
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: toDateTimeLocalValue(getClock()) },
    });

    vi.spyOn(repos.sessions, 'save').mockRejectedValueOnce(new Error('db'));
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(historyRegion).findByText('Nie udało się zapisać zmian. Spróbuj ponownie.'),
    ).toBeTruthy();

    cleanup();

    await renderApp(async ({ repos: nextRepos }) => {
      vi.spyOn(nextRepos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });

    const failedHistoryRegion = screen.getByRole('region', { name: 'Historia sesji' });
    expect(
      await within(failedHistoryRegion).findByText('Nie udało się wczytać danych. Odśwież stronę.'),
    ).toBeTruthy();
  });

  it('R9: preserves exact start and end timestamps when editing only the note of a timer session', async () => {
    let startedAt = 0;
    let endedAt = 0;
    const { repos, user } = await renderApp(async ({ repos: r, services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      startedAt = now() - 2 * HOUR + 10 * SEC;
      endedAt = now() - 2 * HOUR + 50 * SEC;
      await r.sessions.save({
        id: 'timer-1',
        subjectId: 'id-1',
        startedAt,
        endedAt,
        pausedMs: 0,
        source: 'timer',
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const editButton = await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(startedAt)}`,
    });
    await user.click(editButton);

    await user.type(within(historyRegion).getByLabelText('Notatka'), 'Krótka powtórka');
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(startedAt)}`,
    });
    expect(within(historyRegion).getByText('Krótka powtórka')).toBeTruthy();
    expect(within(historyRegion).queryByRole('button', { name: 'Zapisz' })).toBeNull();

    const updated = await repos.sessions.get('timer-1');
    expect(updated).toEqual({
      id: 'timer-1',
      subjectId: 'id-1',
      startedAt,
      endedAt,
      pausedMs: 0,
      source: 'timer',
      note: 'Krótka powtórka',
    });
  });

  it('R10: preserves seconds when editing a timer session starting seconds after a previous one without overlap error', async () => {
    let firstStart = 0;
    let firstEnd = 0;
    let secondStart = 0;
    let secondEnd = 0;
    const { repos, user } = await renderApp(async ({ repos: r, services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      firstStart = now() - 3 * HOUR + 10 * SEC;
      firstEnd = now() - 2 * HOUR + 30 * SEC;
      secondStart = now() - 2 * HOUR + 40 * SEC;
      secondEnd = now() - HOUR + 50 * SEC;
      await r.sessions.save({
        id: 'timer-1',
        subjectId: 'id-1',
        startedAt: firstStart,
        endedAt: firstEnd,
        pausedMs: 0,
        source: 'timer',
      });
      await r.sessions.save({
        id: 'timer-2',
        subjectId: 'id-1',
        startedAt: secondStart,
        endedAt: secondEnd,
        pausedMs: 0,
        source: 'timer',
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const editButton = await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(secondStart)}`,
    });
    await user.click(editButton);

    await user.type(within(historyRegion).getByLabelText('Notatka'), 'Druga część');
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(secondStart)}`,
    });
    expect(within(historyRegion).getByText('Druga część')).toBeTruthy();
    expect(
      within(historyRegion).queryByText('Ta sesja nakłada się na inną sesję tego przedmiotu.'),
    ).toBeNull();

    const first = await repos.sessions.get('timer-1');
    const second = await repos.sessions.get('timer-2');
    expect(first?.startedAt).toBe(firstStart);
    expect(first?.endedAt).toBe(firstEnd);
    expect(second?.startedAt).toBe(secondStart);
    expect(second?.endedAt).toBe(secondEnd);
    expect(second?.note).toBe('Druga część');
  });

  it('R11: updates edited end time to full minute while preserving unedited start time seconds', async () => {
    let startedAt = 0;
    let endedAt = 0;
    const { repos, getClock, user } = await renderApp(
      async ({ repos: r, services, getClock: now }) => {
        await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
        startedAt = now() - 2 * HOUR + 10 * SEC;
        endedAt = now() - 2 * HOUR + 50 * SEC;
        await r.sessions.save({
          id: 'timer-1',
          subjectId: 'id-1',
          startedAt,
          endedAt,
          pausedMs: 0,
          source: 'timer',
        });
      },
    );

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const editButton = await within(historyRegion).findByRole('button', {
      name: `Edytuj sesję z ${formatDateTime(startedAt)}`,
    });
    await user.click(editButton);

    const newEndValue = toDateTimeLocalValue(getClock() - HOUR);
    fireEvent.change(within(historyRegion).getByLabelText('Koniec'), {
      target: { value: newEndValue },
    });
    await user.click(within(historyRegion).getByRole('button', { name: 'Zapisz' }));

    expect(await within(historyRegion).findByText('0:59:50')).toBeTruthy();
    const updated = await repos.sessions.get('timer-1');
    expect(updated?.startedAt).toBe(startedAt);
    expect(updated?.endedAt).toBe(fromDateTimeLocalValue(newEndValue));
  });

  it('Z7: toggles mastered checkbox in history and restores topic to OpenTopics in timer', async () => {
    const { user } = await renderApp(async ({ repos, services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      const start = Date.UTC(2026, 5, 10, 10, 0);
      await repos.sessions.save({
        id: 'ses-1',
        subjectId: 'id-1',
        startedAt: start,
        endedAt: start + 30 * MIN,
        pausedMs: 0,
        source: 'manual',
        note: 'x',
        noteDoneAt: now() - HOUR,
      });
    });

    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    const checkbox = (await within(historyRegion).findByRole('checkbox', {
      name: 'Opanowane: x',
    })) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    await user.click(checkbox);

    const updatedCheckbox = (await within(historyRegion).findByRole('checkbox', {
      name: 'Opanowane: x',
    })) as HTMLInputElement;
    expect(updatedCheckbox.checked).toBe(false);

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByRole('checkbox', { name: 'x' })).toBeTruthy();
  });
});
