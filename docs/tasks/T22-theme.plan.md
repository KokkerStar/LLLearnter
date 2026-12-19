# T22 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (kontrakty, paleta, przypadki brzegowe, testy `T22-*`, ograniczenia, kryteria): [`T22-theme.md`](T22-theme.md). Skille: `tdd` (krok 1), `vercel-react-best-practices` i `frontend-design` (kroki 2–3). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** motyw jasny/ciemny/systemowy i 5 akcentów w sekcji „Wygląd”, zapis w `localStorage`, ciemne tokeny w CSS.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, wartości palety i etykiety dokładnie jak w „Kontrakty”; istniejące testy bez zmian.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T22-T5: keeps applying theme when storage.setItem throws', ...)`.
- Testy `theme.test.ts` i `ThemeSettings.test.tsx`: `// @vitest-environment jsdom`; w `afterEach`: `cleanup()`, `document.documentElement.removeAttribute('data-theme')`, `removeAttribute('data-accent')`, `removeAttribute('style')`.
- Zastępniki: `storage` = obiekt na `Map` (`getItem`, `setItem`); `media` = `{ matches, addEventListener: (_type, fn) => { listener = fn } }`, zdarzenie: `listener({ matches: true } as MediaQueryListEvent)`.
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t22-theme`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: moduł `theme.ts`

**Pliki:** utwórz `src/ui/theme/theme.ts`, `src/ui/theme/theme.test.ts`.

- [ ] Testy T22-T1–T8. T8: funkcja kontrastu WCAG 2.x w pliku testu (luminancja względna sRGB, `(L1 + 0.05) / (L2 + 0.05)`), pętla po `ACCENT_IDS` × `light`/`dark`.
- [ ] `npx vitest run src/ui/theme` → FAIL.
- [ ] Implementacja wg kontraktu. `parseThemeSettings` w `try/catch` wokół `JSON.parse`; walidacja przez listy dozwolonych wartości (bez rzutowań `as`). `applyTheme`: `root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', …)`. Kontroler trzyma bieżące ustawienie w zmiennej, `Set` subskrybentów.
- [ ] `npx vitest run src/ui/theme` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): theme settings module with accent palette`

## Krok 2: sekcja „Wygląd” i podłączenie

**Pliki:** utwórz `src/ui/theme/ThemeContext.ts`, `src/ui/theme/ThemeSettings.tsx`, `src/ui/theme/ThemeSettings.test.tsx`; zmień `src/ui/App.tsx`, `src/main.tsx`.

- [ ] Testy T22-U1–U4. U1–U3: `render(<App services={services} theme={controller} />)` (services jak w `App.layout.test.tsx`), klik „Ustawienia”, zapytania w `within(screen.getByRole('dialog', { name: 'Ustawienia' }))`. U4: `App` bez `theme`.
- [ ] `npx vitest run src/ui/theme/ThemeSettings.test.tsx` → FAIL.
- [ ] `ThemeSettings`: `useContext(ThemeContext)`; brak → `null`. `useSyncExternalStore(controller.subscribe, controller.get)` (stabilne referencje: `get` zwraca ten sam obiekt do następnego `set`). Kółko akcentu w kolorze dla motywu rozwiązanego (`resolveMode(settings.mode, document.documentElement.dataset.theme === 'dark')` albo bezpośrednio `dataset.theme`).
- [ ] `App.tsx`: `theme?: ThemeController` w `AppProps`; `<ThemeContext value={theme ?? null}>` wokół `AppServicesContext`; `<ThemeSettings />` po `<DataPage />`.
- [ ] `main.tsx`: kontroler przed `openIndexedDbRepositories()` wg kontraktu (`try { window.localStorage } catch` → storage zastępczy); `theme={themeController}` w `App`.
- [ ] `npm test` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): appearance section with theme and accent choice`

## Krok 3: ciemne tokeny i heatmapa

**Pliki:** zmień `src/ui/styles.css`.

- [ ] `:root`: `color-scheme: light`, `--bar-ring`; `--heat-1`…`--heat-4` przez `color-mix` wg kontraktu; obrys słupka celu `box-shadow: inset 0 0 0 1px var(--bar-ring)`.
- [ ] `:root[data-theme='dark']` z tokenami z kontraktu.
- [ ] Sprawdzenie literałów: `Select-String -Path src/ui/styles.css -Pattern '#[0-9a-fA-F]{3,6}\b|rgba?\('` → wszystkie trafienia w liniach bloków `:root` i `:root[data-theme='dark']` (numery linii w raporcie).
- [ ] Ręcznie wg kryteriów akceptacji: 3 motywy × 5 akcentów; DevTools → Rendering → `prefers-color-scheme: dark` przy „Systemowy”; przeładowanie zachowuje wybór; sprawdź pola `datetime-local`, `select`, `input[type=color]` w ciemnym (`color-scheme`).
- [ ] Commit: `style(ui): dark theme tokens and accent-based heatmap`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `npm test` ; `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone. `npm run build` → OK.
- [ ] Push gałęzi `t22-theme`, PR do `main` z szablonu (raport + pakiet); w „Kryteria akceptacji” T22-T1–T8 i T22-U1–U4 z nazwami testów, zrzuty jasny/ciemny (360×740 i 1280×800).
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
