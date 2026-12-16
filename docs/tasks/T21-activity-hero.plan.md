# T21 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki brzegowe, testy `T21-*`, ograniczenia, kryteria): [`T21-activity-hero.md`](T21-activity-hero.md). Skille: `frontend-design` (wygląd karty głównej, pigułek, siatki), `vercel-react-best-practices` (komponenty). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** heatmapa jako karta główna, pasek „Start” z pigułkami przedmiotów, „Przedmioty” i „Dane” w oknie „Ustawienia”.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, teksty i etykiety dokładnie jak w „Kontrakty” specyfikacji.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T21-T2: starts a session for the subject chosen by radio', ...)`.
- Natywne zamknięcie okna w testach = `act(() => dialog.close())` (jak T20).
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] T19 jest na `main` (nagłówek „Learnter”).
- [ ] `git switch main` ; `git pull` ; `git switch -c t21-activity-hero`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: okno „Ustawienia” i kolejność sekcji

**Pliki:** utwórz `src/ui/App.layout.test.tsx`; zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, testy z listy „Pliki”, które dochodzą do „Przedmiotów” lub „Danych”.

- [ ] Testy T21-L1, T21-L2 (helper `renderApp` jak w `App.test.tsx`) → `npx vitest run src/ui/App.layout.test.tsx` → FAIL.
- [ ] `App.tsx`: `openPanel` z `'settings'`, przycisk „Ustawienia” z ikoną SVG, okno „Ustawienia” (`initialFocus="input"`) z `SubjectsPage` i `DataPage`, nowa kolejność sekcji i `div.app-secondary`.
- [ ] T21-L1, T21-L2 → PASS.
- [ ] Istniejące testy: helper `openSettings(user)` (klik „Ustawienia”, zwraca okno) przed pierwszym zapytaniem o region „Przedmioty” / „Dane”; T20-A1 sprawdza „Dodaj” przedmiotu w oknie. `npm test` → PASS.
- [ ] Commit: `feat(ui): move subjects and data to settings dialog`

## Krok 2: pasek „Start” z pigułkami

**Pliki:** zmień `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/App.tsx`, `src/ui/App.layout.test.tsx`.

- [ ] Testy T21-T1, T21-T2, T21-L3 → FAIL.
- [ ] `TimerPanel.tsx`: `fieldset.subject-picker` z radiami w `label.subject-chip` zamiast `<select>`; `onAddSubject` i przycisk „Dodaj przedmiot” w pustym stanie. `App.tsx`: `onAddSubject={openSettings}`.
- [ ] Istniejące testy: `selectOptions(… 'Przedmiot' …)` → `click(getByRole('radio', { name }))`. `npm test` → PASS.
- [ ] Commit: `feat(ui): pick timer subject with chips`

## Krok 3: karta główna aktywności i wygląd

**Pliki:** zmień `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`, `src/ui/styles.css`.

- [ ] Testy T21-H1, T21-H2 → FAIL.
- [ ] `ActivityPage.tsx`: klasa `activity-hero`, pozycja „Dziś” po „Obecnej serii”, `activity-stat-primary` dla serii.
- [ ] `styles.css` wg „CSS” w specyfikacji: `.app-shell` 64rem od 1024 px, komórki 14 px od 1024 px, `.app-secondary`, karta główna, `.subject-picker` / `.subject-chip` (zaznaczenie, `:focus-visible`, zawijanie), przycisk „Start” na pełną szerokość poniżej 560 px, sekcje w oknie bez ramek. Nowe kolory jako zmienne w `:root`.
- [ ] `npm test` ; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): activity hero card and refined layout`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie (`npm run build` ; `npm run preview`) wg kryteriów akceptacji: pomiary 1280×800 i 360×740 z konsoli, klawiatura w pigułkach, zrzuty ekranu w raporcie.
- [ ] Push gałęzi `t21-activity-hero`, PR do `main` z szablonu; w „Kryteria akceptacji” T21-L1–L3, T21-T1–T2, T21-H1–H2 z nazwami testów i lista zmienionych istniejących testów.
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
