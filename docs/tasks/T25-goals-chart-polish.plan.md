# T25 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki brzegowe, testy `T25-*`, ograniczenia, kryteria): [`T25-goals-chart-polish.md`](T25-goals-chart-polish.md). Skille: `frontend-design`, `vercel-react-best-practices`. Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** słupki celów w kolorze przedmiotu z `title`, przyklejone akcje okna „Start sesji”, testy paska trwającej sesji.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Nazwy, teksty i etykiety dokładnie jak w „Kontrakty” specyfikacji; istniejące testy bez zmian.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T25-C1: colors each bar with its subject color', ...)`.
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t25-goals-chart-polish`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: kolor i `title` słupka

**Pliki:** zmień `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/styles.css`.

- [ ] Testy T25-C1, T25-C2 (dane jak T24-C1). Słupek: `link.querySelector<HTMLElement>('.goals-chart-bar')`, kolor: `bar.style.getPropertyValue('--bar-color')` → `'#3b82f6'` / `'#10b981'`; `title`: `link.getAttribute('title')`.
- [ ] `npx vitest run src/ui/goals` → FAIL (C1, C2).
- [ ] `WeeklyGoalsPage`: `cssVars({ '--bar-height': bar.height, '--bar-color': subject.color })` na `.goals-chart-bar`; `title={subject.name}` na linku.
- [ ] `styles.css`: `.goals-chart-bar` → `background-color: var(--bar-color, var(--goal-bar))` + `box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12)`; usuń `.goals-chart-link.is-met .goals-chart-bar` i `--goal-met` z `:root`; `.goals-chart-check` → `color: var(--text)`.
- [ ] `npx vitest run src/ui/goals` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): color goal bars by subject`

## Krok 2: przyklejone akcje okna „Start sesji”

**Pliki:** zmień `src/ui/styles.css`.

- [ ] `.start-session-actions`: `position: sticky; bottom: 0; z-index: 1; background-color: var(--surface); border-top: 1px solid var(--border); padding: 0.75rem 0;`. Gdy pasek styka się z dolnym paddingiem `.app-dialog-body` (1.25rem) i przez szczelinę widać przewijane radia, dodaj `margin-bottom: -1.25rem; padding-bottom: 1.25rem;` (sprawdź na 360×740).
- [ ] `.start-session-option { scroll-margin-bottom: 5rem; }`.
- [ ] Ręcznie 360×740, 12 przedmiotów: przyciski widoczne od razu; przewinięcie do końca → ostatnie radio w pełni widoczne nad paskiem; Tab/strzałki po radiach → radio z fokusem nie chowa się pod paskiem.
- [ ] Commit: `style(ui): sticky actions in start session dialog`

## Krok 3: testy paska trwającej sesji

**Pliki:** zmień `src/ui/App.navigation.test.tsx`.

- [ ] T25-N1: seed `subjects.create` Matematyka (`id-1`), Fizyka (`id-2`), `services.timer.start('id-1')`; `window.location.hash = routeHref({ view: 'subject', subjectId: 'id-2' })` przed `renderApp`; `await screen.findByRole('heading', { level: 2, name: 'Fizyka' })`; `complementary` „Trwająca sesja” zawiera „Matematyka” i link z `href` `#/przedmiot/id-1`.
- [ ] T25-N2: jak N1, hash widoku `id-1`; po nagłówku „Matematyka” `queryByRole('complementary', { name: 'Trwająca sesja' })` → `null`.
- [ ] `npx vitest run src/ui/App.navigation.test.tsx` → PASS (testy chronią istniejące zachowanie, więc mogą być zielone od razu; sprawdź, że N1 pada po tymczasowym usunięciu `ActiveSessionBar` z `App.tsx`, i cofnij tę zmianę bez commitu).
- [ ] Commit: `test(ui): active session bar visibility in subject views`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `npm test` ; `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone. `npm run build` → OK.
- [ ] Ręcznie wg kryteriów akceptacji (360×740 i 1280×800, 12 przedmiotów w różnych kolorach, w tym jasny żółty): zrzuty wykresu i okna „Start sesji”, liczby `scrollWidth`/`clientWidth`.
- [ ] Push gałęzi `t25-goals-chart-polish`, PR do `main` z szablonu (raport + pakiet); w „Kryteria akceptacji” T25-C1, C2, N1, N2 z nazwami testów.
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
