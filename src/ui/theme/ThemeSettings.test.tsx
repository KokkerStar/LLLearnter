// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServices } from '../../app/index.ts';
import { createMemoryRepositories } from '../../storage/index.ts';
import { App } from '../App.tsx';
import { createThemeController, THEME_STORAGE_KEY } from './theme.ts';

function createMemoryStorage(initial?: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

function createFakeMedia(initialMatches: boolean) {
  let matches = initialMatches;
  let listener: ((event: MediaQueryListEvent) => void) | undefined;

  return {
    get matches() {
      return matches;
    },
    addEventListener(_type: string, fn: EventListenerOrEventListenerObject | null): void {
      if (typeof fn === 'function') {
        listener = fn as (event: MediaQueryListEvent) => void;
      }
    },
    emit(nextMatches: boolean) {
      matches = nextMatches;
      listener?.({ matches: nextMatches } as MediaQueryListEvent);
    },
  };
}

function createTestServices() {
  const clock = Date.UTC(2026, 5, 14, 12, 0);
  let seq = 0;
  const repos = createMemoryRepositories();
  return createAppServices({
    repos,
    now: () => clock,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-accent');
  document.documentElement.removeAttribute('style');
});

describe('ThemeSettings in App', () => {
  it('T22-U1: shows Wygląd after Dane in Ustawienia, keeps focus on Nazwa, and selects defaults', async () => {
    const services = createTestServices();
    const storage = createMemoryStorage();
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const user = userEvent.setup();

    render(<App services={services} theme={controller} />);

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    const dialog = screen.getByRole('dialog', { name: 'Ustawienia' });
    const subjectsRegion = within(dialog).getByRole('region', { name: 'Przedmioty' });
    const dataRegion = within(dialog).getByRole('region', { name: 'Dane' });
    const themeRegion = within(dialog).getByRole('region', { name: 'Wygląd' });

    expect(
      dataRegion.compareDocumentPosition(themeRegion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);

    const nameInput = within(subjectsRegion).getByLabelText('Nazwa');
    expect(document.activeElement).toBe(nameInput);

    const systemRadio = within(themeRegion).getByRole('radio', {
      name: 'Systemowy',
    }) as HTMLInputElement;
    const blueRadio = within(themeRegion).getByRole('radio', {
      name: 'Niebieski',
    }) as HTMLInputElement;
    expect(systemRadio.checked).toBe(true);
    expect(blueRadio.checked).toBe(true);
  });

  it('T22-U2: switches to dark mode, persists in storage, and checks Ciemny radio', async () => {
    const services = createTestServices();
    const storage = createMemoryStorage();
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const user = userEvent.setup();

    render(<App services={services} theme={controller} />);

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    const dialog = screen.getByRole('dialog', { name: 'Ustawienia' });
    const themeRegion = within(dialog).getByRole('region', { name: 'Wygląd' });
    const darkRadio = within(themeRegion).getByRole('radio', {
      name: 'Ciemny',
    }) as HTMLInputElement;

    await user.click(darkRadio);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(JSON.parse(storage.getItem(THEME_STORAGE_KEY) ?? '{}')).toEqual({
      mode: 'dark',
      accent: 'blue',
    });
    expect(darkRadio.checked).toBe(true);
  });

  it('T22-U3: applies teal accent CSS variable in light mode and checks Morski radio', async () => {
    const services = createTestServices();
    const storage = createMemoryStorage();
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const user = userEvent.setup();

    render(<App services={services} theme={controller} />);

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    const dialog = screen.getByRole('dialog', { name: 'Ustawienia' });
    const themeRegion = within(dialog).getByRole('region', { name: 'Wygląd' });
    const tealRadio = within(themeRegion).getByRole('radio', {
      name: 'Morski',
    }) as HTMLInputElement;

    await user.click(tealRadio);

    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#0f766e');
    expect(tealRadio.checked).toBe(true);
  });

  it('T22-U4: omits Wygląd section when App is rendered without theme controller', async () => {
    const services = createTestServices();
    const user = userEvent.setup();

    render(<App services={services} />);

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    const dialog = screen.getByRole('dialog', { name: 'Ustawienia' });
    expect(within(dialog).queryByRole('region', { name: 'Wygląd' })).toBeNull();
  });
});
