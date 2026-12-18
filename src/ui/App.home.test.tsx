// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../storage/index.ts';
import { App } from './App.tsx';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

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
  const clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });

  const getClock = () => clock;

  if (seed) {
    await seed({ repos, services, getClock });
  }

  render(<App services={services} />);

  return {
    repos,
    services,
    getClock,
    user: userEvent.setup(),
  };
}

describe('Home StartSessionCard', () => {
  it('T24-S1: preselects and focuses the subject of the most recent session in Start sesji dialog', async () => {
    const { user } = await renderApp(async ({ services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      const now = getClock();
      await services.sessions.add({
        subjectId: 'id-1',
        startedAt: now - 4 * HOUR,
        endedAt: now - 3 * HOUR,
      });
      await services.sessions.add({
        subjectId: 'id-2',
        startedAt: now - 2 * HOUR,
        endedAt: now - HOUR,
      });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    const startButton = await within(sessionRegion).findByRole('button', { name: 'Start sesji' });
    expect(startButton.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(startButton);

    const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    const physicsRadio = within(dialog).getByRole('radio', { name: 'Fizyka' }) as HTMLInputElement;
    expect(physicsRadio.checked).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(physicsRadio));
  });

  it('T24-S2: starts session for selected subject, closes dialog, and opens its view with Stop', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Start sesji' }));

    const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(dialog).getByRole('radio', { name: 'Matematyka' }));
    await user.click(within(dialog).getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Start sesji' })).toBeNull());
    expect(window.location.hash).toBe('#/przedmiot/id-1');

    const active = await repos.sessions.getActive();
    expect(active?.subjectId).toBe('id-1');
    expect(active?.endedAt).toBeUndefined();

    const timerRegion = await screen.findByRole('region', { name: 'Sesja' });
    expect(await within(timerRegion).findByRole('button', { name: 'Stop' })).toBeTruthy();
  });

  it('T24-S3: shows active session card with Wróć do sesji and hides Start sesji and ActiveSessionBar on home', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.timer.start('id-1');
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(await within(sessionRegion).findByText('Matematyka')).toBeTruthy();
    const backLink = within(sessionRegion).getByRole('link', { name: 'Wróć do sesji' });
    expect(backLink.getAttribute('href')).toBe('#/przedmiot/id-1');
    expect(within(sessionRegion).queryByRole('button', { name: 'Start sesji' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Trwająca sesja' })).toBeNull();
  });

  it('T24-S4: opens subject view without starting a session on Otwórz przedmiot', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Start sesji' }));

    const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(dialog).getByRole('radio', { name: 'Fizyka' }));
    await user.click(within(dialog).getByRole('button', { name: 'Otwórz przedmiot' }));

    await waitFor(() => expect(window.location.hash).toBe('#/przedmiot/id-2'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Fizyka' })).toBeTruthy();
    expect(await repos.sessions.getActive()).toBeUndefined();
  });

  it('T24-S5: shows alert and keeps dialog open without navigating when timer.start returns activeExists', async () => {
    const { services, user } = await renderApp(async ({ services: svc }) => {
      await svc.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    vi.spyOn(services.timer, 'start').mockResolvedValue({ ok: false, error: 'activeExists' });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Start sesji' }));

    const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(dialog).getByRole('button', { name: 'Start' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się rozpocząć sesji.');
    expect(screen.getByRole('dialog', { name: 'Start sesji' })).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('T24-S6: falls back to the first active subject when the most recent session belongs to an archived subject', async () => {
    const { user } = await renderApp(async ({ services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      await services.subjects.create({ name: 'Chemia', color: '#f59e0b' });
      const now = getClock();
      await services.sessions.add({
        subjectId: 'id-2',
        startedAt: now - 2 * HOUR,
        endedAt: now - HOUR,
      });
      await services.subjects.archive('id-2');
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Start sesji' }));

    const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    const mathRadio = within(dialog).getByRole('radio', { name: 'Matematyka' }) as HTMLInputElement;
    expect(mathRadio.checked).toBe(true);
    expect(within(dialog).queryByRole('radio', { name: 'Fizyka' })).toBeNull();
  });
});
