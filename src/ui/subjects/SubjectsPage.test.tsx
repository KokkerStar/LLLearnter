// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import { createMemoryRepositories } from '../../storage/index.ts';
import { App } from '../App.tsx';
import { useAppServices } from '../appServices.ts';

afterEach(cleanup);

async function renderApp(seed?: (services: AppServices) => Promise<void>) {
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => 1_000_000,
    newId: () => `id-${++seq}`,
  });

  if (seed) {
    await seed(services);
  }

  render(<App services={services} />);

  return {
    repos,
    services,
    user: userEvent.setup(),
  };
}

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
  return screen.getByRole('dialog', { name: 'Ustawienia' });
}

describe('SubjectsPage', () => {
  it('U1: renders empty state and add form when there are no subjects', async () => {
    const { user } = await renderApp();
    await openSettings(user);

    expect(
      await screen.findByText('Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dodaj' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /archiwum/i })).toBeNull();
  });

  it('U2: adds a subject with name, color, and goal, clears the form, and saves to repo', async () => {
    const { repos, user } = await renderApp();
    await openSettings(user);

    const subjectsRegion = screen.getByRole('region', { name: 'Przedmioty' });
    await within(subjectsRegion).findByText(
      'Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.',
    );

    const nameInput = within(subjectsRegion).getByLabelText('Nazwa') as HTMLInputElement;
    const colorInput = within(subjectsRegion).getByLabelText('Kolor') as HTMLInputElement;
    const goalInput = within(subjectsRegion).getByLabelText(
      'Cel tygodniowy (min)',
    ) as HTMLInputElement;

    await user.type(nameInput, 'Matematyka');
    fireEvent.input(colorInput, { target: { value: '#ff0000' } });
    await user.type(goalInput, '300');
    await user.click(within(subjectsRegion).getByRole('button', { name: 'Dodaj' }));

    expect(await within(subjectsRegion).findByText('Matematyka')).toBeTruthy();
    expect(within(subjectsRegion).getByText('cel: 300 min/tydz.')).toBeTruthy();
    expect(nameInput.value).toBe('');
    expect(goalInput.value).toBe('');

    const saved = await repos.subjects.list();
    expect(saved).toEqual([
      {
        id: 'id-1',
        name: 'Matematyka',
        color: '#ff0000',
        weeklyGoalMinutes: 300,
        createdAt: 1_000_000,
      },
    ]);
  });

  it('U3: shows Polish validation errors for empty and duplicate active names without saving', async () => {
    const { repos, user } = await renderApp(async (services) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSettings(user);

    const subjectsRegion = screen.getByRole('region', { name: 'Przedmioty' });
    await within(subjectsRegion).findByText('Matematyka');

    const nameInput = within(subjectsRegion).getByLabelText('Nazwa');
    await user.click(within(subjectsRegion).getByRole('button', { name: 'Dodaj' }));

    const requiredMsg = await within(subjectsRegion).findByText('Podaj nazwę.');
    expect(nameInput.getAttribute('aria-describedby')).toBe(requiredMsg.id);
    expect(await repos.subjects.list({ includeArchived: true })).toHaveLength(1);

    await user.type(nameInput, 'matematyka');
    await user.click(within(subjectsRegion).getByRole('button', { name: 'Dodaj' }));

    const takenMsg = await within(subjectsRegion).findByText(
      'Masz już aktywny przedmiot o tej nazwie.',
    );
    expect(nameInput.getAttribute('aria-describedby')).toBe(takenMsg.id);
    expect(await repos.subjects.list({ includeArchived: true })).toHaveLength(1);
  });

  it('U4: edits a subject on Save and discards changes on Cancel', async () => {
    const { repos, user } = await renderApp(async (services) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSettings(user);

    const subjectsRegion = screen.getByRole('region', { name: 'Przedmioty' });
    await user.click(
      await within(subjectsRegion).findByRole('button', { name: 'Edytuj: Matematyka' }),
    );

    const editForm = within(subjectsRegion).getByRole('form', {
      name: 'Edytuj przedmiot: Matematyka',
    });
    const editNameInput = within(editForm).getByLabelText('Nazwa');
    await user.clear(editNameInput);
    await user.type(editNameInput, 'Analiza');
    await user.click(within(editForm).getByRole('button', { name: 'Zapisz' }));

    expect(await within(subjectsRegion).findByText('Analiza')).toBeTruthy();
    expect(within(subjectsRegion).queryByText('Matematyka')).toBeNull();
    expect((await repos.subjects.get('id-1'))?.name).toBe('Analiza');

    await user.click(within(subjectsRegion).getByRole('button', { name: 'Edytuj: Analiza' }));

    const secondEditForm = within(subjectsRegion).getByRole('form', {
      name: 'Edytuj przedmiot: Analiza',
    });
    const secondNameInput = within(secondEditForm).getByLabelText('Nazwa');
    await user.clear(secondNameInput);
    await user.type(secondNameInput, 'Anulowana zmiana');
    await user.click(within(secondEditForm).getByRole('button', { name: 'Anuluj' }));

    expect(within(subjectsRegion).getByText('Analiza')).toBeTruthy();
    expect(within(subjectsRegion).queryByText('Anulowana zmiana')).toBeNull();
    expect((await repos.subjects.get('id-1'))?.name).toBe('Analiza');
  });

  it('U5: archives a subject and reveals it when expanding the archive', async () => {
    const { user } = await renderApp(async (services) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSettings(user);

    await user.click(await screen.findByRole('button', { name: 'Archiwizuj: Matematyka' }));

    expect(
      await screen.findByText('Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edytuj: Matematyka' })).toBeNull();

    const toggleButton = screen.getByRole('button', { name: 'Pokaż archiwum (1)' });
    await user.click(toggleButton);

    expect(screen.getByRole('button', { name: 'Ukryj archiwum' })).toBeTruthy();
    expect(screen.getByText('Matematyka')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Przywróć: Matematyka' })).toBeTruthy();
  });

  it('U6: restores an archived subject and shows nameTaken error when an active conflict exists', async () => {
    const { user } = await renderApp(async (services) => {
      await services.subjects.create({ name: 'Fizyka', color: '#3b82f6' });
      await services.subjects.archive('id-1');
      await services.subjects.create({ name: 'Chemia', color: '#10b981' });
      await services.subjects.archive('id-2');
      await services.subjects.create({ name: 'chemia', color: '#ef4444' });
    });
    await openSettings(user);

    await user.click(await screen.findByRole('button', { name: 'Pokaż archiwum (2)' }));
    await user.click(screen.getByRole('button', { name: 'Przywróć: Fizyka' }));

    expect(await screen.findByRole('button', { name: 'Edytuj: Fizyka' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Przywróć: Fizyka' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Przywróć: Chemia' }));

    expect(await screen.findByText('Masz już aktywny przedmiot o tej nazwie.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Przywróć: Chemia' })).toBeTruthy();
  });

  it('U7: throws an Error when useAppServices is called outside AppServicesContext', () => {
    function OutsideConsumer() {
      useAppServices();
      return null;
    }

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => render(<OutsideConsumer />)).toThrow();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('W10: shows save error in subjects page when archiving fails and keeps subject active', async () => {
    const { repos, user } = await renderApp(async (services) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });
    await openSettings(user);

    await screen.findByRole('button', { name: 'Archiwizuj: Matematyka' });
    vi.spyOn(repos.subjects, 'save').mockRejectedValueOnce(new Error('db'));

    await user.click(screen.getByRole('button', { name: 'Archiwizuj: Matematyka' }));

    expect(await screen.findByText('Nie udało się zapisać zmian. Spróbuj ponownie.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edytuj: Matematyka' })).toBeTruthy();
  });
});
