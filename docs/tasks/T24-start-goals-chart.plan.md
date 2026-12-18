# T24 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki brzegowe, testy `T24-*`, ograniczenia, kryteria): [`T24-start-goals-chart.md`](T24-start-goals-chart.md). Skille: `tdd` (krok 1), `vercel-react-best-practices` i `frontend-design` (kroki 2–3). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** karta „Sesja” z oknem „Start sesji” zamiast listy przedmiotów; „Cele tygodniowe” jako jeden wykres słupkowy z linią 100% i historią w oknie.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, teksty i etykiety dokładnie jak w „Kontrakty” specyfikacji.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T24-S5: shows alert and keeps dialog open when timer.start returns activeExists', ...)`.
- W testach `App`: reset `window.location.hash = ''` w `afterEach` (jak T23). Przejście do widoku przedmiotu bez listy: `window.location.hash = routeHref({ view: 'subject', subjectId })` przed `render`, albo okno „Start sesji” → radio → „Otwórz przedmiot”.
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t24-start-goals-chart`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — `goalChart`

**Pliki:** zmień `src/domain/goals.ts`, `src/domain/goals.test.ts`.

- [ ] Testy T24-G1–G4 (`toBeCloseTo` dla `goalLine` w G3).
- [ ] `npx vitest run src/domain/goals.test.ts` → FAIL.
- [ ] `goalChart`: `scaleMax = Math.min(1.5, Math.max(1, ...ratios))` (pusta lista → 1); `height = Math.min(ratio, scaleMax) / scaleMax`; `goalLine = 1 / scaleMax`; `met` = liczba `ratio >= 1`; `percent` wg kontraktu. Eksport przez istniejący `export *` w `src/domain/index.ts` (bez zmian pliku).
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): weekly goal chart scale and summary`

## Krok 2: wykres celów i okno historii

**Pliki:** zmień `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/styles.css`.

- [ ] Testy T24-C1–C4. W2, W3 usuń (zastąpione). T16-U1–U7: najpierw „Historia celów”, potem zapytania `within(screen.getByRole('dialog', { name: 'Historia celów' }))`; asercje bez zmian.
- [ ] `npx vitest run src/ui/goals` → FAIL.
- [ ] `WeeklyGoalsPage`: wczytywanie danych bez zmian; `const chart = goalChart(items)`; zdanie „Zrealizowano {met} z {total} celów ({percent}%)”; `<figure className="goals-chart">` z `style={{ '--goal-line': chart.goalLine }}` (zmienna CSS dla linii) i `<ul className="goals-chart-bars">`; `<li>` → `<a href={routeHref(...)} aria-label=…>` z procentem (`Math.round(ratio * 100)` + „ ✓” gdy `ratio >= 1`), słupkiem `style={{ '--bar-height': height }}` i nazwą.
- [ ] Okno: `const [historyOpen, setHistoryOpen] = useState(false)`; `<Dialog open={historyOpen} labelledBy="goals-history-heading" onClose={() => setHistoryOpen(false)}>` z `<h2 id="goals-history-heading">Historia celów</h2>` i dotychczasowym renderem historii (znaczniki, „X z Y”, notka) jako lista per przedmiot. Przycisk „Historia celów” tylko gdy są cele.
- [ ] `styles.css`: `.goals-chart` (obszar 160 px, `position: relative`), linia `.goals-chart-line` (`border-top: 2px dashed var(...)`, `bottom: calc(var(--goal-line) * 100%)`), słupki `height: calc(var(--bar-height) * 100%)`, siatka `grid-template-columns: repeat(var(--bar-count), minmax(0, 1fr))`, nazwy `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`; usuń `.goals-bar-*`, `.goals-item*`; nowe kolory jako zmienne `:root`.
- [ ] `npx vitest run src/ui/goals` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): weekly goals bar chart with history dialog`

## Krok 3: karta „Sesja” i okno „Start sesji”

**Pliki:** utwórz `src/ui/home/StartSessionCard.tsx`, `src/ui/App.home.test.tsx`; usuń `src/ui/home/SubjectList.tsx`; zmień `src/ui/App.tsx`, `src/ui/styles.css` i pliki testów z „Pliki” specyfikacji, które dochodzą do widoku przedmiotu z listy.

- [ ] Testy T24-S1–S6 w `App.home.test.tsx` (helper `renderApp` jak w `App.navigation.test.tsx`; S1/S6: sesje dodane przez `services.sessions.add`; S5: `vi.spyOn(services.timer, 'start').mockResolvedValue({ ok: false, error: 'activeExists' })`).
- [ ] `npx vitest run src/ui/App.home.test.tsx` → FAIL.
- [ ] `StartSessionCard`: trwająca sesja z `timer.getActive()` + `sessions.subscribe` (wzór z `ActiveSessionBar`, zegar co 1 s tylko gdy trwa i nie w pauzie); przedmioty z `useSubjectList()`; domyślny przedmiot liczony przy otwarciu okna (`sessions.listRecent(1)`; aktywny → jego id, inaczej pierwszy aktywny) i ustawiany przed `showModal` (okno renderuje radia po wczytaniu wyboru, `initialFocus="input:checked"`). „Start”: `busy` blokuje przyciski; sukces → `setOpen(false)` i `window.location.hash = routeHref(...)`.
- [ ] `App`: ekran główny `ActivityPage`, `StartSessionCard onAddSubject={openSettings}`, `.app-secondary`; `ActiveSessionBar` renderowany tylko gdy `route.view === 'subject'` (z `hideForSubjectId` jak dziś); fallback fokusu po „Ustawieniach”: przycisk „Start sesji” (`section[aria-labelledby="home-session-heading"] button`), brak → `h1`. Usuń import `SubjectList`.
- [ ] Istniejące testy: przejścia do widoku przedmiotu wg „Zasady globalne”; T23-L1 → regiony „Aktywność”, „Sesja”, „Cele tygodniowe”, „Podsumowanie”, brak „Twoje przedmioty”; T23-L2/L3 → przycisk „Dodaj przedmiot” w karcie „Sesja”, fokus po zamknięciu: L2 na „Dodaj przedmiot”, L3 na „Start sesji”. Tylko zmiany dozwolone w „Ograniczeniach”.
- [ ] `styles.css`: `.start-session-card` (niska karta, przycisk pełnej szerokości < 560 px, min. 44 px), `.start-session-options` (radia jedna kolumna, wiersz min. 44 px, `overflow-wrap: anywhere`), stan trwającej sesji w jednym wierszu z zawijaniem; usuń `.home-subject-list`, `.subject-link`.
- [ ] `npm test` → PASS; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): start session card replaces subject list on home`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie wg kryteriów akceptacji (`npm run build` ; `npm run preview`, 360×740 i 1280×800, 12 przedmiotów z celami, część przekroczonych, jedna długa nazwa): liczby `scrollWidth`/`clientWidth` dla ekranu głównego i obu okien, zrzuty wykresu i okna „Start sesji”.
- [ ] Push gałęzi `t24-start-goals-chart`, PR do `main` z szablonu (raport + pakiet); w „Kryteria akceptacji” T24-G1–G4, T24-S1–S6, T24-C1–C4 z nazwami testów oraz lista usuniętych/zmienionych testów (W2, W3, T16-U1–U7, T23-L1–L3).
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
