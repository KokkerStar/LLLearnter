// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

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

describe('QuickTopicDialog', () => {
  it('T28-Q1: opens Nowa notatka dialog with recent session subject selected and focuses Treść', async () => {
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
    const addButton = await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' });
    expect(addButton.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(addButton);

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    const physicsRadio = within(dialog).getByRole('radio', { name: 'Fizyka' }) as HTMLInputElement;
    expect(physicsRadio.checked).toBe(true);

    const textarea = within(dialog).getByLabelText('Treść');
    await waitFor(() => expect(document.activeElement).toBe(textarea));
  });

  it('T28-Q2: saves topic for selected subject, shows status, and keeps no active session or hash change', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' }));

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    await user.click(within(dialog).getByRole('radio', { name: 'Matematyka' }));
    await user.type(within(dialog).getByLabelText('Treść'), 'Całki');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nowa notatka' })).toBeNull());

    const storedTopics = await repos.topics.listAll();
    expect(storedTopics).toHaveLength(1);
    expect(storedTopics[0]?.text).toBe('Całki');
    expect(storedTopics[0]?.subjectId).toBe('id-1');

    const status = within(sessionRegion).getByRole('status');
    expect(status.textContent).toBe('Zapisano notatkę: Matematyka.');
    expect(await repos.sessions.getActive()).toBeUndefined();
    expect(window.location.hash).toBe('');
  });

  it('T28-Q3: shows field error for whitespace-only text and keeps dialog open without saving', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' }));

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    await user.type(within(dialog).getByLabelText('Treść'), '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe('Wpisz treść notatki.');
    expect(screen.getByRole('dialog', { name: 'Nowa notatka' })).toBeTruthy();
    expect(await repos.topics.listAll()).toHaveLength(0);
  });

  it('T28-Q4: shows alert and preserves text when topics.add returns subjectUnavailable', async () => {
    const { services, user } = await renderApp(async ({ services: svc }) => {
      await svc.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    vi.spyOn(services.topics, 'add').mockResolvedValue({
      ok: false,
      error: 'subjectUnavailable',
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' }));

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    const textarea = within(dialog).getByLabelText('Treść') as HTMLTextAreaElement;
    await user.type(textarea, 'Szeregi');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się zapisać notatki.');
    expect(screen.getByRole('dialog', { name: 'Nowa notatka' })).toBeTruthy();
    expect(textarea.value).toBe('Szeregi');
  });

  it('T28-Q5: preselects active session subject over most recent finished session subject', async () => {
    const { user } = await renderApp(async ({ services, getClock }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      const now = getClock();
      await services.sessions.add({
        subjectId: 'id-2',
        startedAt: now - 2 * HOUR,
        endedAt: now - HOUR,
      });
      await services.timer.start('id-1');
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' }));

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    const mathRadio = within(dialog).getByRole('radio', { name: 'Matematyka' }) as HTMLInputElement;
    expect(mathRadio.checked).toBe(true);
  });

  it('T28-Q6: hides Dodaj notatkę button when there are no active subjects', async () => {
    await renderApp();

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    expect(
      await within(sessionRegion).findByRole('button', { name: 'Dodaj przedmiot' }),
    ).toBeTruthy();
    expect(within(sessionRegion).queryByRole('button', { name: 'Dodaj notatkę' })).toBeNull();
  });

  it('T28-Q7: preserves draft text after Anuluj and reopening the dialog', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    const sessionRegion = screen.getByRole('region', { name: 'Sesja' });
    const addButton = await within(sessionRegion).findByRole('button', { name: 'Dodaj notatkę' });
    await user.click(addButton);

    const dialog = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    await user.type(within(dialog).getByLabelText('Treść'), 'Szkic');
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nowa notatka' })).toBeNull());

    await user.click(addButton);
    const reopened = await screen.findByRole('dialog', { name: 'Nowa notatka' });
    const textarea = within(reopened).getByLabelText('Treść') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Szkic');
  });
});
