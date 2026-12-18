// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServices, type AppServices } from '../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../storage/index.ts';
import { App } from './App.tsx';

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

describe('App navigation and subject view', () => {
  it('T23-L1: renders main regions with subject links and hides Sesja region on home screen', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
      });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    expect(screen.getByRole('region', { name: 'Aktywność' })).toBeTruthy();
    const subjectsRegion = screen.getByRole('region', { name: 'Twoje przedmioty' });
    expect(screen.getByRole('region', { name: 'Cele tygodniowe' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Podsumowanie' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Sesja' })).toBeNull();

    const mathLink = await within(subjectsRegion).findByRole('link', { name: /^Matematyka/ });
    const physicsLink = within(subjectsRegion).getByRole('link', { name: /^Fizyka/ });
    expect(mathLink.getAttribute('href')).toBe('#/przedmiot/id-1');
    expect(physicsLink.getAttribute('href')).toBe('#/przedmiot/id-2');
    expect(within(subjectsRegion).getAllByRole('link')).toHaveLength(2);
  });

  it('T23-L2: opens Ustawienia from empty subject list and restores focus to Dodaj przedmiot on dialog.close()', async () => {
    const { user } = await renderApp();

    const subjectsRegion = screen.getByRole('region', { name: 'Twoje przedmioty' });
    expect(await within(subjectsRegion).findByText('Dodaj przedmiot, aby zacząć.')).toBeTruthy();

    const addSubjectButton = within(subjectsRegion).getByRole('button', {
      name: 'Dodaj przedmiot',
    });
    await user.click(addSubjectButton);

    const settingsDialog = screen.getByRole('dialog', {
      name: 'Ustawienia',
    }) as HTMLDialogElement;
    expect(settingsDialog).toBeTruthy();

    act(() => {
      settingsDialog.close();
    });

    expect(screen.queryByRole('dialog', { name: 'Ustawienia' })).toBeNull();
    expect(document.activeElement).toBe(addSubjectButton);
  });

  it('T23-L3: focuses first subject link after adding a subject from empty state and closing Ustawienia', async () => {
    const { user } = await renderApp();

    const subjectsRegion = screen.getByRole('region', { name: 'Twoje przedmioty' });
    const addSubjectButton = await within(subjectsRegion).findByRole('button', {
      name: 'Dodaj przedmiot',
    });
    await user.click(addSubjectButton);

    const settingsDialog = screen.getByRole('dialog', {
      name: 'Ustawienia',
    }) as HTMLDialogElement;
    await user.type(within(settingsDialog).getByLabelText('Nazwa'), 'Fizyka');
    await user.click(within(settingsDialog).getByRole('button', { name: 'Dodaj' }));

    await within(subjectsRegion).findByText('Fizyka');

    act(() => {
      settingsDialog.close();
    });

    expect(screen.queryByRole('dialog', { name: 'Ustawienia' })).toBeNull();
    const physicsLink = within(subjectsRegion).getByRole('link', { name: /^Fizyka/ });
    expect(document.activeElement).toBe(physicsLink);
  });

  it('T23-V1: opens subject view on link click, focuses subject heading, and renders Start and back link', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const subjectsRegion = screen.getByRole('region', { name: 'Twoje przedmioty' });
    await user.click(await within(subjectsRegion).findByRole('link', { name: /^Matematyka/ }));

    const heading = await screen.findByRole('heading', { level: 2, name: 'Matematyka' });
    await waitFor(() => expect(document.activeElement).toBe(heading));

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(timerRegion).findByRole('button', { name: 'Start' })).toBeTruthy();

    const backLink = screen.getByRole('link', { name: '‹ Przedmioty' });
    expect(backLink.getAttribute('href')).toBe('#/');
  });

  it('T23-V2: starts a session for Fizyka from Fizyka view and stores active session with its subjectId', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    await user.click(await screen.findByRole('link', { name: /^Fizyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-2');
    expect(active?.endedAt).toBeUndefined();
  });

  it('T23-V3: shows running Matematyka session with link and hides Start when opening Fizyka view', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      await services.timer.start('id-1');
    });

    await user.click(await screen.findByRole('link', { name: /^Fizyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(timerRegion).findByText(/Trwa sesja: Matematyka/)).toBeTruthy();
    const goLink = within(timerRegion).getByRole('link', { name: 'Przejdź do Matematyka' });
    expect(goLink.getAttribute('href')).toBe('#/przedmiot/id-1');
    expect(within(timerRegion).queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('T23-V4: keeps session running on return to home and shows active session bar with Otwórz link', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await user.click(await screen.findByRole('link', { name: /^Matematyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    await screen.findByRole('region', { name: 'Twoje przedmioty' });

    const bar = await screen.findByRole('complementary', { name: 'Trwająca sesja' });
    expect(within(bar).getByText('Matematyka')).toBeTruthy();
    const openLink = within(bar).getByRole('link', { name: 'Otwórz' });
    expect(openLink.getAttribute('href')).toBe('#/przedmiot/id-1');

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-1');
    expect(active?.endedAt).toBeUndefined();
  });

  it('T23-V5: redirects unknown subject hash to home and replaces location.hash with #/', async () => {
    window.location.hash = '#/przedmiot/nieznany';

    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    expect(await screen.findByRole('region', { name: 'Twoje przedmioty' })).toBeTruthy();
    expect(window.location.hash).toBe('#/');
  });

  it('T23-V6: displays Dziś, 7 dni, and Łącznie totals for the opened subject', async () => {
    const { user } = await renderApp(async ({ repos, services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      const now = getClock();
      await repos.sessions.save({
        id: 's-today',
        subjectId: 'id-1',
        startedAt: now - 2 * HOUR,
        endedAt: now - 2 * HOUR + 45 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
      await repos.sessions.save({
        id: 's-yesterday',
        subjectId: 'id-1',
        startedAt: now - DAY - 2 * HOUR,
        endedAt: now - DAY - 2 * HOUR + 30 * MIN,
        pausedMs: 0,
        source: 'manual',
      });
    });

    await user.click(await screen.findByRole('link', { name: /^Matematyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const stats = await screen.findByText('45 min');
    expect(stats).toBeTruthy();

    expect(screen.getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent).toBe(
      '45 min',
    );
    expect(screen.getByText('7 dni', { selector: 'dt' }).nextElementSibling?.textContent).toBe(
      '1 h 15 min',
    );
    expect(screen.getByText('Łącznie', { selector: 'dt' }).nextElementSibling?.textContent).toBe(
      '1 h 15 min',
    );
  });

  it('T23-V7: preselects current subject in Dodaj dialog when opened from subject view', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    await user.click(await screen.findByRole('link', { name: /^Fizyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const addDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    const subjectSelect = (await within(addDialog).findByLabelText(
      'Przedmiot',
    )) as HTMLSelectElement;

    expect(subjectSelect.value).toBe('id-2');
  });

  it('T23-E1: redirects to home after archiving the currently viewed subject in Ustawienia', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await user.click(await screen.findByRole('link', { name: /^Matematyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
    const settingsDialog = screen.getByRole('dialog', {
      name: 'Ustawienia',
    }) as HTMLDialogElement;
    await user.click(
      await within(settingsDialog).findByRole('button', { name: 'Archiwizuj: Matematyka' }),
    );

    act(() => {
      settingsDialog.close();
    });

    expect(await screen.findByRole('region', { name: 'Twoje przedmioty' })).toBeTruthy();
    expect(window.location.hash).toBe('#/');
  });

  it('T23-E2: keeps archived subject view accessible while its session runs and redirects after Stop', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.timer.start('id-1');
      await services.subjects.archive('id-1');
    });

    const subjectsRegion = screen.getByRole('region', { name: 'Twoje przedmioty' });
    expect(within(subjectsRegion).queryByRole('link', { name: /^Matematyka/ })).toBeNull();

    const bar = await screen.findByRole('complementary', { name: 'Trwająca sesja' });
    await user.click(within(bar).getByRole('link', { name: 'Otwórz' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Matematyka' })).toBeTruthy();
    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('region', { name: 'Twoje przedmioty' })).toBeTruthy();
    expect(window.location.hash).toBe('#/');
  });

  it('T23-E3: updates default subject in Dodaj dialog when untouched across views but keeps edited draft', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    // Open on home without editing, then close
    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const firstDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' }) as HTMLDialogElement;
    expect(
      ((await within(firstDialog).findByLabelText('Przedmiot')) as HTMLSelectElement).value,
    ).toBe('id-1');
    act(() => {
      firstDialog.close();
    });

    // Switch to Fizyka and reopen untouched dialog -> should default to Fizyka
    await user.click(await screen.findByRole('link', { name: /^Fizyka/ }));
    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const secondDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' }) as HTMLDialogElement;
    expect(
      ((await within(secondDialog).findByLabelText('Przedmiot')) as HTMLSelectElement).value,
    ).toBe('id-2');

    // Type draft and close without canceling, navigate home -> draft and selected subject stay
    await user.type(within(secondDialog).getByLabelText('Notatka'), 'Szkic');
    act(() => {
      secondDialog.close();
    });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    await screen.findByRole('region', { name: 'Twoje przedmioty' });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const thirdDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    expect((within(thirdDialog).getByLabelText('Notatka') as HTMLTextAreaElement).value).toBe(
      'Szkic',
    );
    expect((within(thirdDialog).getByLabelText('Przedmiot') as HTMLSelectElement).value).toBe(
      'id-2',
    );
  });
});
