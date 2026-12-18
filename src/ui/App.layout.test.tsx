// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServices, type AppServices } from '../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../storage/index.ts';
import { App } from './App.tsx';

afterEach(cleanup);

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

describe('App layout and settings dialog', () => {
  it('T21-L1: renders main regions in order, hides Przedmioty and Dane initially, and shows header actions', async () => {
    await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const activityRegion = screen.getByRole('region', { name: 'Aktywność' });
    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const goalsRegion = screen.getByRole('region', { name: 'Cele tygodniowe' });
    const summaryRegion = screen.getByRole('region', { name: 'Podsumowanie' });

    await within(timerRegion).findByRole('button', { name: 'Start' });

    expect(
      activityRegion.compareDocumentPosition(timerRegion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(
      timerRegion.compareDocumentPosition(goalsRegion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(
      goalsRegion.compareDocumentPosition(summaryRegion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);

    expect(screen.queryByRole('region', { name: 'Przedmioty' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Dane' })).toBeNull();

    expect(screen.getByRole('button', { name: 'Dodaj sesję' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Historia' })).toBeTruthy();
    const settingsButton = screen.getByRole('button', { name: 'Ustawienia' });
    expect(settingsButton).toBeTruthy();
    expect(settingsButton.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('T21-L2: opens Ustawienia dialog with Przedmioty and Dane, focuses Nazwa, and restores focus on close', async () => {
    const { user } = await renderApp();

    const settingsButton = screen.getByRole('button', { name: 'Ustawienia' });
    await user.click(settingsButton);

    const dialog = screen.getByRole('dialog', { name: 'Ustawienia' }) as HTMLDialogElement;
    const subjectsRegion = within(dialog).getByRole('region', { name: 'Przedmioty' });
    expect(within(dialog).getByRole('region', { name: 'Dane' })).toBeTruthy();

    const nameInput = within(subjectsRegion).getByLabelText('Nazwa');
    expect(document.activeElement).toBe(nameInput);

    act(() => {
      dialog.close();
    });

    expect(screen.queryByRole('dialog', { name: 'Ustawienia' })).toBeNull();
    expect(document.activeElement).toBe(settingsButton);
  });

  it('T21-L3: opens Ustawienia from Dodaj przedmiot in Sesja and selects added subject radio after closing', async () => {
    const { user } = await renderApp();

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    const addSubjectButton = await within(timerRegion).findByRole('button', {
      name: 'Dodaj przedmiot',
    });
    await user.click(addSubjectButton);

    const settingsDialog = screen.getByRole('dialog', { name: 'Ustawienia' }) as HTMLDialogElement;
    const subjectsRegion = within(settingsDialog).getByRole('region', { name: 'Przedmioty' });
    const nameInput = within(subjectsRegion).getByLabelText('Nazwa');
    expect(document.activeElement).toBe(nameInput);

    await user.type(nameInput, 'Fizyka');
    await user.click(within(subjectsRegion).getByRole('button', { name: 'Dodaj' }));
    await within(subjectsRegion).findByText('Fizyka');

    act(() => {
      settingsDialog.close();
    });
    expect(screen.queryByRole('dialog', { name: 'Ustawienia' })).toBeNull();

    const physicsRadio = (await within(timerRegion).findByRole('radio', {
      name: 'Fizyka',
    })) as HTMLInputElement;
    expect(physicsRadio.checked).toBe(true);
  });
});
