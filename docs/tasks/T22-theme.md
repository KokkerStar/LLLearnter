# T22 — Motyw ciemny i jasny oraz kolor akcentu

**Status:** done (PR #72, review Architekta 2026-12-19)

## Cel

Aplikacja ma motyw jasny i ciemny (domyślnie według systemu, z wyborem ręcznym) oraz wybór jednego z pięciu kolorów akcentu. Wybór działa od razu, jest zapamiętany w przeglądarce i nie trafia do danych nauki ani kopii.

## Kontekst

- Decyzje: `PLAN.md` → „Decyzje”, wiersz T22 (2026-12-16) i wiersze T22 z 2026-12-19.
- Kolory są już tokenami w `:root` w `src/ui/styles.css` (`--bg`, `--surface`, `--text`, `--accent*`, `--heat-*`, `--danger*`, cienie, obręcze). Jedyny kolor poza `:root`: obrys słupka celu `rgba(0, 0, 0, 0.12)` (T25).
- Okno „Ustawienia” w `src/ui/App.tsx` (`SubjectsPage`, `DataPage`; treść okna stale zamontowana, T20). Wejście aplikacji: `src/main.tsx`.
- `meta name="theme-color"` w `index.html` i `theme_color` w manifeście (`vite.config.ts`) = `#1d4ed8`.
- Skille: `tdd` (moduł `theme.ts` — czyste funkcje i kontroler), `frontend-design`, `vercel-react-best-practices`.

## Kroki

Plan wdrożenia: [`T22-theme.plan.md`](T22-theme.plan.md).

## Kontrakty

### Moduł motywu — `src/ui/theme/theme.ts` (nowy)

```ts
export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedMode = 'light' | 'dark';
export type AccentId = 'blue' | 'violet' | 'teal' | 'orange' | 'pink';
export type ThemeSettings = { mode: ThemeMode; accent: AccentId };
export type AccentColors = { accent: string; hover: string; soft: string; text: string };

export const THEME_STORAGE_KEY = 'learnter.theme';
export const DEFAULT_THEME: ThemeSettings = { mode: 'system', accent: 'blue' };
export const ACCENT_IDS: readonly AccentId[]; // kolejność: blue, violet, teal, orange, pink
export const ACCENTS: Record<AccentId, { label: string; light: AccentColors; dark: AccentColors }>;

export function parseThemeSettings(raw: string | null): ThemeSettings;
export function resolveMode(mode: ThemeMode, prefersDark: boolean): ResolvedMode;
export function applyTheme(root: HTMLElement, settings: ThemeSettings, prefersDark: boolean): void;

export type ThemeController = {
  get(): ThemeSettings;
  set(next: ThemeSettings): void;
  subscribe(listener: () => void): () => void;
};
export function createThemeController(env: {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  root: HTMLElement;
  media: Pick<MediaQueryList, 'matches' | 'addEventListener'>;
}): ThemeController;
```

Paleta akcentów (jedyne źródło wartości; CSS ich nie powtarza):

| id | label | light: accent / hover / soft / text | dark: accent / hover / soft / text |
| -- | ----- | ----------------------------------- | ---------------------------------- |
| blue | Niebieski | `#1d4ed8` / `#1e40af` / `#eff6ff` / `#ffffff` | `#60a5fa` / `#93c5fd` / `#172554` / `#0b1220` |
| violet | Fioletowy | `#6d28d9` / `#5b21b6` / `#f5f3ff` / `#ffffff` | `#a78bfa` / `#c4b5fd` / `#2e1065` / `#0b1220` |
| teal | Morski | `#0f766e` / `#115e59` / `#f0fdfa` / `#ffffff` | `#2dd4bf` / `#5eead4` / `#042f2e` / `#0b1220` |
| orange | Pomarańczowy | `#c2410c` / `#9a3412` / `#fff7ed` / `#ffffff` | `#fb923c` / `#fdba74` / `#431407` / `#0b1220` |
| pink | Różowy | `#be185d` / `#9d174d` / `#fdf2f8` / `#ffffff` | `#f472b6` / `#f9a8d4` / `#500724` / `#0b1220` |

Reguły:

- `parseThemeSettings`: `null`, niepoprawny JSON albo nie-obiekt → `DEFAULT_THEME`; każde pole sprawdzane osobno: nieznany `mode` → `'system'`, nieznany `accent` → `'blue'`; dodatkowe pola ignorowane.
- `resolveMode`: `'system'` → `prefersDark ? 'dark' : 'light'`; inaczej `mode`.
- `applyTheme`: `root.dataset.theme = resolveMode(...)`; `root.dataset.accent = settings.accent`; `root.style.setProperty` dla `--accent`, `--accent-hover`, `--accent-soft`, `--accent-text` z `ACCENTS[accent][resolved]`; `content` elementu `meta[name="theme-color"]` w `root.ownerDocument` (gdy istnieje) = `accent` z tej samej palety.
- `createThemeController`: przy utworzeniu czyta `storage.getItem(THEME_STORAGE_KEY)` (wyjątek → `DEFAULT_THEME`) i wywołuje `applyTheme`. `set`: zapisuje `JSON.stringify(next)` (wyjątek `setItem`, np. tryb prywatny lub limit, jest połykany), wywołuje `applyTheme`, powiadamia subskrybentów. Zmiana `media` (`'change'`) → `applyTheme` z nowym `matches`; subskrybenci powiadamiani tylko gdy `mode === 'system'`.

### Kontekst i sekcja „Wygląd”

- `src/ui/theme/ThemeContext.ts` (nowy): `export const ThemeContext = createContext<ThemeController | null>(null);`
- `src/ui/theme/ThemeSettings.tsx` (nowy): `export function ThemeSettings(): React.JSX.Element | null` — `null`, gdy kontekst pusty. Stan przez `useSyncExternalStore(controller.subscribe, controller.get)`.
  - `<section aria-labelledby>` z nagłówkiem „Wygląd”.
  - `<fieldset>` „Motyw”: radia „Systemowy”, „Jasny”, „Ciemny” (`mode` system / light / dark).
  - `<fieldset>` „Kolor akcentu”: radio na każdy `ACCENT_IDS`, etykieta = `label`, przed nią kółko w kolorze `ACCENTS[id][resolved].accent` (`aria-hidden`).
  - Zmiana radia → `controller.set({ ...current, <pole>: wartość })`; wiersz radia min. 44 px.
- `src/ui/App.tsx`: `AppProps` dostaje `theme?: ThemeController`; `App` opakowuje drzewo w `ThemeContext` z `theme ?? null`; w oknie „Ustawienia” `<ThemeSettings />` jako ostatnia sekcja (po `DataPage`), żeby `initialFocus="input"` okna nadal trafiał w pole nazwy przedmiotu.
- `src/main.tsx`: przed `openIndexedDbRepositories()` tworzy `createThemeController({ storage: window.localStorage, root: document.documentElement, media: window.matchMedia('(prefers-color-scheme: dark)') })` (wyjątek przy dostępie do `localStorage` → kontroler na `storage` zastępczym `{ getItem: () => null, setItem: () => {} }`) i przekazuje go jako `theme` do `App`. Ekran błędu bazy też ma już zastosowany motyw.

### CSS — `src/ui/styles.css`

- `:root`: obecne wartości = motyw jasny; dochodzi `color-scheme: light` i token `--bar-ring: rgba(0, 0, 0, 0.12)` (używany przez obrys słupka celu zamiast literału).
- `:root[data-theme='dark']`: `color-scheme: dark` i neutralne tokeny ciemne: `--bg: #0f141a`, `--surface: #171e26`, `--surface-muted: #212a35`, `--text: #e6edf3`, `--text-muted: #9aa8b6`, `--border: #2c3744`, `--border-strong: #4a5a6c`, `--danger: #f87171`, `--danger-bg: #2a1213`, `--danger-border: #7f1d1d`, cienie `rgba(0, 0, 0, …)` (karta 0.3, hero 0.35, okno 0.5), `--backdrop: rgba(0, 0, 0, 0.6)`, `--dot-ring: rgba(255, 255, 255, 0.25)`, `--mark-ring: rgba(255, 255, 255, 0.15)`, `--bar-ring: rgba(255, 255, 255, 0.15)`.
- Wartości `--accent*` w `:root` zostają jako domyślne przed startem JS (niebieski jasny); po starcie nadpisuje je `applyTheme` (styl inline na `<html>`).
- Heatmapa podąża za akcentem w obu motywach: `--heat-1: color-mix(in srgb, var(--accent) 30%, var(--surface))`, `--heat-2: … 55% …`, `--heat-3: … 80% …`, `--heat-4: var(--accent)`; `--heat-0` bez zmian.
- Żadnych innych literałów kolorów poza `:root` i `:root[data-theme='dark']` (kolory przedmiotów pochodzą z danych).

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Pierwsze uruchomienie | motyw systemowy, akcent niebieski |
| System przełącza się na ciemny w trakcie, wybrany „Systemowy” | motyw zmienia się bez przeładowania |
| Wybrany „Jasny”, system ciemny | zostaje jasny |
| `localStorage` niedostępny lub zapis rzuca wyjątek | wybór działa do zamknięcia strony, bez błędu w UI |
| Uszkodzona wartość w `localStorage` | ustawienia domyślne (pole po polu) |
| Eksport / import kopii | ustawienia motywu nie są w kopii i import ich nie zmienia |
| Kolor przedmiotu słabo widoczny na ciemnym tle | kropki i słupki mają obręcz `--dot-ring` / `--bar-ring` |

## Pliki

Utwórz: `src/ui/theme/theme.ts`, `src/ui/theme/theme.test.ts`, `src/ui/theme/ThemeContext.ts`, `src/ui/theme/ThemeSettings.tsx`, `src/ui/theme/ThemeSettings.test.tsx`.

Zmień: `src/ui/App.tsx`, `src/main.tsx`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności. Bez zmian w `src/domain/`, `src/app/`, storage, modelu, `Backup`, `DB_VERSION`, manifeście i `index.html`.
- Istniejące testy bez zmian (renderują `App` bez `theme` → brak sekcji „Wygląd”).
- jsdom nie ma `matchMedia`: w testach obiekt zastępczy `{ matches, addEventListener }` z ręcznym wywołaniem zapamiętanego listenera; `storage` w testach = prosty obiekt na `Map`.
- Test ID: prefiks `T22-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t22-theme`).
- [ ] Wszystkie istniejące testy zielone bez zmian.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] `grep` literałów kolorów (`#[0-9a-f]{3,6}`, `rgba?(`) w `styles.css` poza blokami `:root` i `:root[data-theme='dark']` → brak.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 360×740 i 1280×800, dane z celami i sesjami): każdy z 3 motywów × 5 akcentów bez nieczytelnych elementów (heatmapa, wykres celów, karta „Sesja”, okna, alerty, formularze, pola `datetime-local`); przełączenie motywu systemu (DevTools → Rendering → `prefers-color-scheme`) przy „Systemowy” zmienia motyw; wybór przetrwa przeładowanie. Zrzuty jasny/ciemny w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T22-T1 | `theme.test.ts` | `parseThemeSettings`: `null`, `'{'`, `'[]'`, `'{"mode":"dark","accent":"teal"}'`, `'{"mode":"x","accent":"pink"}'`, `'{"mode":"light","accent":"red"}'` | default, default, default, `{dark, teal}`, `{system, pink}`, `{light, blue}` |
| T22-T2 | `theme.test.ts` | `resolveMode` dla 3 trybów × `prefersDark` true/false | system → wg `prefersDark`; light/dark bez zmian |
| T22-T3 | `theme.test.ts` | `applyTheme(root, {dark, violet}, false)` z `meta[name=theme-color]` w dokumencie | `data-theme="dark"`, `data-accent="violet"`, `--accent` = `#a78bfa`, `--accent-text` = `#0b1220`, meta `content` = `#a78bfa` |
| T22-T4 | `theme.test.ts` | kontroler, `set({light, orange})` | `storage` ma JSON z tym ustawieniem, `data-theme="light"`, subskrybent wywołany raz |
| T22-T5 | `theme.test.ts` | kontroler, `setItem` rzuca; `set({dark, blue})` | bez wyjątku, `data-theme="dark"`, `get()` zwraca nowe ustawienie |
| T22-T6 | `theme.test.ts` | kontroler w `system`, `matches` false → zdarzenie `change` z `matches: true` | `data-theme` light → dark, subskrybent wywołany |
| T22-T7 | `theme.test.ts` | kontroler w `light`, zdarzenie `change` z `matches: true` | `data-theme` zostaje `light` |
| T22-T8 | `theme.test.ts` | kontrast palety (funkcja WCAG w teście) | dla każdego akcentu: `text` na `accent` ≥ 4,5; `hover` na powierzchni (`#ffffff` jasny, `#171e26` ciemny) ≥ 4,5; `accent` na powierzchni ≥ 3 |
| T22-U1 | `ThemeSettings.test.tsx` | `App` z kontrolerem, otwarte „Ustawienia” | region „Wygląd” po regionie „Dane”; fokus po otwarciu w polu nazwy przedmiotu (jak T21); zaznaczone „Systemowy” i „Niebieski” |
| T22-U2 | `ThemeSettings.test.tsx` | klik „Ciemny” | `document.documentElement.dataset.theme === 'dark'`, w `storage` `mode: 'dark'`, radio „Ciemny” zaznaczone |
| T22-U3 | `ThemeSettings.test.tsx` | klik „Morski” (motyw jasny) | `--accent` na `<html>` = `#0f766e`, radio „Morski” zaznaczone |
| T22-U4 | `ThemeSettings.test.tsx` | `App` bez `theme`, otwarte „Ustawienia” | brak regionu „Wygląd” |

## Review Focus

- Jedno źródło palety akcentów (TS); CSS nie powtarza wartości akcentów.
- Brak migotania jasnego motywu przy starcie w ciemnym (motyw stosowany przed pierwszym renderem React).
- Czytelność w ciemnym: kropki przedmiotów, wykres celów, heatmapa, pola formularzy (`color-scheme`), alerty.
- Kontroler czyści się w testach (listener `media` nie przecieka między testami).
