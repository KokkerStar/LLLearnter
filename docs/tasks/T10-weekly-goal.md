# T10 — Postęp celu tygodniowego

**Status:** done (PR #32, review Architekta 2026-12-09)

## Cel

Użytkownik widzi, ile minut przepracował w bieżącym tygodniu (poniedziałek–niedziela) w każdym aktywnym przedmiocie z celem tygodniowym, na tle tego celu: czas, procent i pasek. Widok odświeża się po każdej zmianie sesji i przedmiotu, bez przeładowania strony.

## Kontekst

- Pole `weeklyGoalMinutes` istnieje w modelu (`PLAN.md` → „Model danych”) i formularzu przedmiotu (`src/ui/subjects/SubjectForm.tsx`, walidacja w `src/domain/subject.ts`).
- Agregacja dni: `dailySummaries` (`src/domain/summary.ts`); poniedziałek tygodnia: `weekdayIndex` (`src/domain/calendar.ts`); `toDateKey`, `addDays` (`src/domain/time.ts`).
- Wzorce: serwis z `ChangeEmitter` i `resolveTimeZone` (`docs/tasks/T07-summary.md`), `useSubjectList`, komunikat błędu wczytania i paski przedmiotów z `SummaryPage`.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T10.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). Pasek: kolor przedmiotu jako identyfikacja, tekst w kolorach tekstu (skill `dataviz`).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T10-weekly-goal.plan.md`](T10-weekly-goal.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/goals.ts — czyste funkcje
export function weekRange(today: DateKey): { from: DateKey; to: DateKey };
// from = poniedziałek tygodnia `today`, to = from + 6 dni (niedziela)

export type GoalProgress = { subjectId: string; goalMs: number; doneMs: number; ratio: number };
export function goalProgress(subjects: Subject[], bySubjectMs: Record<string, number>): GoalProgress[];
// tylko przedmioty bez `archivedAt` z `weeklyGoalMinutes !== undefined`; kolejność jak w `subjects`
// goalMs = weeklyGoalMinutes × 60 000; doneMs = bySubjectMs[id] ?? 0; ratio = doneMs / goalMs (bez górnego limitu)

// src/app/goals.ts
export type WeekTotals = { from: DateKey; to: DateKey; bySubjectMs: Record<string, number> };
export type GoalsService = {
  getWeek(): Promise<WeekTotals>;
  subscribe(listener: () => void): () => void;
};
export function createGoalsService(deps: AppDeps, events: ChangeEmitter): GoalsService;

// src/app/index.ts
export type AppServices = { subjects; timer; sessions; activity; summary; goals: GoalsService; now };
// createAppServices przekazuje do createGoalsService ten sam ChangeEmitter sesji
```

Reguły `app/`:

- `getWeek`: jedno `repos.sessions.listAll()` (także aktywna sesja, liczona do `now`); `today = toDateKey(deps.now(), resolveTimeZone(deps))`; zakres `weekRange(today)`; `bySubjectMs` = suma `bySubjectMs` z `dailySummaries(sessions, from, to, opts)`; tylko wartości > 0.
- `subscribe` = `events.subscribe`.

Reguły UI (`src/ui/goals/WeeklyGoalsPage.tsx`):

- `App` renderuje kolejno: nagłówek, `<TimerPanel />`, `<WeeklyGoalsPage />`, `<ActivityPage />`, `<SummaryPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- Sekcja `aria-labelledby` z nagłówkiem „Cele tygodniowe”. Dane z `goals.getWeek()` w `useEffect` (flaga anulowania, licznik żądań, ponowne wczytanie po `goals.subscribe`, wypisanie w cleanup). Przedmioty z `useSubjectList()`; lista = `goalProgress(subjects, week.bySubjectMs)`.
- Pod nagłówkiem zakres: `Tydzień ${formatDateKey(from)}–${formatDateKey(to)}`.
- Lista `<ul aria-label="Postęp celów">`. Pozycja: kropka koloru (`aria-hidden`), nazwa, pasek, tekst `${formatDuration(doneMs)} / ${formatDuration(goalMs)}`, procent `${Math.round(ratio * 100)}%`; przy `ratio >= 1` dodatkowo „Cel osiągnięty”.
- Pasek: element z `role="progressbar"`, `aria-label` = nazwa przedmiotu, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` = `Math.min(100, Math.round(ratio * 100))`; wypełnienie w kolorze przedmiotu, szerokość `Math.min(ratio, 1) × 100%`.
- Pusta lista: „Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.”
- Nieudane wczytanie sesji lub przedmiotów → „Nie udało się wczytać danych. Odśwież stronę.” (`role="alert"`).

## Pliki

Utwórz:

- `src/domain/goals.ts`, `src/domain/goals.test.ts`
- `src/app/goals.ts`, `src/app/goals.test.ts`
- `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`

Zmień:

- `src/domain/index.ts`, `src/app/index.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności; pasek w HTML/CSS.
- Bez zmian: `src/storage/`, `src/main.tsx`, `vite.config.ts`, `src/domain/types.ts`, `src/domain/summary.ts`, `src/domain/calendar.ts`, `src/domain/subject.ts`, `src/app/summary.ts`, `src/ui/format.ts`, `src/ui/subjects/`, `src/ui/summary/`.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`, wyjątek: G3), `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela), `createMemoryRepositories()`, `newId` z licznika.
- Istniejące testy zielone bez zmian; zawężenie zapytań przez `within(region)` dozwolone.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/types.ts src/domain/summary.ts src/domain/calendar.ts src/domain/subject.ts src/app/summary.ts src/ui/format.ts src/ui/subjects src/ui/summary` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): ustawienie celu w przedmiocie dodaje pozycję; timer i ręczna sesja zmieniają postęp bez przeładowania; przekroczenie celu pokazuje „Cel osiągnięty” i pełny pasek; brak poziomego przewijania strony. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane G2/W2: przedmioty A „Matematyka” (cel 120 min) i B „Fizyka” (cel 60 min); sesje A: 30 min `2026-06-14` i 45 min `2026-06-08`; B: 60 min `2026-06-07` (poprzedni tydzień); każda zaczyna się o 10:00 UTC (przed `clock`).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| D1 | domain | `weekRange('2026-06-14')` (nd); `'2026-06-08'` (pn) | oba: `2026-06-08`–`2026-06-14` |
| D2 | domain | `weekRange('2026-03-29')` (zmiana czasu); `weekRange('2027-01-01')` (pt) | `2026-03-23`–`2026-03-29`; `2026-12-28`–`2027-01-03` |
| D3 | domain | `goalProgress([], { a: 1 })` | `[]` |
| D4 | domain | A cel 120 (30 min), B bez celu (50 min), C zarchiwizowany z celem 60 (60 min), D cel 60 (brak w mapie) | `[A (goalMs 7 200 000, doneMs 1 800 000, ratio 0.25), D (goalMs 3 600 000, doneMs 0, ratio 0)]` |
| D5 | domain | A cel 60, 90 min | `ratio` 1.5 |
| G1 | app | brak sesji | `from '2026-06-08'`, `to '2026-06-14'`, `bySubjectMs` `{}` |
| G2 | app | dane G2/W2 | `bySubjectMs` `{ A: 75 min }` (B z poprzedniego tygodnia pominięte) |
| G3 | app | sesja A `Date.UTC(2026, 5, 7, 21, 30)`–`Date.UTC(2026, 5, 7, 22, 30)`; strefa `Europe/Warsaw`, potem `America/Los_Angeles` | `{ A: 30 min }` (tylko część poniedziałkowa); `{}` |
| G4 | app | aktywna sesja A od `clock − 30 min` | `{ A: 30 min }` |
| G5 | app | `createAppServices`: listener `goals.subscribe`; `timer.start` → `timer.stop`; `sessions.add` | listener wywołany po każdym zapisie |
| W1 | ui | przedmiot bez celu, brak sesji | „Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.”; „Tydzień 08.06.2026–14.06.2026” |
| W2 | ui | dane G2/W2 | Matematyka „1 h 15 min / 2 h”, „63%”, `aria-valuenow="63"`; potem Fizyka „0 min / 1 h”, „0%” |
| W3 | ui | A cel 60, sesja 90 min od `Date.UTC(2026, 5, 14, 10, 0)` | „150%”, „Cel osiągnięty”, `aria-valuenow="100"` |
| W4 | ui | zarchiwizowany przedmiot z celem i sesją | brak pozycji tego przedmiotu |
| W5 | ui | A cel 120 bez sesji; start w `TimerPanel` dla A, +45 min, stop (całe `App`) | Matematyka „45 min / 2 h” bez przeładowania |
| W6 | ui | `services.subjects.update` ustawia cel 30 min przedmiotowi bez celu | nowa pozycja bez przeładowania |
| W7 | ui | `repos.sessions.listAll` rzuca (`mockRejectedValue`) | „Nie udało się wczytać danych. Odśwież stronę.” w regionie „Cele tygodniowe” |

Zapytania w testach UI: `within(screen.getByRole('region', { name: 'Cele tygodniowe' }))`; pozycje przez `within(getByRole('list', { name: 'Postęp celów' })).getAllByRole('listitem')`; pasek przez `getByRole('progressbar', { name: 'Matematyka' })`.

## Review Focus

- Jedno `listAll` na wczytanie; strefa tylko przez `resolveTimeZone`; tydzień liczony od dnia lokalnego, nie od UTC.
- Procent i szerokość paska liczone z ms; pasek ograniczony do 100%, tekst nie.
- Cel, nazwa i kolor z `useSubjectList` (zmiana celu bez ponownego wczytania sesji).
- Zarchiwizowane przedmioty poza listą celów, ich sesje bez zmian w innych widokach.
