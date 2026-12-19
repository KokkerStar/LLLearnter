// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../app/index.ts';
import { createMemoryRepositories, type Repositories } from '../storage/index.ts';
import { App } from './App.tsx';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from './format.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

afterEach(() => {
  cleanup();
  window.location.hash = '';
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

describe('App dialogs', () => {
  it('T20-A1: renders Dodaj sesję and Historia header buttons and hides history region and add form initially', async () => {
    const { user } = await renderApp();

    const addButton = screen.getByRole('button', { name: 'Dodaj sesję' });
    const historyButton = screen.getByRole('button', { name: 'Historia' });

    expect(addButton.textContent).toBe('Dodaj');
    expect(addButton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(historyButton.getAttribute('aria-haspopup')).toBe('dialog');

    expect(screen.queryByRole('region', { name: 'Historia sesji' })).toBeNull();
    expect(screen.queryByRole('form', { name: 'Dodaj sesję ręcznie' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
    const settingsDialog = screen.getByRole('dialog', { name: 'Ustawienia' });
    expect(within(settingsDialog).getByRole('button', { name: 'Dodaj' })).toBeTruthy();
  });

  it('T20-A2: adds a manual session via Dodaj dialog, closes it, shows status, and displays session in Historia', async () => {
    const { repos, getClock, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));

    const addDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    const startValue = toDateTimeLocalValue(getClock() - 2 * HOUR);
    const endValue = toDateTimeLocalValue(getClock() - 30 * MIN);

    fireEvent.change(within(addDialog).getByLabelText('Początek'), {
      target: { value: startValue },
    });
    fireEvent.change(within(addDialog).getByLabelText('Koniec'), {
      target: { value: endValue },
    });
    await user.type(within(addDialog).getByLabelText('Notatka'), 'Macierze');
    await user.click(within(addDialog).getByRole('button', { name: 'Zapisz' }));

    expect(screen.queryByRole('dialog', { name: 'Dodaj sesję' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Dodano sesję.');

    const saved = await repos.sessions.listAll();
    expect(saved).toEqual([
      {
        id: 'id-2',
        subjectId: 'id-1',
        startedAt: fromDateTimeLocalValue(startValue),
        endedAt: fromDateTimeLocalValue(endValue),
        pausedMs: 0,
        source: 'manual',
        note: 'Macierze',
      },
    ]);

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    expect(await within(historyRegion).findByText('1:30:00')).toBeTruthy();
    expect(within(historyRegion).getByText('ręczna')).toBeTruthy();
    expect(within(historyRegion).getByText('Macierze')).toBeTruthy();
  });

  it('T20-A3: preserves draft note on dialog.close() and clears it on Anuluj', async () => {
    const { user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const addDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' }) as HTMLDialogElement;
    const noteInput = within(addDialog).getByLabelText('Notatka') as HTMLTextAreaElement;
    await user.type(noteInput, 'Szkic notatki');

    act(() => {
      addDialog.close();
    });
    expect(screen.queryByRole('dialog', { name: 'Dodaj sesję' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const reopenedDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    expect((within(reopenedDialog).getByLabelText('Notatka') as HTMLTextAreaElement).value).toBe(
      'Szkic notatki',
    );

    await user.click(within(reopenedDialog).getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog', { name: 'Dodaj sesję' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const freshDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });
    expect((within(freshDialog).getByLabelText('Notatka') as HTMLTextAreaElement).value).toBe('');
  });

  it('T20-A4: shows save error alert in Dodaj dialog, keeps dialog open, and preserves field values when sessions.add rejects', async () => {
    const { services, user } = await renderApp(async ({ services: appServices }) => {
      await appServices.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    vi.spyOn(services.sessions, 'add').mockRejectedValue(new Error('x'));

    await user.click(screen.getByRole('button', { name: 'Dodaj sesję' }));
    const addDialog = screen.getByRole('dialog', { name: 'Dodaj sesję' });

    const noteInput = within(addDialog).getByLabelText('Notatka') as HTMLTextAreaElement;
    await user.type(noteInput, 'Ważna notatka');
    await user.click(within(addDialog).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(addDialog).findByText('Nie udało się zapisać zmian. Spróbuj ponownie.'),
    ).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Dodaj sesję' })).toBe(addDialog);
    expect(noteInput.value).toBe('Ważna notatka');
  });

  it('T20-A5: returns focus to Historia button on native dialog.close()', async () => {
    const { user } = await renderApp();

    const historyButton = screen.getByRole('button', { name: 'Historia' });
    await user.click(historyButton);

    const historyDialog = screen.getByRole('dialog', {
      name: 'Historia sesji',
    }) as HTMLDialogElement;

    act(() => {
      historyDialog.close();
    });

    expect(document.activeElement).toBe(historyButton);
  });

  it('T20-A6: keeps timer ticking while Historia is open and shows stopped session when Historia reopens', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    const { advance, user } = await renderApp(async ({ services }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
    });

    await user.click(await screen.findByRole('button', { name: 'Start sesji' }));
    const startDialog = await screen.findByRole('dialog', { name: 'Start sesji' });
    await user.click(within(startDialog).getByRole('radio', { name: 'Matematyka' }));
    await user.click(within(startDialog).getByRole('button', { name: 'Otwórz przedmiot' }));
    await screen.findByRole('heading', { level: 2, name: 'Matematyka' });

    const timerRegion = screen.getByRole('region', { name: 'Sesja' });
    await user.click(await within(timerRegion).findByRole('button', { name: 'Start' }));
    expect(await within(timerRegion).findByText('0:00:00')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyDialog = screen.getByRole('dialog', {
      name: 'Historia sesji',
    }) as HTMLDialogElement;

    advance(3_000);
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(within(screen.getByRole('region', { name: 'Sesja' })).getByText('0:00:03')).toBeTruthy();

    act(() => {
      historyDialog.close();
    });

    advance(45 * MIN - 3_000);
    await user.click(within(timerRegion).getByRole('button', { name: 'Stop' }));
    await within(timerRegion).findByRole('button', { name: 'Start' });

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });
    expect(await within(historyRegion).findByText('0:45:00')).toBeTruthy();
  });

  it('T20-A7: preserves inline edit form state in Historia across closing and reopening the dialog', async () => {
    let startedAt = 0;
    const { user } = await renderApp(async ({ services, getClock: now }) => {
      await services.subjects.create({ name: 'Matematyka', color: '#3b82f6' });
      startedAt = now() - 2 * HOUR;
      await services.sessions.add({
        subjectId: 'id-1',
        startedAt,
        endedAt: now() - HOUR,
        note: 'Stara',
      });
    });

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const historyRegion = screen.getByRole('region', { name: 'Historia sesji' });

    await user.click(
      await within(historyRegion).findByRole('button', {
        name: `Edytuj sesję z ${formatDateTime(startedAt)}`,
      }),
    );

    const noteInput = within(historyRegion).getByLabelText('Notatka') as HTMLTextAreaElement;
    await user.clear(noteInput);
    await user.type(noteInput, 'Zmieniona');

    const historyDialog = screen.getByRole('dialog', { name: 'Historia sesji' });
    await user.click(within(historyDialog).getByRole('button', { name: 'Zamknij' }));
    expect(screen.queryByRole('dialog', { name: 'Historia sesji' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Historia' }));
    const reopenedHistory = screen.getByRole('region', { name: 'Historia sesji' });
    expect((within(reopenedHistory).getByLabelText('Notatka') as HTMLTextAreaElement).value).toBe(
      'Zmieniona',
    );
  });
});
