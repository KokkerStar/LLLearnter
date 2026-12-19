export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedMode = 'light' | 'dark';
export type AccentId = 'blue' | 'violet' | 'teal' | 'orange' | 'pink';
export type ThemeSettings = { mode: ThemeMode; accent: AccentId };
export type AccentColors = { accent: string; hover: string; soft: string; text: string };

export const THEME_STORAGE_KEY = 'learnter.theme';
export const DEFAULT_THEME: ThemeSettings = { mode: 'system', accent: 'blue' };

const THEME_MODES: readonly ThemeMode[] = ['system', 'light', 'dark'];
export const ACCENT_IDS: readonly AccentId[] = ['blue', 'violet', 'teal', 'orange', 'pink'];

export const ACCENTS: Record<AccentId, { label: string; light: AccentColors; dark: AccentColors }> =
  {
    blue: {
      label: 'Niebieski',
      light: {
        accent: '#1d4ed8',
        hover: '#1e40af',
        soft: '#eff6ff',
        text: '#ffffff',
      },
      dark: {
        accent: '#60a5fa',
        hover: '#93c5fd',
        soft: '#172554',
        text: '#0b1220',
      },
    },
    violet: {
      label: 'Fioletowy',
      light: {
        accent: '#6d28d9',
        hover: '#5b21b6',
        soft: '#f5f3ff',
        text: '#ffffff',
      },
      dark: {
        accent: '#a78bfa',
        hover: '#c4b5fd',
        soft: '#2e1065',
        text: '#0b1220',
      },
    },
    teal: {
      label: 'Morski',
      light: {
        accent: '#0f766e',
        hover: '#115e59',
        soft: '#f0fdfa',
        text: '#ffffff',
      },
      dark: {
        accent: '#2dd4bf',
        hover: '#5eead4',
        soft: '#042f2e',
        text: '#0b1220',
      },
    },
    orange: {
      label: 'Pomarańczowy',
      light: {
        accent: '#c2410c',
        hover: '#9a3412',
        soft: '#fff7ed',
        text: '#ffffff',
      },
      dark: {
        accent: '#fb923c',
        hover: '#fdba74',
        soft: '#431407',
        text: '#0b1220',
      },
    },
    pink: {
      label: 'Różowy',
      light: {
        accent: '#be185d',
        hover: '#9d174d',
        soft: '#fdf2f8',
        text: '#ffffff',
      },
      dark: {
        accent: '#f472b6',
        hover: '#f9a8d4',
        soft: '#500724',
        text: '#0b1220',
      },
    },
  };

function parseThemeMode(value: unknown): ThemeMode {
  for (const mode of THEME_MODES) {
    if (mode === value) {
      return mode;
    }
  }
  return DEFAULT_THEME.mode;
}

function parseAccentId(value: unknown): AccentId {
  for (const id of ACCENT_IDS) {
    if (id === value) {
      return id;
    }
  }
  return DEFAULT_THEME.accent;
}

export function parseThemeSettings(raw: string | null): ThemeSettings {
  if (raw === null) {
    return { ...DEFAULT_THEME };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_THEME };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ...DEFAULT_THEME };
  }

  const modeValue = 'mode' in parsed ? parsed.mode : undefined;
  const accentValue = 'accent' in parsed ? parsed.accent : undefined;

  return {
    mode: parseThemeMode(modeValue),
    accent: parseAccentId(accentValue),
  };
}

export function resolveMode(mode: ThemeMode, prefersDark: boolean): ResolvedMode {
  if (mode === 'system') {
    return prefersDark ? 'dark' : 'light';
  }
  return mode;
}

export function applyTheme(root: HTMLElement, settings: ThemeSettings, prefersDark: boolean): void {
  const resolved = resolveMode(settings.mode, prefersDark);
  const colors = ACCENTS[settings.accent][resolved];

  root.dataset.theme = resolved;
  root.dataset.accent = settings.accent;
  root.style.setProperty('--accent', colors.accent);
  root.style.setProperty('--accent-hover', colors.hover);
  root.style.setProperty('--accent-soft', colors.soft);
  root.style.setProperty('--accent-text', colors.text);

  root.ownerDocument
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', colors.accent);
}

export type ThemeController = {
  get(): ThemeSettings;
  set(next: ThemeSettings): void;
  subscribe(listener: () => void): () => void;
};

export function createThemeController(env: {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  root: HTMLElement;
  media: Pick<MediaQueryList, 'matches' | 'addEventListener'>;
}): ThemeController {
  let raw: string | null = null;
  try {
    raw = env.storage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Ignore storage read failures (e.g. restricted storage).
  }

  let current: ThemeSettings = parseThemeSettings(raw);
  let prefersDark = env.media.matches;
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) {
      listener();
    }
  }

  applyTheme(env.root, current, prefersDark);

  env.media.addEventListener('change', (event) => {
    prefersDark = event.matches;
    applyTheme(env.root, current, prefersDark);
    if (current.mode === 'system') {
      current = { ...current };
      notify();
    }
  });

  return {
    get(): ThemeSettings {
      return current;
    },
    set(next: ThemeSettings): void {
      current = { mode: next.mode, accent: next.accent };
      try {
        env.storage.setItem(THEME_STORAGE_KEY, JSON.stringify(current));
      } catch {
        // Ignore storage write failures (e.g. private browsing or quota exceeded).
      }
      applyTheme(env.root, current, prefersDark);
      notify();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
