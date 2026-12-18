// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';
import { toDateTimeLocalValue } from '../format.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
  return screen.getByRole('dialog', { name: 'Ustawienia' });
}

describe('TimerPanel', () => {
  it('W1: shows guidance message without Start button when there are no active subjects', async () => {
    await renderApp();

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(
      await within(timerRegion).findByText('Dodaj przedmiot, aby rozpocząć sesję.'),
    ).toBeTruthy();
    expect(within(timerRegion).queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('W2: starts a timer for selected subject and saves active session in repo', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('radio', { name: 'Fizyka' }));
    await user.click(within(timerRegion).getByRole('button', { name: 'Start' }));

    expect(await within(timerRegion).findByText('Fizyka')).toBeTruthy();
    expect(within(timerRegion).getByText('0:00:00')).toBeTruthy();
    expect(within(timerRegion).getByRole('button', { name: 'Pauza' })).toBeTruthy();
    expect(within(timerRegion).getByRole('button', { name: 'Stop' })).toBeTruthy();

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-2');
    expect(active?.endedAt).toBeUndefined();
  });

  it('W3: restores running and paused active sessions from repo on mount', async () => {
    await renderApp(async ({ repos, services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await repos.sessions.save({
        id: 'ses-run',
        subjectId: 'id-1',
        startedAt: getClock() - 65_000,
        pausedMs: 0,
        source: 'timer',
      });
    });

    const runningRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(runningRegion).findByText('0:01:05')).toBeTruthy();
    expect(within(runningRegion).getByRole('button', { name: 'Pauza' })).toBeTruthy();

    cleanup();

    await renderApp(async ({ repos, services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await repos.sessions.save({
        id: 'ses-paused',
        subjectId: 'id-1',
        startedAt: getClock() - 75_000,
        pausedAt: getClock() - 10_000,
        pausedMs: 0,
        source: 'timer',
      });
    });

    const pausedRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(pausedRegion).findByText('0:01:05')).toBeTruthy();
    expect(within(pausedRegion).getByText('Pauza')).toBeTruthy();
    expect(within(pausedRegion).getByRole('button', { name: 'Wznów' })).toBeTruthy();
  });

  it('W4: pauses and resumes active session and updates pausedAt in repo', async () => {
    const { repos, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));

    advance(10_000);
    await user.click(await within(timerRegion).findByRole('button', { name: 'Pauza' }));

    expect(await within(timerRegion).findByRole('button', { name: 'Wznów' })).toBeTruthy();
    const pausedActive = await repos.sessions.getActive();
    expect(pausedActive?.pausedAt).toBeDefined();

    advance(5_000);
    await user.click(within(timerRegion).getByRole('button', { name: 'Wznów' }));

    expect(await within(timerRegion).findByRole('button', { name: 'Pauza' })).toBeTruthy();
    const resumedActive = await repos.sessions.getActive();
    expect(resumedActive).toBeDefined();
    expect(resumedActive && 'pausedAt' in resumedActive).toBe(false);
  });

  it('W5: stops a short session, returns to idle, and persists endedAt', async () => {
    const { repos, getClock, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    advance(30 * MIN);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    expect(await within(timerRegion).findByRole('button', { name: 'Start' })).toBeTruthy();
    expect(await repos.sessions.getActive()).toBeUndefined();
    const all = await repos.sessions.listAll();
    expect(all).toHaveLength(1);
    expect(all[0]?.endedAt).toBe(getClock());
  });

  it('W6: shows confirmation for 13h session supporting both Cancel and Save All', async () => {
    const { repos, getClock, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    advance(13 * HOUR);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    expect(
      await within(timerRegion).findByText(
        'Sesja trwa ponad 12 h (13:00:00). Zapisz cały czas albo ustaw godzinę końca.',
      ),
    ).toBeTruthy();

    // Cancel keeps session running
    await user.click(within(timerRegion).getByRole('button', { name: 'Anuluj' }));
    expect(await within(timerRegion).findByRole('button', { name: 'Pauza' })).toBeTruthy();
    expect(await repos.sessions.getActive()).toBeDefined();

    // Confirm Save All stops with endedAt = now()
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await user.click(await within(timerRegion).findByRole('button', { name: 'Zapisz całość' }));

    expect(await within(timerRegion).findByRole('button', { name: 'Start' })).toBeTruthy();
    const all = await repos.sessions.listAll();
    expect(all[0]?.endedAt).toBe(getClock());
  });

  it('W7: validates custom end time in confirmation panel and saves valid end time', async () => {
    const { repos, getClock, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const startedAt = getClock();
    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    advance(13 * HOUR);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    const endInput = await within(timerRegion).findByLabelText('Koniec sesji');

    // End before start → endInvalid error, session stays active
    const invalidEndValue = toDateTimeLocalValue(startedAt - HOUR);
    fireEvent.change(endInput, { target: { value: invalidEndValue } });
    await user.click(within(timerRegion).getByRole('button', { name: 'Zapisz z tym końcem' }));

    expect(
      await within(timerRegion).findByText('Koniec musi być po starcie i nie później niż teraz.'),
    ).toBeTruthy();
    expect(await repos.sessions.getActive()).toBeDefined();

    // Valid custom end = start + 2h
    const validEndValue = toDateTimeLocalValue(startedAt + 2 * HOUR);
    fireEvent.change(endInput, { target: { value: validEndValue } });
    await user.click(within(timerRegion).getByRole('button', { name: 'Zapisz z tym końcem' }));

    expect(await within(timerRegion).findByRole('button', { name: 'Start' })).toBeTruthy();
    const all = await repos.sessions.listAll();
    expect(all[0]?.endedAt).toBe(new Date(validEndValue).getTime());
  });

  it('W8: shows newly added subject from SubjectsPage in TimerPanel select without reload', async () => {
    const { user } = await renderApp();

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const settingsDialog = await openSettings(user);
    const subjectsRegion = within(settingsDialog).getByRole('region', { name: 'Przedmioty' });

    await within(subjectsRegion).findByText(
      'Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.',
    );

    await user.type(within(subjectsRegion).getByLabelText('Nazwa'), 'Biologia');
    await user.click(within(subjectsRegion).getByRole('button', { name: 'Dodaj' }));
    await user.click(within(settingsDialog).getByRole('button', { name: 'Zamknij' }));

    expect(await within(timerRegion).findByRole('radio', { name: 'Biologia' })).toBeTruthy();
  });

  it('W9: updates running clock display on interval tick', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));

    expect(await within(timerRegion).findByText('0:00:00')).toBeTruthy();

    advance(3_000);
    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    expect(within(timerRegion).getByText('0:00:03')).toBeTruthy();
  });

  it('W10: shows save error in timer panel when starting fails and keeps Start available', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const startButton = await within(timerRegion).findByRole('button', { name: 'Start' });
    vi.spyOn(repos.sessions, 'save').mockRejectedValueOnce(new Error('db'));

    await user.click(startButton);

    expect(
      await within(timerRegion).findByText('Nie udało się zapisać zmian. Spróbuj ponownie.'),
    ).toBeTruthy();
    expect(within(timerRegion).getByRole('button', { name: 'Start' })).toBeTruthy();
    expect(await repos.sessions.getActive()).toBeUndefined();
  });

  it('W11: refreshes timer panel to idle when active session ended externally before Pause', async () => {
    const { repos, getClock, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    const pauseButton = await within(timerRegion).findByRole('button', { name: 'Pauza' });

    const active = await repos.sessions.getActive();
    expect(active).toBeDefined();
    if (!active) return;

    advance(10 * MIN);
    await repos.sessions.save({ ...active, endedAt: getClock() });

    await user.click(pauseButton);

    expect(await within(timerRegion).findByRole('button', { name: 'Start' })).toBeTruthy();
  });

  it('Z5: saves timer note on Stop without prior blur and shows it in OpenTopics and history', async () => {
    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });

    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    const noteField = await within(timerRegion).findByLabelText('Notatka do powtórki');
    await user.type(noteField, 'nowe');

    advance(30 * MIN);
    fireEvent.click(within(timerRegion).getByRole('button', { name: 'Stop' }));

    await within(timerRegion).findByRole('button', { name: 'Start' });
    const topicsRegion = await within(timerRegion).findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByRole('checkbox', { name: 'nowe' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    expect(await within(historyRegion).findByText('nowe')).toBeTruthy();
  });

  it('auto-saves timer note while typing so remounting restores it without prior blur', async () => {
    const { repos, services, user } = await renderApp(async ({ services: appServices }) => {
      await appServices.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    const noteField = await within(timerRegion).findByLabelText('Notatka do powtórki');
    await user.type(noteField, 'powtórzyć pochodne');

    await waitFor(async () => {
      const active = await repos.sessions.getActive();
      expect(active?.note).toBe('powtórzyć pochodne');
    });

    // Simulate reload by unmounting and remounting with same services/repos
    cleanup();
    render(<App services={services} />);

    const reloadedTimer = screen.getByRole('region', { name: 'Sesja' });
    const reloadedNote = (await within(reloadedTimer).findByLabelText(
      'Notatka do powtórki',
    )) as HTMLTextAreaElement;
    expect(reloadedNote.value).toBe('powtórzyć pochodne');
  });

  it('saves note edited during >12h long-session confirmation before stopping', async () => {
    const { repos, advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    advance(13 * HOUR);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await within(timerRegion).findByRole('button', { name: 'Zapisz całość' });

    const noteField = within(timerRegion).getByLabelText('Notatka do powtórki');
    await user.type(noteField, 'długa sesja');
    fireEvent.click(within(timerRegion).getByRole('button', { name: 'Zapisz całość' }));

    await within(timerRegion).findByRole('button', { name: 'Start' });
    const all = await repos.sessions.listAll();
    expect(all[0]?.note).toBe('długa sesja');
  });

  it('T21-T1: renders two radios in Przedmiot group with the first subject checked by default', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const group = await within(timerRegion).findByRole('group', { name: 'Przedmiot' });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];

    expect(radios).toHaveLength(2);
    expect(within(group).getByRole('radio', { name: 'Matematyka' })).toBe(radios[0]);
    expect(within(group).getByRole('radio', { name: 'Fizyka' })).toBe(radios[1]);
    expect(radios[0]?.checked).toBe(true);
    expect(radios[1]?.checked).toBe(false);
  });

  it('T21-T2: starts a session for the subject chosen by radio', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const physicsRadio = await within(timerRegion).findByRole('radio', { name: 'Fizyka' });
    await user.click(physicsRadio);
    await user.click(within(timerRegion).getByRole('button', { name: 'Start' }));

    await within(timerRegion).findByRole('button', { name: 'Stop' });
    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-2');
    expect(active?.endedAt).toBeUndefined();
  });
});
