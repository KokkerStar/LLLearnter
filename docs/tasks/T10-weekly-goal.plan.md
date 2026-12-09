# T10 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki D/G/W, ograniczenia, kryteria): [`T10-weekly-goal.md`](T10-weekly-goal.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–4 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** sekcja „Cele tygodniowe” pod timerem — od funkcji tygodnia i postępu w `src/domain/` przez serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('G2: sums current week per subject and skips previous week', ...)`.
- Stałe testów: `MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela), `newId` z licznika, `timeZone: () => 'Europe/Warsaw'` (wyjątek: G3). Fabryka `setup(tz)` jak w `src/app/summary.test.ts`.
- Sesje testowe: `repos.sessions.save` z `source: 'manual'`, `pausedMs: 0`; czasy startu ze specyfikacji (dane G2/W2: 10:00 UTC).
- Przedmioty w testach `app/` i UI: przez `services.subjects.create({ name, color, weeklyGoalMinutes })`; w testach domeny: literały `Subject`.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t10-weekly-goal`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — tydzień i postęp celu

**Pliki:** utwórz `src/domain/goals.ts`, `src/domain/goals.test.ts`; zmień `src/domain/index.ts`.
**Konsumuje:** `weekdayIndex` (`./calendar.ts`), `addDays` (`./time.ts`), typy `DateKey`, `Subject`.
**Produkuje:** `weekRange`, `GoalProgress`, `goalProgress`.

- [ ] Testy D1–D5 (`ratio` przez `toBeCloseTo`; D4 przez `toEqual` na całej tablicy).
- [ ] `npx vitest run src/domain/goals.test.ts` → FAIL.
- [ ] `weekRange`: `from = addDays(today, -weekdayIndex(today))`, `to = addDays(from, 6)`.
- [ ] `goalProgress`: `filter` (brak `archivedAt`, `weeklyGoalMinutes !== undefined`) → `map` wg reguł z „Kontrakty”.
- [ ] `index.ts`: dopisz `export * from './goals.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add weekly goal progress`

## Krok 2: app — serwis celów

**Pliki:** utwórz `src/app/goals.ts`, `src/app/goals.test.ts`; zmień `src/app/index.ts`.
**Konsumuje:** `dailySummaries`, `toDateKey`, `weekRange`, `resolveTimeZone`, `ChangeEmitter`.
**Produkuje:** `WeekTotals`, `GoalsService`, `createGoalsService`, `AppServices.goals`.

- [ ] Testy G1–G5 w `goals.test.ts`.
  - G3: dwa serwisy (`'Europe/Warsaw'`, `'America/Los_Angeles'`) na tych samych `repos`.
  - G4: aktywna sesja zapisana przez `repos.sessions.save` bez `endedAt`, `startedAt = clock − 30 * MIN`.
  - G5: przez `createAppServices` (import z `./index.ts`), listener `vi.fn()` przez `goals.subscribe`; `toHaveBeenCalledTimes` po każdej operacji.
- [ ] `npx vitest run src/app/goals.test.ts` → FAIL.
- [ ] `goals.ts` wg „Reguły `app/`”: jedno `listAll`; `opts = { timeZone: resolveTimeZone(deps), now: deps.now() }`; suma `bySubjectMs` po dniach; do wyniku tylko wartości > 0.
- [ ] `index.ts`: `createAppServices` przekazuje `sessionEvents` do `createGoalsService`; `AppServices.goals`; `export * from './goals.ts'`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add weekly goals service`

## Krok 3: UI — `WeeklyGoalsPage`

**Pliki:** utwórz `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`; zmień `src/ui/App.tsx`.

- [ ] `WeeklyGoalsPage.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)`; helper `renderApp(seed?)` jak w `src/ui/summary/SummaryPage.test.tsx`; zapytania w `within(screen.getByRole('region', { name: 'Cele tygodniowe' }))`. Testy W1–W7:
  - pozycje: `within(getByRole('list', { name: 'Postęp celów' })).getAllByRole('listitem')`, treść przez `textContent` (`toContain`);
  - pasek: `getByRole('progressbar', { name: 'Matematyka' }).getAttribute('aria-valuenow')`;
  - W4: przedmiot z celem utworzony, sesja zapisana, potem `services.subjects.archive(id)` w `seed`;
  - W5: start i stop w regionie „Sesja” jak V4 w `src/ui/activity/ActivityPage.test.tsx` (`advance(45 * MIN)` przed „Stop”), potem `findByText` w regionie „Cele tygodniowe”;
  - W6: po wyrenderowaniu `await act(() => services.subjects.update(id, { name, color, weeklyGoalMinutes: 30 }))`; potem `findByRole('progressbar', { name })`;
  - W7: `vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(...)` w `seed`.
- [ ] `npx vitest run src/ui/goals` → FAIL.
- [ ] `WeeklyGoalsPage.tsx`:
  - Wczytanie: `useEffect` z flagą anulowania i licznikiem żądań, `goals.getWeek()`, ponowne wczytanie po `goals.subscribe`, wypisanie w cleanup (wzorzec `SummaryPage`). Stany: `week`, `loadError`.
  - Przedmioty: `useSubjectList()`; błąd listy przedmiotów też daje komunikat wczytania.
  - Lista: `goalProgress(subjects, week.bySubjectMs)`; klucz pozycji `subjectId`; procent `Math.round(ratio * 100)`; szerokość paska `${Math.min(ratio, 1) * 100}%` w `style`.
- [ ] `App.tsx`: nagłówek, `<TimerPanel />`, `<WeeklyGoalsPage />`, `<ActivityPage />`, `<SummaryPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (dotychczasowe + W1–W7); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add weekly goals view`

## Krok 4: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Sekcja i karta jak `.summary-section` / `.summary-card`; zakres tygodnia jak `.summary-range`; pusty stan jak `.summary-empty`. Nowe klasy z prefiksem `goals-`.
- [ ] Pozycja: wiersz 1 — kropka, nazwa (obcięcie `text-overflow: ellipsis`), czas „x / cel” i procent `tabular-nums` do prawej; wiersz 2 — tor paska jak w podziale podsumowania (`var(--surface-muted)`, 8 px, `border-radius: 4px`) z wypełnieniem w kolorze przedmiotu; „Cel osiągnięty” małą czcionką pod paskiem, kolorem tekstu (nie samym kolorem).
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/types.ts src/domain/summary.ts src/domain/calendar.ts src/domain/subject.ts src/app/summary.ts src/ui/format.ts src/ui/subjects src/ui/summary` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): sprawdzenie ręczne z kryteriów akceptacji. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style weekly goals view`
- [ ] Push gałęzi `t10-weekly-goal` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista D1–D5, G1–G5, W1–W7 z nazwami testów.
