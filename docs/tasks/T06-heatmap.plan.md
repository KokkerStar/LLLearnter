# T06 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki K/A/F/V, ograniczenia, kryteria): [`T06-heatmap.md`](T06-heatmap.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–5 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** widok „Aktywność” z mapą 53 tygodni i seriami — od funkcji kalendarza w `src/domain/` przez serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('K2: computes a 53-week range starting on Monday', ...)`.
- Stałe testów: `MIN`, `HOUR`, `DAY = 24 * HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela), `newId` z licznika, `timeZone: () => 'Europe/Warsaw'` (wyjątek: A2, A6).
- Raport w **opisie PR** (kryterium akceptacji).

## Krok 0: gałąź

- [ ] T05c zmergowane do `main` (T06 zależy od T05c).
- [ ] `git switch main` ; `git pull` ; `git switch -c t06-heatmap`
- [ ] `npm test` → wszystkie zielone; liczba testów zapisana w raporcie jako punkt wyjścia.

## Krok 1: domena — kalendarz tygodni

**Pliki:** utwórz `src/domain/calendar.ts`, `src/domain/calendar.test.ts`; zmień `src/domain/index.ts`.
**Produkuje:** `HeatmapColumn`, `weekdayIndex`, `heatmapRange`, `toWeekColumns`.

- [ ] Testy K1–K3. Helper testu `cells(from, to)` = `dateRange(from, to).map((date) => ({ date, totalMs: 0, level: 0 }))`.
- [ ] `npx vitest run src/domain/calendar.test.ts` → FAIL.
- [ ] `calendar.ts`:
  - `weekdayIndex`: `(new Date(Date.UTC(y, m − 1, d)).getUTCDay() + 6) % 7` (części `DateKey` z `split('-')`; strefa nie wpływa na wynik, bo liczone w UTC).
  - `heatmapRange`: `monday = addDays(today, −weekdayIndex(today))`; `from = addDays(monday, −7 * (weeks − 1))`; `to = today`.
  - `toWeekColumns`: tablica `[...Array(weekdayIndex(first)).fill(null), ...cells]`, dopełniona `null` do wielokrotności 7, pocięta po 7.
- [ ] `npx vitest run src/domain` → PASS.
- [ ] `index.ts`: dopisz `export * from './calendar.ts';`
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add heatmap calendar helpers`

## Krok 2: app — serwis aktywności

**Pliki:** utwórz `src/app/activity.ts`, `src/app/activity.test.ts`; zmień `src/app/subjects.ts` (tylko typ `AppDeps`), `src/app/index.ts`.
**Konsumuje:** krok 1, `dailySummaries`, `heatmap`, `currentStreak`, `longestStreak`, `toDateKey`, `addDays`.
**Produkuje:** `HEATMAP_WEEKS`, `ActivityOverview`, `ActivityService`, `createActivityService`, `AppServices.activity`.

- [ ] Testy A1–A6 w `activity.test.ts`. Fabryka: `events = createChangeEmitter()`, `activity = createActivityService({ repos, now: () => clock, newId, timeZone: () => tz }, events)`; sesje zapisywane przez `repos.sessions.save`.
  - A1: `overview.columns.flat().filter(Boolean)` ma 371 elementów, wszystkie `level: 0`.
  - A2: ta sama sesja, dwa serwisy (`'Europe/Warsaw'`, `'America/Los_Angeles'`); komórkę znajdź przez `columns.flat().find((c) => c?.date === '…')`.
  - A4: sesje po 30 min w południe UTC dni `today − 400`, `− 399`, `− 398`, `− 1`, `0` (`clock − n * DAY`).
  - A5: przez `createAppServices` (import z `./index.ts`), listener `vi.fn()` przez `activity.subscribe`; `toHaveBeenCalledTimes` po każdej operacji.
  - A6: deps bez `timeZone`; oczekiwane `today` liczone tym samym `Intl` w teście.
- [ ] `npx vitest run src/app` → FAIL.
- [ ] `subjects.ts`: `AppDeps` + `timeZone?: () => string`. Reszta pliku bez zmian.
- [ ] `activity.ts` wg „Reguły `app/activity.ts`”. Najwcześniejszy dzień: `toDateKey(min startedAt, timeZone)`; `start = earliest < from ? earliest : from` (porównanie tekstowe `DateKey`). Komórki zakresu: `summaries.filter((s) => s.date >= from)`.
- [ ] `index.ts`: `createAppServices` przekazuje `sessionEvents` do `createActivityService`; `AppServices.activity`; `export * from './activity.ts'`.
- [ ] `npx vitest run src/app` → PASS (z H7 i B1–B7 bez zmian).
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add activity overview service`

## Krok 3: UI — formatowanie

**Pliki:** zmień `src/ui/format.ts`, `src/ui/format.test.ts`.

- [ ] Testy F3, F4.
- [ ] `formatDuration`: `totalMin = Math.floor(ms / 60_000)`; `h = Math.floor(totalMin / 60)`, `m = totalMin % 60`; `h = 0` → `${m} min`; `m = 0` → `${h} h`; inaczej `${h} h ${m} min`.
- [ ] `formatDateKey`: `const [y, m, d] = date.split('-')` → `${d}.${m}.${y}` (bez `Date`).
- [ ] `npx vitest run src/ui/format.test.ts` → PASS.
- [ ] Commit: `feat(ui): add duration and date key formatting`

## Krok 4: UI — `ActivityPage`

**Pliki:** utwórz `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`; zmień `src/ui/App.tsx`, `src/ui/sessions/SessionsPage.test.tsx` (tylko R8).

- [ ] `ActivityPage.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)`; helper `renderApp(seed?)` jak w `SessionsPage.test.tsx`, z `timeZone: () => 'Europe/Warsaw'` w `createAppServices`; zapytania w `within(screen.getByRole('region', { name: 'Aktywność' }))`. Testy V1–V6.
  - Komórka: `await within(region).findByRole('cell', { name: '13.06.2026: 1 h 30 min' })`, poziom przez `getAttribute('data-level')`. (Sprawdzone prototypem: `<td>` z ukrytym wizualnie `<span>` daje taką nazwę w jsdom.)
  - Nagłówki: V1 `getAllByRole('rowheader')` → 7; V6 `getAllByRole('columnheader').map((h) => h.textContent)` → 12 skrótów, `[0]` `lip`, `[11]` `cze`.
  - V3: wartość liczby przez `getByText('Obecna seria').nextElementSibling?.textContent` (para `<dt>` + `<dd>`).
  - V4: start i stop w regionie „Sesja” jak W5 w `TimerPanel.test.tsx` (`advance(45 * MIN)` przed „Stop”), potem `findByRole('cell', { name: '14.06.2026: 45 min' })`.
  - V5: `vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(...)` w `seed` (przed renderem).
- [ ] `SessionsPage.test.tsx`, R8: w drugiej części `mockRejectedValueOnce` → `mockRejectedValue` dla `listAll` (nowy widok też woła `listAll` i zużyłby jedyne odrzucenie). Oczekiwania R8 bez zmian.
- [ ] `npx vitest run src/ui/activity` → FAIL.
- [ ] `ActivityPage.tsx`:
  - Wczytanie: `useEffect` z flagą anulowania i licznikiem żądań, `activity.getOverview(HEATMAP_WEEKS)`, ponowne wczytanie po `activity.subscribe`, wypisanie w cleanup (wzorzec `SessionsPage`). Stany: `overview`, `loadError`.
  - Przewinięcie: `ref` na kontenerze mapy; `useLayoutEffect` po pierwszym udanym wczytaniu ustawia `scrollLeft = scrollWidth` (jednorazowo, flaga w `useRef`).
  - Tabela wg „Reguły UI”. Wiersze budowane pętlą `for (let row = 0; row < 7; row++)` po `columns[col][row]`; klucz komórki `cell?.date ?? \`empty-${col}\``. Skrót miesiąca kolumny: pierwsza komórka kolumny z `date.endsWith('-01')` → `MONTHS[Number(date.slice(5, 7)) − 1]`.
  - Etykieta dnia jako stała w pętli: `const label = \`${formatDateKey(cell.date)}: ${formatDuration(cell.totalMs)}\``.
  - Liczby: `formatDays(n)` lokalnie w pliku (`n === 1 ? '1 dzień' : \`${n} dni\``).
- [ ] `App.tsx`: nagłówek, `<TimerPanel />`, `<ActivityPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (dotychczasowe + V1–V6).
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add activity heatmap view`

## Krok 5: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] `.visually-hidden` (wzorzec „sr-only”: `position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;`).
- [ ] Zmienne `--heat-0` … `--heat-4` (wartości ze specyfikacji); `td[data-level="N"]` → `background: var(--heat-N)`; komórka 12 × 12 px, `border-spacing: 2px`, `border-radius: 2px`; `[data-today="true"]` → `outline: 1px solid var(--text)`.
- [ ] Kontener mapy `overflow-x: auto`, `max-width: 100%`; widoczny `:focus-visible`. Nagłówki wierszy i miesięcy małą czcionką `var(--text-muted)`.
- [ ] Liczby (`<dl>`) w siatce 2 × 2 na 360 px, 4 w rzędzie na desktopie; wartości `tabular-nums`.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/activity.ts src/domain/summary.ts src/domain/session.ts src/domain/time.ts src/domain/types.ts` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): sprawdzenie ręczne z kryteriów akceptacji. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style activity heatmap`
- [ ] Push gałęzi `t06-heatmap`, PR do `main`; **raport w formacie `AGENTS.md` w opisie PR**, w „Kryteria akceptacji” lista K1–K3, A1–A6, F3–F4, V1–V6 z nazwami testów.
