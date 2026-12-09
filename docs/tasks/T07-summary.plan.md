# T07 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki B/S/P, ograniczenia, kryteria): [`T07-summary.md`](T07-summary.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–4 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** widok „Podsumowanie” z kafelkami okresów i podziałem na przedmioty — od funkcji podziału w `src/domain/` przez serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('S2: sums rolling periods and splits by subject', ...)`.
- Stałe testów: `MIN`, `HOUR`, `DAY = 24 * HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'` (wyjątek: S3). Fabryka `setup(tz)` jak w `src/app/activity.test.ts`.
- Dane S2/P2: sesja dnia `today − n` zaczyna się `clock − n * DAY − 2 * HOUR` i trwa podany czas (wszystkie kończą się przed `clock`, ten sam dzień w `Europe/Warsaw`); zapis przez `repos.sessions.save` z `source: 'manual'`, `pausedMs: 0`.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t07-summary`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — podział na przedmioty

**Pliki:** utwórz `src/domain/breakdown.ts`, `src/domain/breakdown.test.ts`; zmień `src/domain/index.ts`.
**Produkuje:** `SubjectShare`, `subjectBreakdown`.

- [ ] Testy B1–B3 (`share` przez `toBeCloseTo`).
- [ ] `npx vitest run src/domain/breakdown.test.ts` → FAIL.
- [ ] `breakdown.ts`: `Object.entries` → filtr `ms > 0` → suma → mapowanie `{ subjectId, ms, share: ms / suma }` → sort `b.ms − a.ms || (a.subjectId < b.subjectId ? −1 : 1)`.
- [ ] `index.ts`: dopisz `export * from './breakdown.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add subject breakdown`

## Krok 2: app — strefa i serwis podsumowań

**Pliki:** utwórz `src/app/timeZone.ts`, `src/app/summary.ts`, `src/app/summary.test.ts`; zmień `src/app/activity.ts`, `src/app/index.ts`.
**Konsumuje:** `periodSummary`, `Period`, `PeriodSummary`.
**Produkuje:** `resolveTimeZone`, `SUMMARY_PERIODS`, `SummaryOverview`, `SummaryService`, `createSummaryService`, `AppServices.summary`.

- [ ] `timeZone.ts`: przenieś `resolveTimeZone` z `activity.ts` (export). `activity.ts`: usuń lokalną funkcję, dodaj import z `./timeZone.ts`. `npx vitest run src/app/activity.test.ts` → A1–A6 PASS bez zmian testów.
- [ ] Testy S1–S5 w `summary.test.ts`.
  - S3: dwa serwisy (`'Europe/Warsaw'`, `'America/Los_Angeles'`) na tych samych `repos`.
  - S4: aktywna sesja zapisana przez `repos.sessions.save` bez `endedAt`, `startedAt = clock − 30 * MIN`.
  - S5: przez `createAppServices` (import z `./index.ts`), listener `vi.fn()` przez `summary.subscribe`; `toHaveBeenCalledTimes` po każdej operacji.
- [ ] `npx vitest run src/app/summary.test.ts` → FAIL.
- [ ] `summary.ts` wg „Reguły `app/`”: `SUMMARY_PERIODS = ['today', '7d', '30d', 'all'] as const satisfies readonly Period[]`; wynik budowany pętlą po `SUMMARY_PERIODS`.
- [ ] `index.ts`: `createAppServices` przekazuje `sessionEvents` do `createSummaryService`; `AppServices.summary`; `export * from './summary.ts'` i `'./timeZone.ts'`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add period summary service`

## Krok 3: UI — `SummaryPage`

**Pliki:** utwórz `src/ui/summary/SummaryPage.tsx`, `src/ui/summary/SummaryPage.test.tsx`; zmień `src/ui/App.tsx`.

- [ ] `SummaryPage.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)`; helper `renderApp(seed?)` jak w `src/ui/activity/ActivityPage.test.tsx` (z `timeZone`); zapytania w `within(screen.getByRole('region', { name: 'Podsumowanie' }))`. Testy P1–P7. Zapytania sprawdzone prototypem:
  - kafelek: `getByText('Dziś', { selector: 'dt' }).nextElementSibling?.textContent`;
  - okres: `getByRole('button', { name: '7 dni', pressed: true })`;
  - podział: `within(getByRole('list', { name: 'Podział na przedmioty' })).getAllByRole('listitem')`, treść pozycji przez `textContent` (`toContain`).
  - P4: przedmiot „Fizyka” utworzony i zarchiwizowany przez `services.subjects` w `seed`; druga sesja z `subjectId: 'missing'`.
  - P5: start i stop w regionie „Sesja” jak V4 w `ActivityPage.test.tsx` (`advance(45 * MIN)` przed „Stop”), potem `findByText` w kafelku „Dziś”.
  - P6: po wyrenderowaniu `await act(() => services.subjects.update(id, { ... }))` z nową nazwą; potem `findByText` nowej nazwy w liście.
  - P7: `vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(...)` w `seed`.
- [ ] `npx vitest run src/ui/summary` → FAIL.
- [ ] `SummaryPage.tsx`:
  - Wczytanie: `useEffect` z flagą anulowania i licznikiem żądań, `summary.getOverview()`, ponowne wczytanie po `summary.subscribe`, wypisanie w cleanup (wzorzec `ActivityPage`). Stany: `overview`, `loadError`, `period` (domyślnie `'7d'`).
  - Przedmioty: `useSubjectList()`; `Map` `id → Subject` budowana raz na render; błąd listy przedmiotów też daje komunikat wczytania.
  - Etykiety okresów jako stałe modułu: kafelki `{ today: 'Dziś', '7d': 'Ostatnie 7 dni', '30d': 'Ostatnie 30 dni', all: 'Łącznie' }`, przyciski `{ today: 'Dziś', '7d': '7 dni', '30d': '30 dni', all: 'Łącznie' }`.
  - Podział: `subjectBreakdown(overview[period].bySubjectMs)`; `maxMs = breakdown[0]?.ms`; szerokość paska `${(item.ms / maxMs) * 100}%` w `style`.
  - Klucz pozycji: `subjectId`.
- [ ] `App.tsx`: nagłówek, `<TimerPanel />`, `<ActivityPage />`, `<SummaryPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (dotychczasowe + P1–P7); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add summary view`

## Krok 4: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Kafelki: ta sama siatka co statystyki aktywności (2 × 2 na telefonie, 4 w rzędzie od 560 px); wartości `tabular-nums`.
- [ ] Grupa okresów: przyciski w jednym rzędzie, `[aria-pressed="true"]` wyróżniony kolorem akcentu (istniejące zmienne); zakres okresu małą czcionką `var(--text-muted)`.
- [ ] Pozycja podziału: wiersz 1 — kropka, nazwa (z obcięciem `text-overflow: ellipsis`), czas i udział `tabular-nums` do prawej; wiersz 2 — tor paska (`var(--surface-muted)`, wysokość 8 px, `border-radius: 4px`) z paskiem w kolorze przedmiotu.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/summary.ts src/domain/types.ts src/domain/activity.ts src/domain/calendar.ts src/ui/format.ts` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): sprawdzenie ręczne z kryteriów akceptacji. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style summary view`
- [ ] Push gałęzi `t07-summary` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista B1–B3, S1–S5, P1–P7 z nazwami testów.
