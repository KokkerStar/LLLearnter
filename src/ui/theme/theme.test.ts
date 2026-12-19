// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACCENT_IDS,
  ACCENTS,
  applyTheme,
  createThemeController,
  DEFAULT_THEME,
  parseThemeSettings,
  resolveMode,
  THEME_STORAGE_KEY,
} from './theme.ts';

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

function hexToLinear(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * hexToLinear(r) + 0.7152 * hexToLinear(g) + 0.0722 * hexToLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-accent');
  document.documentElement.removeAttribute('style');
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
});

describe('theme module', () => {
  it('T22-T1: parses valid, invalid, and partial theme JSON payloads', () => {
    expect(parseThemeSettings(null)).toEqual(DEFAULT_THEME);
    expect(parseThemeSettings('{')).toEqual(DEFAULT_THEME);
    expect(parseThemeSettings('[]')).toEqual(DEFAULT_THEME);
    expect(parseThemeSettings('{"mode":"dark","accent":"teal"}')).toEqual({
      mode: 'dark',
      accent: 'teal',
    });
    expect(parseThemeSettings('{"mode":"x","accent":"pink"}')).toEqual({
      mode: 'system',
      accent: 'pink',
    });
    expect(parseThemeSettings('{"mode":"light","accent":"red","extra":123}')).toEqual({
      mode: 'light',
      accent: 'blue',
    });
  });

  it('T22-T2: resolves light, dark, and system modes for both prefersDark values', () => {
    expect(resolveMode('system', false)).toBe('light');
    expect(resolveMode('system', true)).toBe('dark');
    expect(resolveMode('light', false)).toBe('light');
    expect(resolveMode('light', true)).toBe('light');
    expect(resolveMode('dark', false)).toBe('dark');
    expect(resolveMode('dark', true)).toBe('dark');
  });

  it('T22-T3: applies dataset attributes, accent CSS variables, and theme-color meta', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', '#1d4ed8');
    document.head.appendChild(meta);

    applyTheme(document.documentElement, { mode: 'dark', accent: 'violet' }, false);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.accent).toBe('violet');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#a78bfa');
    expect(document.documentElement.style.getPropertyValue('--accent-hover')).toBe('#c4b5fd');
    expect(document.documentElement.style.getPropertyValue('--accent-soft')).toBe('#2e1065');
    expect(document.documentElement.style.getPropertyValue('--accent-text')).toBe('#0b1220');
    expect(meta.getAttribute('content')).toBe('#a78bfa');
  });

  it('T22-T4: saves theme to storage, updates root, and notifies subscriber once on set', () => {
    const storage = createMemoryStorage();
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const listener = vi.fn();
    controller.subscribe(listener);

    controller.set({ mode: 'light', accent: 'orange' });

    expect(storage.getItem(THEME_STORAGE_KEY)).toBe(
      JSON.stringify({ mode: 'light', accent: 'orange' }),
    );
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.accent).toBe('orange');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('T22-T5: keeps applying theme and updating state when storage.setItem throws', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });

    expect(() => controller.set({ mode: 'dark', accent: 'blue' })).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(controller.get()).toEqual({ mode: 'dark', accent: 'blue' });
  });

  it('T22-T6: reacts to media change when mode is system and notifies subscribers', () => {
    const storage = createMemoryStorage();
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const listener = vi.fn();
    controller.subscribe(listener);

    expect(document.documentElement.dataset.theme).toBe('light');

    media.emit(true);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('T22-T7: ignores media change theme switch when explicit mode is light', () => {
    const storage = createMemoryStorage({
      [THEME_STORAGE_KEY]: JSON.stringify({ mode: 'light', accent: 'blue' }),
    });
    const media = createFakeMedia(false);
    const controller = createThemeController({
      storage,
      root: document.documentElement,
      media,
    });
    const listener = vi.fn();
    controller.subscribe(listener);

    expect(document.documentElement.dataset.theme).toBe('light');

    media.emit(true);

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(listener).not.toHaveBeenCalled();
  });

  it('T22-T8: meets WCAG contrast thresholds for all accents in light and dark surfaces', () => {
    const surfaces = {
      light: '#ffffff',
      dark: '#171e26',
    } as const;

    for (const id of ACCENT_IDS) {
      for (const mode of ['light', 'dark'] as const) {
        const colors = ACCENTS[id][mode];
        const surface = surfaces[mode];

        expect(contrastRatio(colors.text, colors.accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.hover, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.accent, surface)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
