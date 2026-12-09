# T07 — Widok podsumowań czasu nauki

**Status:** done (PR #25, review Architekta 2026-12-09)

## Cel

Użytkownik widzi łączny czas nauki dziś, w ostatnich 7 dniach, w ostatnich 30 dniach i łącznie, a dla wybranego okresu podział na przedmioty (czas, udział, pasek). Widok odświeża się po każdej zmianie sesji i przedmiotu, bez przeładowania strony.

## Kontekst

- Agregacja już istnieje: `periodSummary` i `Period` (`src/domain/summary.ts`, `src/domain/types.ts`); okresy kroczące: `7d` = dziś i 6 poprzednich dni, `30d` = dziś i 29 poprzednich, `all` = od dnia najwcześniejszej sesji (bez sesji: dziś).
- Sesje zarchiwizowanych i nieistniejących przedmiotów liczą się w sumach: `PLAN.md` → „Przypadki brzegowe”.
- Wzorce: serwis z `ChangeEmitter` i strefa `AppDeps.timeZone` (`docs/tasks/T06-heatmap.md`), `useSubjectList`, komunikat błędu wczytania (`docs/tasks/T05b-manual-sessions.md`).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T07.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). Paski: kolor przedmiotu jako identyfikacja, tekst (nazwa, czas, udział) w kolorach tekstu (skill `dataviz`).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T07-summary.plan.md`](T07-summary.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/breakdown.ts — czyste funkcje
export type SubjectShare = { subjectId: string; ms: number; share: number }; // share w [0, 1]
export function subjectBreakdown(bySubjectMs: Record<string, number>): SubjectShare[];
// tylko ms > 0; sort: ms malejąco, przy remisie subjectId rosnąco; share = ms / suma ms; {} → []

// src/app/timeZone.ts — wydzielone z app/activity.ts
export function resolveTimeZone(deps: AppDeps): string; // deps.timeZone?.() ?? strefa z Intl

// src/app/summary.ts
export const SUMMARY_PERIODS: readonly Period[]; // ['today', '7d', '30d', 'all']
export type SummaryOverview = Record<Period, PeriodSummary>;
export type SummaryService = {
  getOverview(): Promise<SummaryOverview>;
  subscribe(listener: () => void): () => void;
};
export function createSummaryService(deps: AppDeps, events: ChangeEmitter): SummaryService;

// src/app/index.ts
export type AppServices = { subjects; timer; sessions; activity; summary: SummaryService; now };
// createAppServices przekazuje do createSummaryService ten sam ChangeEmitter sesji
```

Reguły `app/`:

- `getOverview`: jedno `repos.sessions.listAll()` (także aktywna sesja, liczona do `now`), potem `periodSummary(sessions, period, { timeZone: resolveTimeZone(deps), now: deps.now() })` dla każdego z `SUMMARY_PERIODS`.
- `activity.ts` używa `resolveTimeZone` z `./timeZone.ts` (zachowanie bez zmian).
- `subscribe` = `events.subscribe`.

Reguły UI (`src/ui/summary/SummaryPage.tsx`):

- `App` renderuje kolejno: nagłówek, `<TimerPanel />`, `<ActivityPage />`, `<SummaryPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- Sekcja `aria-labelledby` z nagłówkiem „Podsumowanie”. Dane z `summary.getOverview()` w `useEffect` (flaga anulowania, licznik żądań, ponowne wczytanie po `summary.subscribe`, wypisanie w cleanup). Nazwy i kolory przedmiotów z `useSubjectList()`.
- Kafelki (`<dl>`, para `<dt>` + `<dd>`): „Dziś”, „Ostatnie 7 dni”, „Ostatnie 30 dni”, „Łącznie” → `formatDuration(totalMs)`.
- Wybór okresu podziału: grupa przycisków (`role="group"`, `aria-label="Okres"`) „Dziś”, „7 dni”, „30 dni”, „Łącznie” z `aria-pressed`; domyślnie „7 dni”.
- Pod wyborem zakres okresu: `formatDateKey(from)` dla `from = to`, inaczej `${formatDateKey(from)}–${formatDateKey(to)}`.
- Podział: `<ul aria-label="Podział na przedmioty">` z `subjectBreakdown(overview[okres].bySubjectMs)`. Pozycja: kropka koloru (`aria-hidden`), nazwa, pasek (`aria-hidden`, szerokość `ms / ms pierwszej pozycji × 100%`, kolor przedmiotu), `formatDuration(ms)`, udział `${Math.round(share * 100)}%`.
  - Przedmiot zarchiwizowany: nazwa + „ (archiwum)”. Brak przedmiotu o tym `id`: „Nieznany przedmiot”, kolor `var(--border-strong)`.
- Pusty podział wybranego okresu: „Brak nauki w tym okresie.”
- Nieudane wczytanie sesji lub przedmiotów → „Nie udało się wczytać danych. Odśwież stronę.” (`role="alert"`).

## Pliki

Utwórz:

- `src/domain/breakdown.ts`, `src/domain/breakdown.test.ts`
- `src/app/timeZone.ts`, `src/app/summary.ts`, `src/app/summary.test.ts`
- `src/ui/summary/SummaryPage.tsx`, `src/ui/summary/SummaryPage.test.tsx`

Zmień:

- `src/domain/index.ts`
- `src/app/activity.ts` (tylko import `resolveTimeZone`), `src/app/index.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności; paski w HTML/CSS.
- Bez zmian: `src/storage/`, `src/main.tsx`, `vite.config.ts`, `src/domain/summary.ts`, `src/domain/types.ts`, `src/domain/activity.ts`, `src/domain/calendar.ts`, `src/ui/format.ts`.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`, wyjątek: S3), `clock = Date.UTC(2026, 5, 14, 12, 0)`, `createMemoryRepositories()`, `newId` z licznika.
- Istniejące testy zielone bez zmian; zawężenie zapytań przez `within(region)` dozwolone.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/summary.ts src/domain/types.ts src/domain/activity.ts src/domain/calendar.ts src/ui/format.ts` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): kafelki i podział po dodaniu/usunięciu sesji i po timerze bez przeładowania; zmiana okresu; zmiana nazwy i koloru przedmiotu widoczna w podziale; brak poziomego przewijania strony. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane S2/P2: przedmioty A „Matematyka” i B „Fizyka”; sesje: A 30 min dziś, B 60 min `today − 3`, A 45 min `today − 10`, B 20 min `today − 40` (każda w południe UTC).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| B1 | domain | `subjectBreakdown({})`; `{ a: 0 }` | `[]`; `[]` |
| B2 | domain | `{ a: 30 min, b: 90 min, c: 0 }` | `[b (share 0.75), a (0.25)]` |
| B3 | domain | `{ y: 10, x: 10 }` | kolejność `x`, `y` |
| S1 | app | brak sesji | 4 okresy: `totalMs` 0, `bySubjectMs` `{}`, `from = to = '2026-06-14'` |
| S2 | app | dane S2/P2 | `today` 30 min; `7d` 90 min; `30d` 135 min (A 75, B 60); `all` 155 min, `from` = `today − 40` |
| S3 | app | sesja `Date.UTC(2026, 5, 13, 23, 30)`–`Date.UTC(2026, 5, 14, 0, 30)`; strefa `Europe/Warsaw`, potem `America/Los_Angeles` | `today` 60 min; `today` 0 i `7d` 60 min |
| S4 | app | aktywna sesja od `clock − 30 min` | `today` 30 min |
| S5 | app | `createAppServices`: listener `summary.subscribe`; `timer.start` → `timer.stop`; `sessions.add` | listener wywołany po każdym zapisie |
| P1 | ui | brak sesji | 4 kafelki `0 min`; „Brak nauki w tym okresie.”; przycisk „7 dni” z `aria-pressed="true"` |
| P2 | ui | dane S2/P2 | kafelki `30 min`, `1 h 30 min`, `2 h 15 min`, `2 h 35 min`; podział: Fizyka `1 h` `67%`, potem Matematyka `30 min` `33%`; zakres `08.06.2026–14.06.2026` |
| P3 | ui | dane S2/P2, klik „30 dni” | „30 dni” `aria-pressed="true"`; Matematyka `1 h 15 min` `56%`, potem Fizyka `1 h` `44%` |
| P4 | ui | sesja przedmiotu zarchiwizowanego i sesja z nieistniejącym `subjectId` | „Fizyka (archiwum)”; „Nieznany przedmiot” |
| P5 | ui | start w `TimerPanel`, +45 min, stop (całe `App`) | kafelek „Dziś” `45 min` bez przeładowania |
| P6 | ui | `services.subjects.update` zmienia nazwę przedmiotu z sesją | nowa nazwa w podziale bez przeładowania |
| P7 | ui | `repos.sessions.listAll` rzuca (`mockRejectedValue`) | „Nie udało się wczytać danych. Odśwież stronę.” w regionie „Podsumowanie” |

Zapytania w testach UI: `within(screen.getByRole('region', { name: 'Podsumowanie' }))`; kafelek przez `getByText('Dziś', { selector: 'dt' }).nextElementSibling`; pozycje podziału przez `within(getByRole('list', { name: 'Podział na przedmioty' })).getAllByRole('listitem')`.

## Review Focus

- Jedno `listAll` na wczytanie; strefa tylko przez `resolveTimeZone`.
- Udział i szerokość paska liczone z ms (bez zaokrąglania przed dzieleniem); przy jednym przedmiocie pasek 100%.
- Nazwa i kolor z `useSubjectList` (reakcja na zmianę przedmiotu bez ponownego wczytania sesji).
- Zarchiwizowane i nieznane przedmioty widoczne w podziale i w sumach.
