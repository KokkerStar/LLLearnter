# T26 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (kontrakty, reguły `dayPartTotals`, przypadki brzegowe, testy `T26-*`, ograniczenia, kryteria): [`T26-stats.md`](T26-stats.md). Skille: `tdd` (kroki 1–2), `vercel-react-best-practices` i `frontend-design` (krok 3). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** okno „Statystyki” z karty „Podsumowanie” (12 tygodni ze średnią, dni tygodnia, pora dnia), czyste funkcje w domenie, usługa `stats`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, teksty i etykiety dokładnie jak w „Kontrakty”; istniejące testy bez zmian.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T26-D8: assigns DST night session to night with full effective time', ...)`.
- Instanty w testach domeny: `startOfDay('2026-06-10', tz) + 21 * HOUR` tylko w dni bez zmiany czasu; w D8 instanty UTC wprost (`Date.UTC(2026, 2, 29, 0, 30)` = 01:30 w Warszawie, koniec `Date.UTC(2026, 2, 29, 2, 30)` = 04:30).
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t26-stats`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — `src/domain/stats.ts`

**Pliki:** utwórz `src/domain/stats.ts`, `src/domain/stats.test.ts`; zmień `src/domain/index.ts` (`export * from './stats.ts';` w kolejności alfabetycznej).

- [ ] Testy T26-D1–D11. `DailySummary` w D2/D5 budowane ręcznie (`{ date, totalMs, bySubjectMs: {} }`, daty z `addDays`).
- [ ] `npx vitest run src/domain/stats.test.ts` → FAIL.
- [ ] `dayPartOfHour`, `weeklyTotals` (grupy po 7 kolejnych dni; `from = addDays(firstMonday, 7 * w)`, `to = addDays(from, 6)`), `completedWeeksAverage`, `weekdayTotals` (`weekdayIndex(day.date)`).
- [ ] `dayPartTotals`: dla każdej sesji `end = endedAt ?? pausedAt ?? now`, `wall = end − startedAt` (≤ 0 → pomiń); część w oknie `[max(startedAt, from), min(end, to))`; czas efektywny części = `Math.floor(effectiveMs * wallIn / wall)` (cała sesja w oknie → `effectiveMs` bez zaokrąglenia); pętla po odcinkach: `next = min(partEnd, (Math.floor(t / QUARTER) + 1) * QUARTER)` gdzie `QUARTER = 15 * 60 * 1000`; pora z `Number(toLocalTime(t, tz).slice(0, 2))`; rozdział czasu efektywnego wg reguły ze specyfikacji (reszta do pory ostatniego odcinka).
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): weekly, weekday and day-part study stats`

## Krok 2: usługa — `src/app/stats.ts`

**Pliki:** utwórz `src/app/stats.ts`, `src/app/stats.test.ts`; zmień `src/app/index.ts`.

- [ ] Testy T26-A1–A3 (setup jak `src/app/goals.test.ts`: `createMemoryRepositories`, `createChangeEmitter`, `createSubjectService`; A2: sesje przez `repos.sessions.save`, archiwizacja przez `subjects.archive`; A3: `createAppServices(deps)`, `services.stats.subscribe(listener)`, `services.sessions.add(...)`).
- [ ] `npx vitest run src/app/stats.test.ts` → FAIL.
- [ ] `createStatsService` wg kontraktu (`resolveTimeZone(deps)`, `weekRange`, `dailySummaries`, `dayPartTotals`; `hasData = sessions.some((s) => effectiveMs(s, nowMs) > 0)`). `AppServices.stats` z `sessionEvents`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` → 0 błędów.
- [ ] Commit: `feat(app): stats service`

## Krok 3: okno „Statystyki”

**Pliki:** utwórz `src/ui/stats/StatsPanel.tsx`, `src/ui/stats/StatsPanel.test.tsx`; zmień `src/ui/summary/SummaryPage.tsx`, `src/ui/styles.css`.

- [ ] Testy T26-U1–U4 (render `App` jak w `SummaryPage.test.tsx`; klik „Statystyki” w regionie „Podsumowanie”, zapytania w `within(screen.getByRole('dialog', { name: 'Statystyki' }))`; U4: `vi.spyOn(services.stats, 'getOverview')` przed `render`, po wczytaniu ekranu `not.toHaveBeenCalled()`).
- [ ] `npx vitest run src/ui/stats` → FAIL.
- [ ] `StatsPanel`: efekt zależny od `active` i `stats` — gdy `active`: `load()` + `stats.subscribe(load)`, sekwencja żądań i flaga `cancelled` jak w `WeeklyGoalsPage`; gdy nieaktywny: nic. Formatowanie: `formatDuration`, daty `dd.mm` / `dd.mm.rrrr` z `DateKey` (jak `formatShortDate` / `formatDateKey` w `WeeklyGoalsPage` i `format.ts`).
- [ ] `SummaryPage`: `const [statsOpen, setStatsOpen] = useState(false)`; przycisk i `<Dialog open={statsOpen} labelledBy="stats-heading" onClose={() => setStatsOpen(false)}>` z `<StatsPanel active={statsOpen} />`.
- [ ] `styles.css`: `.stats-*` (wykres pionowy: siatka 12 kolumn `minmax(0, 1fr)`, obszar 120 px, linia średniej `border-top: 2px dashed var(--goal-line-color)`, `.is-current { opacity: 0.55; }`, podpisy `font-size: 0.6875rem`, `@media (max-width: 419px)` ukrywa podpisy parzystych kolumn; wiersze: etykieta / pasek `var(--accent)` na tle `var(--surface-muted)` / wartość `tabular-nums`); `.theme-options` w fieldsecie „Motyw”: `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));` (selektor ograniczony do pierwszego fieldsetu sekcji „Wygląd”, np. `.theme-fieldset:first-of-type .theme-options`).
- [ ] `npm test` → PASS; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): stats dialog from summary card`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie wg kryteriów akceptacji (360×740 i 1280×800, jasny i ciemny, sesje z kilku tygodni i różnych godzin — np. import pliku kopii): `scrollWidth`/`clientWidth` okna „Statystyki”, zrzuty okna i sekcji „Wygląd”.
- [ ] Push gałęzi `t26-stats`, PR do `main` z szablonu (raport + pakiet); w „Kryteria akceptacji” T26-D1–D11, A1–A3, U1–U4 z nazwami testów.
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
