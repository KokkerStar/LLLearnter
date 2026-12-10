# T16 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki `T16-*`, ograniczenia, kryteria): [`T16-goal-history.md`](T16-goal-history.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–4 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** historia celów — od `goalHistory` w `src/domain/goals.ts` przez `GoalsService.getPastWeeks` do znaczników tygodni i licznika w `WeeklyGoalsPage`.
**Stack:** TypeScript, React 19, `date-fns` + `@date-fns/tz`, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T16-D2: marks weeks met when done reaches goal', ...)`.
- Stałe testów: `MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`. Przedmioty z danymi ze specyfikacji zapisuj przez `repos.subjects.save` (jawne `createdAt`).
- Istniejące testy T10 zostają bez zmian.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t16-goal-history`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — `goalHistory`

**Pliki:** zmień `src/domain/goals.ts`, `src/domain/goals.test.ts`.

- [ ] Testy T16-D1–D4 (tygodnie jako literały `PastWeek`; `endsAt` liczone w teście przez `startOfDay(addDays(to, 1), 'Europe/Warsaw')`).
- [ ] `npx vitest run src/domain/goals.test.ts` → FAIL.
- [ ] `goals.ts`: `GOAL_HISTORY_WEEKS`, typy `PastWeek`, `GoalWeek`, `GoalHistory`; `goalHistory` filtruje przedmioty tym samym predykatem co `goalProgress` (wydziel wspólną funkcję w pliku), tygodnie przez `createdAt < endsAt`.
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add weekly goal history`

## Krok 2: app — `getPastWeeks`

**Pliki:** zmień `src/app/goals.ts`, `src/app/goals.test.ts`.

- [ ] Testy T16-A1–A3 (A3: osobny `setup` z `clock` z tabeli).
- [ ] `npx vitest run src/app/goals.test.ts` → FAIL.
- [ ] `getPastWeeks(count)`: `count <= 0` → `[]`; jeden `listAll`, jedno `dailySummaries(sessions, firstFrom, lastTo, { timeZone, now })`; przypisanie dnia do tygodnia przez indeks dnia (`Math.floor(i / 7)`, bo zakres zaczyna się w poniedziałek); `endsAt` przez `startOfDay(addDays(to, 1), tz)`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add past weeks to goals service`

## Krok 3: UI — znaczniki i licznik

**Pliki:** zmień `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`.

- [ ] Testy T16-U1–U7 (helper `renderApp` z pliku); U6: `vi.spyOn(services.goals, 'getPastWeeks').mockRejectedValue(...)` przed renderem; znaczniki przez `within(getByRole('list', { name: 'Historia: Matematyka' })).getAllByRole('listitem')`.
- [ ] `npx vitest run src/ui/goals` → FAIL.
- [ ] `load()`: `Promise.all([goals.getWeek(), goals.getPastWeeks(GOAL_HISTORY_WEEKS)])` w jednym żądaniu (ta sama sekwencja i obsługa błędu).
- [ ] `goalHistory(subjects, pastWeeks)` w renderze; mapa `subjectId → GoalHistory` dla pozycji z `goalProgress`.
- [ ] Tekst znacznika: `${DD.MM}–${formatDateKey(to)}: ${formatDuration(doneMs)} / ${formatDuration(goalMs)}, osiągnięty|nieosiągnięty` (format `DD.MM` jak w T15, lokalny helper).
- [ ] `npx vitest run src/ui` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): show weekly goal history`

## Krok 4: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] `.goals-history` (wiersz: lista znaczników + licznik, `flex-wrap`), `.goals-history-list` (`display: flex`, odstęp 4 px, bez punktorów), `.goals-history-mark` 14×14 px, `border-radius` 3 px, obrys 1.5 px w kolorze przedmiotu (przez `style={{ borderColor, backgroundColor }}` z komponentu; nieosiągnięty: tło przezroczyste), `.goals-history-count` i `.goals-history-note` małą czcionką `--text-muted`.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/storage src/domain/summary.ts src/domain/session.ts src/domain/time.ts src/app/sessions.ts src/app/timer.ts src/app/subjects.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/activity src/ui/topics src/ui/data` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop) wg kryteriów akceptacji; wynik w raporcie.
- [ ] Commit: `feat(ui): style weekly goal history`
- [ ] Push gałęzi `t16-goal-history` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista T16-D1–D4, T16-A1–A3, T16-U1–U7 z nazwami testów.
