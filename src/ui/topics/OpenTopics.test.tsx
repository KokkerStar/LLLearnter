// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';

const MIN = 60 * 1000;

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

async function seedSubjectsAndTopics(ctx: { repos: Repositories; services: AppServices }) {
  const math = await ctx.services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
  const physics = await ctx.services.subjects.create({ name: 'Fizyka', color: '#10b981' });
  if (!math.ok || !physics.ok) return;

  const s1Start = Date.UTC(2026, 5, 10, 10, 0);
  const s2Start = Date.UTC(2026, 5, 12, 10, 0);
  const s3Start = Date.UTC(2026, 5, 13, 10, 0);
  const s4Start = Date.UTC(2026, 5, 11, 10, 0);

  await ctx.repos.sessions.save({
    id: 'ses-x',
    subjectId: math.subject.id,
    startedAt: s1Start,
    endedAt: s1Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'x',
  });
  await ctx.repos.sessions.save({
    id: 'ses-y',
    subjectId: math.subject.id,
    startedAt: s2Start,
    endedAt: s2Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'y',
  });
  await ctx.repos.sessions.save({
    id: 'ses-empty',
    subjectId: math.subject.id,
    startedAt: s3Start,
    endedAt: s3Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
  });
  await ctx.repos.sessions.save({
    id: 'ses-z',
    subjectId: physics.subject.id,
    startedAt: s4Start,
    endedAt: s4Start + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    note: 'z',
  });
}

async function openSubject(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Start sesji' }));
  const dialog = await screen.findByRole('dialog', { name: 'Start sesji' });
  await user.click(within(dialog).getByRole('radio', { name }));
  await user.click(within(dialog).getByRole('button', { name: 'Otwórz przedmiot' }));
  await screen.findByRole('heading', { level: 2, name });
}

async function switchSubject(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('link', { name: '‹ Przedmioty' }));
  await openSubject(user, name);
}

describe('OpenTopics', () => {
  it('Z1: displays open topics for selected subject ordered newest first with formatted dates', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const list = await within(topicsRegion).findByRole('list', {
      name: 'Zagadnienia do powtórki',
    });

    const checkboxes = within(list).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(within(list).getByRole('checkbox', { name: 'y' })).toBe(checkboxes[0]);
    expect(within(list).getByRole('checkbox', { name: 'x' })).toBe(checkboxes[1]);
    expect(within(list).getByText('12.06.2026')).toBeTruthy();
    expect(within(list).getByText('10.06.2026')).toBeTruthy();
  });

  it('Z2: removes topic from list without reload when marked done', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const checkboxY = await within(topicsRegion).findByRole('checkbox', { name: 'y' });

    await user.click(checkboxY);

    await waitFor(() => {
      expect(within(topicsRegion).queryByRole('checkbox', { name: 'y' })).toBeNull();
    });
    expect(within(topicsRegion).getByRole('checkbox', { name: 'x' })).toBeTruthy();
  });

  it('Z3: updates open topics list when switching selected subject in TimerPanel', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await within(topicsRegion).findByRole('checkbox', { name: 'y' });

    await switchSubject(user, 'Fizyka');

    const nextTopicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(nextTopicsRegion).findByRole('checkbox', { name: 'z' })).toBeTruthy();
    expect(within(nextTopicsRegion).queryByRole('checkbox', { name: 'y' })).toBeNull();
  });

  it('Z4: renders empty state message when selected subject has no open topics', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByText('Brak zagadnień do powtórki.')).toBeTruthy();
  });

  it('Z6: shows load error alert inside Do powtórki when listAll rejects', async () => {
    const { user } = await renderApp(async ({ repos, services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(new Error('db'));
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const alert = await within(topicsRegion).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się wczytać zagadnień.');
  });

  it('X1: adds a new subject topic to top of list with current local date and clears input', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await within(topicsRegion).findByRole('checkbox', { name: 'y' });

    const form = within(topicsRegion).getByRole('form', { name: 'Nowe zagadnienie' });
    const input = within(form).getByLabelText('Nowe zagadnienie') as HTMLInputElement;
    await user.type(input, 'całki');
    await user.click(within(form).getByRole('button', { name: 'Dodaj' }));

    const list = within(topicsRegion).getByRole('list', { name: 'Zagadnienia do powtórki' });
    const addedCheckbox = await within(list).findByRole('checkbox', { name: 'całki' });
    const checkboxes = within(list).getAllByRole('checkbox');
    expect(checkboxes[0]).toBe(addedCheckbox);
    expect(within(list).getByText('14.06.2026')).toBeTruthy();
    expect(input.value).toBe('');
  });

  it('X2: shows validation alert when submitting empty topic without saving', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const form = within(topicsRegion).getByRole('form', { name: 'Nowe zagadnienie' });

    await user.click(within(form).getByRole('button', { name: 'Dodaj' }));

    const alert = await within(topicsRegion).findByRole('alert');
    expect(alert.textContent).toBe('Wpisz zagadnienie.');
    expect(await repos.topics.listAll()).toEqual([]);
  });

  it('X3: shows undo status after checking a subject topic and restores it on Cofnij', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const form = within(topicsRegion).getByRole('form', { name: 'Nowe zagadnienie' });
    await user.type(within(form).getByLabelText('Nowe zagadnienie'), 'całki');
    await user.click(within(form).getByRole('button', { name: 'Dodaj' }));

    const checkbox = await within(topicsRegion).findByRole('checkbox', { name: 'całki' });
    await user.click(checkbox);

    await waitFor(() => {
      expect(within(topicsRegion).queryByRole('checkbox', { name: 'całki' })).toBeNull();
    });

    const status = await within(topicsRegion).findByRole('status');
    expect(status.textContent).toBe('Opanowane: całki');

    await user.click(within(topicsRegion).getByRole('button', { name: 'Cofnij' }));

    expect(await within(topicsRegion).findByRole('checkbox', { name: 'całki' })).toBeTruthy();
    expect(within(topicsRegion).queryByRole('status')).toBeNull();
  });

  it('X4: restores session note topic on Cofnij and unchecks Opanowane in session history', async () => {
    const { user } = await renderApp(seedSubjectsAndTopics);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });

    const checkboxX = await within(topicsRegion).findByRole('checkbox', { name: 'x' });
    await user.click(checkboxX);

    const status = await within(topicsRegion).findByRole('status');
    expect(status.textContent).toBe('Opanowane: x');

    await user.click(within(topicsRegion).getByRole('button', { name: 'Cofnij' }));

    expect(await within(topicsRegion).findByRole('checkbox', { name: 'x' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    await waitFor(() => {
      const historyCheckbox = within(historyRegion).getByRole('checkbox', {
        name: 'Opanowane: x',
      }) as HTMLInputElement;
      expect(historyCheckbox.checked).toBe(false);
    });
  });

  it('X5: hides subject A topics when switching selected subject to B', async () => {
    const { user } = await renderApp(async ({ services }) => {
      const math = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      await services.subjects.create({ name: 'Fizyka', color: '#10b981' });
      if (math.ok) {
        await services.topics.add(math.subject.id, 't');
      }
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByRole('checkbox', { name: 't' })).toBeTruthy();

    await switchSubject(user, 'Fizyka');

    const nextTopicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await waitFor(() => {
      expect(within(nextTopicsRegion).queryByRole('checkbox', { name: 't' })).toBeNull();
    });
    expect(await within(nextTopicsRegion).findByText('Brak zagadnień do powtórki.')).toBeTruthy();
  });

  it('X6: shows save error alert and keeps typed text when repos.topics.save rejects on Dodaj', async () => {
    const { repos, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await within(topicsRegion).findByText('Brak zagadnień do powtórki.');

    vi.spyOn(repos.topics, 'save').mockRejectedValue(new Error('db'));

    const form = within(topicsRegion).getByRole('form', { name: 'Nowe zagadnienie' });
    const input = within(form).getByLabelText('Nowe zagadnienie') as HTMLInputElement;
    await user.type(input, 'granice');
    await user.click(within(form).getByRole('button', { name: 'Dodaj' }));

    const alert = await within(topicsRegion).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się zapisać zmian.');
    expect(input.value).toBe('granice');
  });

  async function seedEditableTopic(ctx: { repos: Repositories; services: AppServices }) {
    const math = await ctx.services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    await ctx.services.subjects.create({ name: 'Fizyka', color: '#10b981' });
    if (!math.ok) return;

    await ctx.repos.topics.save({
      id: 'top-1',
      subjectId: math.subject.id,
      text: 'całki',
      createdAt: Date.UTC(2026, 5, 11, 8, 0),
    });

    const start = Date.UTC(2026, 5, 10, 10, 0);
    await ctx.repos.sessions.save({
      id: 'ses-x',
      subjectId: math.subject.id,
      startedAt: start,
      endedAt: start + 30 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'x',
    });
  }

  it('Y1: opens inline edit form with prefilled focused input on Edytuj', async () => {
    const { user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    const editBtn = await within(topicsRegion).findByRole('button', { name: 'Edytuj: całki' });

    await user.click(editBtn);

    const form = within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' });
    const input = within(form).getByLabelText('Treść zagadnienia') as HTMLInputElement;
    expect(input.value).toBe('całki');
    expect(document.activeElement).toBe(input);
  });

  it('Y2: saves updated topic text on Enter, closes form, and persists to repository', async () => {
    const { repos, user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await user.click(await within(topicsRegion).findByRole('button', { name: 'Edytuj: całki' }));

    const form = within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' });
    const input = within(form).getByLabelText('Treść zagadnienia');
    await user.clear(input);
    await user.type(input, 'pochodne{Enter}');

    expect(await within(topicsRegion).findByRole('checkbox', { name: 'pochodne' })).toBeTruthy();
    expect(within(topicsRegion).queryByRole('form', { name: 'Edycja zagadnienia' })).toBeNull();
    expect((await repos.topics.get('top-1'))?.text).toBe('pochodne');
  });

  it('Y3: shows validation error on empty save, keeps form open, and discards edit on Escape', async () => {
    const { repos, user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await user.click(await within(topicsRegion).findByRole('button', { name: 'Edytuj: całki' }));

    const saveSpy = vi.spyOn(repos.topics, 'save');
    const form = within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' });
    const input = within(form).getByLabelText('Treść zagadnienia');
    await user.clear(input);
    await user.click(within(form).getByRole('button', { name: 'Zapisz' }));

    const alert = await within(form).findByRole('alert');
    expect(alert.textContent).toBe('Wpisz zagadnienie.');
    expect(within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' })).toBeTruthy();

    await user.click(input);
    await user.keyboard('{Escape}');

    expect(within(topicsRegion).queryByRole('form', { name: 'Edycja zagadnienia' })).toBeNull();
    expect(await within(topicsRegion).findByRole('checkbox', { name: 'całki' })).toBeTruthy();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('Y4: removes subject topic immediately with undo status and restores identical topic on Cofnij', async () => {
    const { repos, user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await user.click(await within(topicsRegion).findByRole('button', { name: 'Usuń: całki' }));

    await waitFor(() => {
      expect(within(topicsRegion).queryByRole('checkbox', { name: 'całki' })).toBeNull();
    });

    const status = await within(topicsRegion).findByRole('status');
    expect(status.textContent).toBe('Usunięto: całki');

    await user.click(within(topicsRegion).getByRole('button', { name: 'Cofnij' }));

    expect(await within(topicsRegion).findByRole('checkbox', { name: 'całki' })).toBeTruthy();
    expect(within(topicsRegion).getByText('11.06.2026')).toBeTruthy();
    expect(within(topicsRegion).queryByRole('status')).toBeNull();
    const restored = await repos.topics.get('top-1');
    expect(restored).toEqual({
      id: 'top-1',
      subjectId: 'id-1',
      text: 'całki',
      createdAt: Date.UTC(2026, 5, 11, 8, 0),
    });
    expect(restored && 'doneAt' in restored).toBe(false);
  });

  it('Y5: does not render Edytuj or Usuń buttons for session note topics', async () => {
    const { user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    expect(await within(topicsRegion).findByRole('checkbox', { name: 'x' })).toBeTruthy();
    expect(within(topicsRegion).queryByRole('button', { name: 'Edytuj: x' })).toBeNull();
    expect(within(topicsRegion).queryByRole('button', { name: 'Usuń: x' })).toBeNull();
  });

  it('Y6: shows save error and keeps draft on save rejection, and keeps item on delete rejection', async () => {
    const { repos, user } = await renderApp(seedEditableTopic);
    await openSubject(user, 'Matematyka');

    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await within(topicsRegion).findByRole('checkbox', { name: 'całki' });

    vi.spyOn(repos.topics, 'save').mockRejectedValue(new Error('db-save'));
    vi.spyOn(repos.topics, 'delete').mockRejectedValue(new Error('db-delete'));

    await user.click(within(topicsRegion).getByRole('button', { name: 'Edytuj: całki' }));
    const form = within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' });
    const input = within(form).getByLabelText('Treść zagadnienia') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, 'pochodne');
    await user.click(within(form).getByRole('button', { name: 'Zapisz' }));

    const editAlert = await within(form).findByRole('alert');
    expect(editAlert.textContent).toBe('Nie udało się zapisać zmian.');
    expect(input.value).toBe('pochodne');

    await user.click(within(form).getByRole('button', { name: 'Anuluj' }));
    await user.click(within(topicsRegion).getByRole('button', { name: 'Usuń: całki' }));

    const deleteAlert = await within(topicsRegion).findByRole('alert');
    expect(deleteAlert.textContent).toBe('Nie udało się zapisać zmian.');
    expect(within(topicsRegion).getByRole('checkbox', { name: 'całki' })).toBeTruthy();
  });

  it('T18-C1: disables delete buttons and checkboxes for all items while saving topic edit and re-enables them after completion', async () => {
    let releaseUpdate: (() => void) | undefined;
    const updateGate = new Promise<void>((resolve) => {
      releaseUpdate = resolve;
    });

    const { user } = await renderApp(async ({ repos, services }) => {
      const math = await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      if (!math.ok) return;

      await repos.topics.save({
        id: 'top-1',
        subjectId: math.subject.id,
        text: 'całki',
        createdAt: Date.UTC(2026, 5, 11, 8, 0),
      });
      await repos.topics.save({
        id: 'top-2',
        subjectId: math.subject.id,
        text: 'pochodne',
        createdAt: Date.UTC(2026, 5, 12, 8, 0),
      });

      const originalUpdateText = services.topics.updateText.bind(services.topics);
      vi.spyOn(services.topics, 'updateText').mockImplementation((topicId, text) =>
        updateGate.then(() => originalUpdateText(topicId, text)),
      );
    });

    await openSubject(user, 'Matematyka');
    const topicsRegion = await screen.findByRole('region', { name: 'Do powtórki' });
    await user.click(await within(topicsRegion).findByRole('button', { name: 'Edytuj: całki' }));

    const form = within(topicsRegion).getByRole('form', { name: 'Edycja zagadnienia' });
    await user.click(within(form).getByRole('button', { name: 'Zapisz' }));

    const deleteOther = within(topicsRegion).getByRole('button', {
      name: 'Usuń: pochodne',
    }) as HTMLButtonElement;
    const checkboxOther = within(topicsRegion).getByRole('checkbox', {
      name: 'pochodne',
    }) as HTMLInputElement;
    const editOther = within(topicsRegion).getByRole('button', {
      name: 'Edytuj: pochodne',
    }) as HTMLButtonElement;

    expect(deleteOther.disabled).toBe(true);
    expect(checkboxOther.disabled).toBe(true);
    expect(editOther.disabled).toBe(true);

    releaseUpdate?.();

    await waitFor(() => {
      expect(within(topicsRegion).queryByRole('form', { name: 'Edycja zagadnienia' })).toBeNull();
    });

    expect(
      (within(topicsRegion).getByRole('button', { name: 'Usuń: pochodne' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    expect(
      (within(topicsRegion).getByRole('checkbox', { name: 'pochodne' }) as HTMLInputElement)
        .disabled,
    ).toBe(false);
    expect(
      (within(topicsRegion).getByRole('button', { name: 'Edytuj: pochodne' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});
