// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServices, type AppServices } from '../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../storage/index.ts';
import { App } from './App.tsx';
import { routeHref } from './navigation.ts';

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

async function openSubject(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Start sesji' }));
  const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
  await user.click(within(dialog).getByRole('radio', { name }));
  await user.click(within(dialog).getByRole('button', { name: 'Otwórz przedmiot' }));
  await screen.findByRole('heading', { level: 2, name });
}

describe('App navigation and subject view', () => {
  it('T23-L1: renders main regions with Sesja card and omits Twoje przedmioty on home screen', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
      });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    expect(screen.getByRole('region', { name: 'Aktywność' })).toBeTruthy();
    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(screen.getByRole('region', { name: 'Cele tygodniowe' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Podsumowanie' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Twoje przedmioty' })).toBeNull();

    expect(await within(sessionRegion).findByRole('button', { name: 'Start sesji' })).toBeTruthy();
  });

  it('T23-L2: opens Ustawienia from empty Sesja card and restores focus to Dodaj przedmiot on dialog.close()', async () => {
    const { user } = await renderApp();

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(sessionRegion).findByText('Dodaj przedmiot, aby zacząć.')).toBeTruthy();

    const addSubjectButton = within(sessionRegion).getByRole('button', {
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

  it('T23-L3: focuses Start sesji button after adding a subject from empty state and closing Ustawienia', async () => {
    const { user } = await renderApp();

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    const addSubjectButton = await within(sessionRegion).findByRole('button', {
      name: 'Dodaj przedmiot',
    });
    await user.click(addSubjectButton);

    const settingsDialog = screen.getByRole('dialog', {
      name: 'Ustawienia',
    }) as HTMLDialogElement;
    await user.type(within(settingsDialog).getByLabelText('Nazwa'), 'Fizyka');
    await user.click(within(settingsDialog).getByRole('button', { name: 'Dodaj' }));

    const startSessionButton = await within(sessionRegion).findByRole('button', {
      name: 'Start sesji',
    });

    act(() => {
      settingsDialog.close();
    });

    expect(screen.queryByRole('dialog', { name: 'Ustawienia' })).toBeNull();
    expect(document.activeElement).toBe(startSessionButton);
  });

  it('T23-V1: opens subject view, focuses subject heading, and renders Start and back link', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await openSubject(user, 'Matematyka');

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

    await openSubject(user, 'Fizyka');

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-2');
    expect(active?.endedAt).toBeUndefined();
  });

  it('T23-V3: shows running Matematyka session with link and hides Start when opening Fizyka view', async () => {
    window.location.hash = routeHref({ view: 'subject', subjectId: 'id-2' });

    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      await services.timer.start('id-1');
    });

    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(timerRegion).findByText(/Trwa sesja: Matematyka/)).toBeTruthy();
    const goLink = within(timerRegion).getByRole('link', { name: 'Przejdź do Matematyka' });
    expect(goLink.getAttribute('href')).toBe('#/przedmiot/id-1');
    expect(within(timerRegion).queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('T23-V4: keeps session running on return to home and shows Wróć do sesji link in Sesja card', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await openSubject(user, 'Matematyka');

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
    await screen.findByRole('region', { name: 'Aktywność' });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(sessionRegion).findByText('Matematyka')).toBeTruthy();
    const backLink = within(sessionRegion).getByRole('link', { name: 'Wróć do sesji' });
    expect(backLink.getAttribute('href')).toBe('#/przedmiot/id-1');
    expect(screen.queryByRole('complementary', { name: 'Trwająca sesja' })).toBeNull();

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-1');
    expect(active?.endedAt).toBeUndefined();
  });

  it('T23-V5: redirects unknown subject hash to home and replaces location.hash with #/', async () => {
    window.location.hash = '#/przedmiot/nieznany';

    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    expect(await screen.findByRole('region', { name: 'Aktywność' })).toBeTruthy();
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

    await openSubject(user, 'Matematyka');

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

    await openSubject(user, 'Fizyka');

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

    await openSubject(user, 'Matematyka');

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

    expect(await screen.findByRole('region', { name: 'Aktywność' })).toBeTruthy();
    expect(window.location.hash).toBe('#/');
  });

  it('T23-E2: keeps archived subject view accessible while its session runs and redirects after Stop', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.timer.start('id-1');
      await services.subjects.archive('id-1');
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('link', { name: 'Wróć do sesji' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Matematyka' })).toBeTruthy();
    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('region', { name: 'Aktywność' })).toBeTruthy();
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
    await openSubject(user, 'Fizyka');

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
    await screen.findByRole('region', { name: 'Aktywność' });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const thirdDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    expect((within(thirdDialog).getByLabelText('Notatka') as HTMLTextAreaElement).value).toBe(
      'Szkic',
    );
    expect((within(thirdDialog).getByLabelText('Przedmiot') as HTMLSelectElement).value).toBe(
      'id-2',
    );
  });

  it('T25-N1: shows ActiveSessionBar with subject name and link when viewing another subject', async () => {
    window.location.hash = routeHref({ view: 'subject', subjectId: 'id-2' });

    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      await services.timer.start('id-1');
    });

    await screen.findByRole('heading', { level: 2, name: 'Fizyka' });

    const bar = await screen.findByRole('complementary', { name: 'Trwająca sesja' });
    expect(within(bar).getByText('Matematyka')).toBeTruthy();
    const link = within(bar).getByRole('link');
    expect(link.getAttribute('href')).toBe('#/przedmiot/id-1');
  });

  it('T25-N2: hides ActiveSessionBar when viewing the subject with the running session', async () => {
    window.location.hash = routeHref({ view: 'subject', subjectId: 'id-1' });

    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      await services.timer.start('id-1');
    });

    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });
    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await within(timerRegion).findByRole('button', { name: 'Stop' });

    expect(screen.queryByRole('complementary', { name: 'Trwająca sesja' })).toBeNull();
  });
});
