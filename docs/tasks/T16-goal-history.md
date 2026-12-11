# T16 — Historia celów tygodniowych

**Status:** done (PR #48, review Architekta 2026-12-10)

## Cel

W sekcji „Cele tygodniowe” każdy aktywny przedmiot z celem pokazuje, pod paskiem bieżącego tygodnia, 8 ostatnich zakończonych tygodni: znacznik osiągnięty / nieosiągnięty dla każdego tygodnia i licznik „Ostatnie tygodnie: X z Y”. Historia liczy czas z sesji tak samo jak T10 i porównuje go z obecnym celem przedmiotu.

## Kontekst

- Cele z T10: `src/domain/goals.ts` (`weekRange`, `goalProgress`), `src/app/goals.ts` (`GoalsService.getWeek`), `src/ui/goals/WeeklyGoalsPage.tsx`; specyfikacja `docs/tasks/T10-weekly-goal.md` (tydzień pn–nd w strefie użytkownika, zarchiwizowane bez pozycji).
- Agregacja dni: `src/domain/summary.ts` (`dailySummaries`), `src/domain/time.ts` (`addDays`, `startOfDay`).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T16.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). `find-skills`: bez nowej biblioteki, nie dotyczy.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T16-goal-history.plan.md`](T16-goal-history.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run lint` przechodzi.

## Kontrakty

```ts
// src/domain/goals.ts
export const GOAL_HISTORY_WEEKS = 8;
export type PastWeek = {
  from: DateKey;               // poniedziałek
  to: DateKey;                 // niedziela
  endsAt: number;              // epoch ms początku poniedziałku po `to` (strefa użytkownika)
  bySubjectMs: Record<string, number>;
};
export type GoalWeek = { from: DateKey; to: DateKey; doneMs: number; met: boolean };
export type GoalHistory = {
  subjectId: string;
  goalMs: number;
  weeks: GoalWeek[];   // od najstarszego do najnowszego
  metCount: number;    // liczba `met` w `weeks`
};
export function goalHistory(subjects: Subject[], weeks: PastWeek[]): GoalHistory[];

// src/app/goals.ts — GoalsService dostaje
getPastWeeks(count: number): Promise<PastWeek[]>; // `count` zakończonych tygodni przed bieżącym, od najstarszego
```

Reguły domeny (`goalHistory`):

- Przedmioty jak w `goalProgress`: aktywne z `weeklyGoalMinutes`, w kolejności wejścia; `goalMs` z obecnego celu.
- Tydzień trafia do historii przedmiotu, gdy `subject.createdAt < week.endsAt` (tygodnie sprzed utworzenia przedmiotu pomijamy).
- `doneMs` = `bySubjectMs[subjectId] ?? 0`; `met` = `doneMs >= goalMs`.
- `weeks` posortowane jak wejście (od najstarszego); `metCount` = liczba `met`.

Reguły `app/` (`getPastWeeks`):

- `today` = `toDateKey(now(), tz)`; bieżący poniedziałek z `weekRange(today).from`; tydzień `i` (1…`count`) zaczyna się `addDays(poniedziałek, −7·i)`.
- Jeden odczyt `repos.sessions.listAll()` i jedno `dailySummaries` dla całego zakresu, sumy per tydzień i przedmiot (tylko `ms > 0`, jak `getWeek`); `endsAt` = `startOfDay(addDays(to, 1), tz)`.

Reguły UI (`WeeklyGoalsPage`):

- Wczytanie `goals.getPastWeeks(GOAL_HISTORY_WEEKS)` razem z `getWeek` (to samo `load`, `subscribe` i sekwencja żądań); `goalHistory(subjects, pastWeeks)` liczone w komponencie, więc zmiana celu w przedmiotach od razu przelicza historię.
- Pod paskiem pozycji: lista `<ol aria-label="Historia: {nazwa}">` ze znacznikami tygodni (kwadraty w rzędzie, od najstarszego po lewej). Osiągnięty: wypełniony kolorem przedmiotu; nieosiągnięty: tylko obrys. Każdy znacznik ma `title` i tekst `visually-hidden`: „{DD.MM}–{DD.MM.RRRR}: {done} / {goal}, osiągnięty” albo „…, nieosiągnięty”.
- Obok: „Ostatnie tygodnie: {metCount} z {weeks.length}”. Gdy `weeks` puste (przedmiot z tego tygodnia): „Brak zakończonych tygodni.” bez listy.
- Pod listą celów, raz: „Historia według obecnego celu.” (mała czcionka), tylko gdy jest co najmniej jedna pozycja.
- Błąd `getPastWeeks` → ten sam komunikat co błąd `getWeek` („Nie udało się wczytać danych. Odśwież stronę.”).
- 360 px: 8 znaczników i licznik mieszczą się bez poziomego przewijania (zawijanie licznika pod znaczniki dozwolone).

Test ID: prefiks `T16-`.

## Pliki

Zmień: `src/domain/goals.ts`, `src/domain/goals.test.ts`, `src/app/goals.ts`, `src/app/goals.test.ts`, `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności. Model danych (`Subject`, `StudySession`), storage i kopia bez zmian; historia liczona, nie zapisywana.
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/storage/`, `src/domain/summary.ts`, `src/domain/session.ts`, `src/domain/time.ts`, `src/app/sessions.ts`, `src/app/timer.ts`, `src/app/subjects.ts`, `src/ui/timer/`, `src/ui/sessions/`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/activity/`, `src/ui/topics/`, `src/ui/data/`.
- Istniejące testy T10 (D1–D5, G1–G5, W1–W7) zielone bez zmian.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`), `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela; bieżący tydzień 08.06–14.06), `createMemoryRepositories()`, `newId` z licznika.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/storage src/domain/summary.ts src/domain/session.ts src/domain/time.ts src/app/sessions.ts src/app/timer.ts src/app/subjects.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/activity src/ui/topics src/ui/data` — brak zmian.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop): przedmiot z celem i ręcznymi sesjami w poprzednich tygodniach → znaczniki i licznik zgodne z sesjami; zmiana celu przelicza historię bez przeładowania; nowy przedmiot → „Brak zakończonych tygodni.”; brak poziomego przewijania. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane: przedmioty A „Matematyka” (cel 60 min, `createdAt` 2026-01-01), B „Fizyka” (cel 120 min, `createdAt` 2026-05-27 10:00 UTC, środa); strefa `Europe/Warsaw`.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| T16-D1 | domain | `goalHistory([], weeks)`; przedmiot bez celu; zarchiwizowany z celem | `[]` w każdym przypadku |
| T16-D2 | domain | A cel 60; tygodnie: 60 min, 59 min, brak wpisu | `met` `[true, false, false]`, `doneMs` `[60, 59, 0]` min, `metCount` 1 |
| T16-D3 | domain | B `createdAt` w środę tygodnia 25.05–31.05; tygodnie 18.05–24.05, 25.05–31.05, 01.06–07.06 | `weeks` tylko 25.05–31.05 i 01.06–07.06 |
| T16-D4 | domain | B `createdAt` dokładnie = `endsAt` tygodnia 25.05–31.05 | tydzień 25.05–31.05 pominięty |
| T16-A1 | app | brak sesji, `getPastWeeks(8)` | 8 tygodni od `2026-04-13`–`2026-04-19` do `2026-06-01`–`2026-06-07`; `bySubjectMs` `{}`; `endsAt` ostatniego = `Date.UTC(2026, 5, 7, 22, 0)` |
| T16-A2 | app | sesja A niedziela 07.06 23:30 – poniedziałek 08.06 00:30 czasu lokalnego | tydzień 01.06–07.06: `{ A: 30 min }`; bieżącego tygodnia brak w wyniku |
| T16-A3 | app | `getPastWeeks(2)` przy `clock` = `Date.UTC(2026, 3, 5, 12, 0)` (nd, po zmianie czasu 29.03) | bieżący tydzień 30.03–05.04, wynik: 16.03–22.03 i 23.03–29.03; `endsAt` pierwszego = `Date.UTC(2026, 2, 22, 23, 0)`, drugiego = `Date.UTC(2026, 2, 29, 22, 0)` |
| T16-U1 | ui | A cel 60: sesje 70 min w tyg. 01.06–07.06, 30 min w tyg. 25.05–31.05 | „Ostatnie tygodnie: 1 z 8”; lista „Historia: Matematyka” ma 8 znaczników; ostatni z tekstem „01.06–07.06.2026: 1 h 10 min / 1 h, osiągnięty”, przedostatni „…: 30 min / 1 h, nieosiągnięty” |
| T16-U2 | ui | B (utworzony 27.05) bez sesji | „Ostatnie tygodnie: 0 z 2”, 2 znaczniki |
| T16-U3 | ui | przedmiot z celem utworzony w bieżącym tygodniu | „Brak zakończonych tygodni.”, brak listy |
| T16-U4 | ui | dane U1; `services.subjects.update` zmienia cel A na 30 min | „Ostatnie tygodnie: 2 z 8” bez przeładowania |
| T16-U5 | ui | dane U1; `sessions.add` sesji A 60 min w tyg. 18.05–24.05 | „Ostatnie tygodnie: 2 z 8” bez przeładowania |
| T16-U6 | ui | `goals.getPastWeeks` rzuca | „Nie udało się wczytać danych. Odśwież stronę.” w regionie „Cele tygodniowe” |
| T16-U7 | ui | dane U1 | „Historia według obecnego celu.” widoczne raz |

## Review Focus

- Granica tygodnia w strefie użytkownika: sesja z niedzieli na poniedziałek dzielona po dniach (A2), tydzień z DST (A3).
- Jeden odczyt sesji i jedno `dailySummaries` na całą historię (bez pętli `listAll` per tydzień).
- `createdAt` porównywane z `endsAt`, nie z `DateKey` (brak zależności UI od strefy).
- Kolor znaczników: kontrast obrysu nieosiągniętego tygodnia na jasnym tle; tekst dla czytników ekranu.
