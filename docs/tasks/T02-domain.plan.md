# T02 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki E1–E21, ograniczenia, kryteria): [`T02-domain.md`](T02-domain.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Pracuj skillem `tdd`; kroki odhaczaj w opisie PR.

**Cel:** czyste funkcje domeny w `src/domain/` wg sekcji „Kontrakty” specyfikacji.
**Stack:** TypeScript, Vitest, `date-fns`, `@date-fns/tz`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty”. Importy wewnątrz domeny przez `./plik.ts`.
- Każdy test podaje `timeZone` jawnie; instanty w testach budowane przez `Date.UTC(...)`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('E4: splits midnight-crossing session evenly', ...)`.
- Stała pomocnicza w testach: `const WAW = 'Europe/Warsaw'; const MIN = 60_000; const H = 60 * MIN;`.
- Fabryka sesji w każdym pliku testów (lokalnie, nie eksportowana): `session(p: Partial<StudySession>): StudySession` z domyślnymi `id: 's1'`, `subjectId: 'a'`, `pausedMs: 0`, `source: 'manual'`.

## Krok 0: zależności

- [ ] `git switch main` ; `git pull` ; `git switch -c t02-domain`
- [ ] `npm install date-fns @date-fns/tz`
- [ ] `npm test` → 1 test zielony (smoke z T01).
- [ ] Commit: `chore: add date-fns and @date-fns/tz`

## Krok 1: typy

**Pliki:** utwórz `src/domain/types.ts`.
**Produkuje:** `Subject`, `StudySession`, `DateKey`, `DailySummary` (wg `PLAN.md` → „Model danych”) oraz `Period`, `PeriodSummary`, `HeatmapCell`, `AggregateOptions` (wg „Kontrakty”).

- [ ] Napisz typy (sam kod typów, bez testów — sprawdza je kompilator).
- [ ] `npm run typecheck` → 0 błędów.
- [ ] Commit: `feat(domain): add domain types`

## Krok 2: czas lokalny

**Pliki:** utwórz `src/domain/time.ts`, `src/domain/time.test.ts`.
**Produkuje:** `toDateKey`, `startOfDay`, `addDays`, `dateRange`.

- [ ] Testy (czerwone):
  - `E8`: `toDateKey(Date.UTC(2026, 5, 30, 22, 30), WAW)` → `'2026-07-01'`; z `'UTC'` → `'2026-06-30'`.
  - `E6`: `startOfDay('2026-03-30', WAW) - startOfDay('2026-03-29', WAW)` → `23 * H`.
  - `E7`: `startOfDay('2026-10-26', WAW) - startOfDay('2026-10-25', WAW)` → `25 * H`.
  - `addDays('2026-12-31', 1)` → `'2027-01-01'`; `addDays('2026-03-01', -1)` → `'2026-02-28'`.
  - `dateRange('2026-12-30', '2027-01-02')` → 4 elementy; `E20` (część): `dateRange('2026-01-02', '2026-01-01')` → `[]`.
- [ ] `npx vitest run src/domain/time.test.ts` → FAIL (brak modułu).
- [ ] Implementacja:
  - `toDateKey`: `format(new TZDate(instant, timeZone), 'yyyy-MM-dd')`.
  - `startOfDay`: `new TZDate(y, m - 1, d, timeZone).getTime()` z rozbitego `DateKey`.
  - `addDays`, `dateRange`: arytmetyka kalendarzowa niezależna od strefy (np. przez `Date.UTC`); bez `new Date('YYYY-MM-DD')` i bez `Date.now()`.
- [ ] `npx vitest run src/domain/time.test.ts` → PASS.
- [ ] Commit: `feat(domain): add local day helpers`

## Krok 3: sesje

**Pliki:** utwórz `src/domain/session.ts`, `src/domain/session.test.ts`.
**Konsumuje:** `toDateKey`, `startOfDay`, `addDays` z kroku 2.
**Produkuje:** `LONG_SESSION_MS`, `effectiveMs`, `isLongSession`, `splitByDay`.

- [ ] Testy (czerwone): `E4`, `E5`, `E10`, `E11`, `E12`, `E13`, `E18`, `E21` (część: zamrożona sesja). Wartości z tabeli specyfikacji. Dla `E4`/`E5`: start `Date.UTC(2026, 5, 14, 21, 30)` (23:30 w Warszawie), koniec +1 h → części `[{ date: '2026-06-14', ms: 30*MIN }, { date: '2026-06-15', ms: 30*MIN }]` (E5: po `20*MIN`).
- [ ] `npx vitest run src/domain/session.test.ts` → FAIL.
- [ ] Implementacja `splitByDay`:
  1. `eff = effectiveMs(s, now)`; `eff === 0` → `[]`.
  2. `end = s.endedAt ?? s.pausedAt ?? now`; `wall = end - s.startedAt`.
  3. Dla każdego dnia od `toDateKey(start)` do `toDateKey(end)`: `overlap = min(end, startOfDay(addDays(d, 1))) - max(start, startOfDay(d))`; `ms = Math.floor(eff * overlap / wall)`.
  4. Reszta `eff - suma` dodana do ostatniego elementu.
- [ ] `npx vitest run src/domain/session.test.ts` → PASS.
- [ ] Commit: `feat(domain): add session duration and day split`

## Krok 4: podsumowania

**Pliki:** utwórz `src/domain/summary.ts`, `src/domain/summary.test.ts`.
**Konsumuje:** `splitByDay`, `dateRange`, `addDays`, `toDateKey`.
**Produkuje:** `dailySummaries`, `periodSummary`.

- [ ] Testy (czerwone): `E1`, `E2`, `E3` (część: zera), `E9`, `E17`, `E19`, `E20`, `E21` (część: zamrożona tablica). Dodatkowo `periodSummary('7d')` → `from = addDays(dziś, -6)`, `to = dziś`.
- [ ] `npx vitest run src/domain/summary.test.ts` → FAIL.
- [ ] Implementacja: `dailySummaries` buduje mapę `DateKey → DailySummary` z `dateRange(from, to)` (wszystkie dni z zerami), potem dodaje części `splitByDay` z dni w zakresie. `periodSummary` wyznacza `from`/`to` wg reguł specyfikacji i sumuje wynik `dailySummaries`.
- [ ] `npx vitest run src/domain/summary.test.ts` → PASS.
- [ ] Commit: `feat(domain): add daily and period summaries`

## Krok 5: heatmapa i streak

**Pliki:** utwórz `src/domain/activity.ts`, `src/domain/activity.test.ts`.
**Konsumuje:** `DailySummary`, `addDays`.
**Produkuje:** `DEFAULT_LEVEL_THRESHOLDS_MIN`, `heatmap`, `currentStreak`, `longestStreak`.

- [ ] Testy (czerwone): `E3` (część: `level: 0`), `E14`, `E15`, `E16`; `longestStreak` dla wzorca dni `[>0, >0, 0, >0, >0, >0, 0]` → `3`; `currentStreak([], dziś)` → `0`.
- [ ] `npx vitest run src/domain/activity.test.ts` → FAIL.
- [ ] Implementacja: `currentStreak` idzie od `today` wstecz przez `addDays(-1)` po mapie `date → totalMs` (dziś = 0 → start od wczoraj).
- [ ] `npx vitest run src/domain/activity.test.ts` → PASS.
- [ ] Commit: `feat(domain): add heatmap levels and streaks`

## Krok 6: eksporty i domknięcie

**Pliki:** zmień `src/domain/index.ts`; usuń `src/domain/smoke.test.ts`.

- [ ] `index.ts` reeksportuje całe publiczne API z „Kontrakty” (`export * from './types.ts'` itd.).
- [ ] `git rm src/domain/smoke.test.ts`
- [ ] `npm test` ; `npm run typecheck` ; `npm run lint` ; `npm run build` → wszystko zielone.
- [ ] Dwa sprawdzenia `Select-String` z „Kryteria akceptacji” specyfikacji → brak wyników.
- [ ] `git ls-files --eol src/domain` → same `i/lf`.
- [ ] Commit: `feat(domain): export domain API`
- [ ] Push gałęzi `t02-domain`, PR do `main` z raportem w formacie `AGENTS.md`; w sekcji „Kryteria akceptacji” lista E1–E21 z nazwą testu przy każdym.
