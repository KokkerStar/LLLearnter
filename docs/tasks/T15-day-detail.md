# T15 — Szczegóły wybranego dnia na heatmapie

**Status:** done (PR #46, review Architekta 2026-12-10)

## Cel

Pod heatmapą jest karta „Szczegóły dnia”. Kliknięcie lub stuknięcie komórki (albo strzałki na klawiaturze i przyciski „‹ ›” w karcie) wybiera dzień, a karta pokazuje jego łączny czas, podział na przedmioty i listę sesji z godzinami. Domyślnie wybrany jest dzisiejszy dzień. Karta odświeża się po każdej zmianie sesji i co minutę, gdy trwa sesja z timera.

## Kontekst

- Widok heatmapy z T06: `src/ui/activity/ActivityPage.tsx`, serwis `src/app/activity.ts`, domena `src/domain/activity.ts`, `calendar.ts`, `summary.ts` (`dailySummaries`), `session.ts` (`splitByDay`, `effectiveMs`), `breakdown.ts` (`subjectBreakdown`); specyfikacja `docs/tasks/T06-heatmap.md`.
- Wzór podziału na przedmioty (nazwa, kolor, „(archiwum)”, „Nieznany przedmiot”, %): `src/ui/summary/SummaryPage.tsx` (T07); lista przedmiotów przez `useSubjectList`.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T15 (zastępują decyzję T06 o braku akcji po dotknięciu komórki).
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). `find-skills`: bez nowej biblioteki; wzorzec klawiatury to „roving tabindex” z WAI-ARIA APG (grid), bez biblioteki.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T15-day-detail.plan.md`](T15-day-detail.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run lint` przechodzi.

## Kontrakty

```ts
// src/domain/time.ts
export function toLocalTime(instant: number, timeZone: string): string; // 'HH:mm', 24 h

// src/domain/dayDetail.ts
export type LocalMoment = { date: DateKey; time: string }; // time 'HH:mm'
export type DaySession = {
  sessionId: string;
  subjectId: string;
  status: 'finished' | 'running' | 'paused';
  start: LocalMoment;
  end?: LocalMoment;   // brak dla 'running' i 'paused'
  dayMs: number;       // część czasu efektywnego przypadająca na ten dzień, > 0
  note?: string;
};
export type DayDetail = {
  date: DateKey;
  totalMs: number;          // = suma dayMs = DailySummary.totalMs tego dnia
  bySubject: SubjectShare[]; // subjectBreakdown z części tego dnia
  sessions: DaySession[];    // startedAt rosnąco, przy remisie id rosnąco
};
export function dayDetail(sessions: StudySession[], date: DateKey, opts: AggregateOptions): DayDetail;

// src/app/activity.ts
export type ActivityOverview = { /* dotychczasowe */ from: DateKey; running: boolean };
// from = pierwszy dzień mapy (heatmapRange); running = istnieje sesja bez endedAt i bez pausedAt
export type ActivityService = { /* dotychczasowe */ getDay(date: DateKey): Promise<DayDetail> };
```

Reguły domeny:

- Sesja trafia do dnia, gdy `splitByDay` daje dla `date` część `ms > 0`; `dayMs` = ta część. Sesje z 0 ms w tym dniu pomijamy (zgodnie z komórką heatmapy).
- `status`: `endedAt` → `finished`; inaczej `pausedAt` → `paused`; inaczej `running`. `start` z `startedAt`, `end` z `endedAt` (w strefie `opts.timeZone`).
- Dzień bez sesji: `totalMs` 0, `bySubject` `[]`, `sessions` `[]`.

Reguły `app/`:

- `getDay(date)`: `repos.sessions.listAll()`, `dayDetail(sessions, date, { timeZone: resolveTimeZone(deps), now: now() })`.

Reguły UI:

- **Wybór dnia.** Każda komórka dnia ma w `<td>` przycisk `<button type="button">` z dotychczasowym tekstem „{data}: {czas}” i `aria-pressed` dla wybranego dnia; `data-level` i `data-today` zostają na `<td>`. Wybrana komórka ma wyraźną ramkę (inną niż obrys „dziś”). Puste komórki (`null`) bez przycisku.
- **Klawiatura („roving tabindex”).** Tylko przycisk wybranego dnia ma `tabIndex` 0, pozostałe −1. Strzałki: ↑/↓ = dzień wcześniej/później, ←/→ = 7 dni wcześniej/później; wybór od razu się zmienia i fokus przechodzi na nowy przycisk. Ruch poza zakres `[from, today]` nie robi nic.
- **Domyślny wybór i północ.** Stan wyboru: `DateKey | null`; `null` = dziś (`overview.today`). Wybór sprzed zakresu po odświeżeniu (`< from`) wraca do `null`.
- **Karta** `<section aria-labelledby>` pod mapą (w `activity-card`, nad legendą), nagłówek `h3`: „{dzień tygodnia}, {DD.MM.RRRR}” (pełna nazwa po polsku, np. „niedziela, 14.06.2026”), z dopiskiem „ (dziś)” dla dzisiejszego dnia. Obok przyciski „‹” i „›” z `aria-label` „Poprzedni dzień” / „Następny dzień”, wyłączone na granicach zakresu.
- **Zawartość karty:**
  1. „Łącznie: {formatDuration(totalMs)}”.
  2. Lista „Podział na przedmioty” jak w T07: kropka koloru, nazwa (zarchiwizowany z „ (archiwum)”, brak przedmiotu → „Nieznany przedmiot”), czas, udział %. Bez pasków.
  3. Lista „Sesje dnia”: „{start.time}–{end.time}”, nazwa przedmiotu, `formatDuration(dayMs)`, notatka (jeśli jest). Gdy `start.date` lub `end.date` ≠ wybrany dzień, przy tej godzinie dopisek „ ({DD.MM})”. Dla `running` zamiast końca „trwa”, dla `paused` „pauza”.
  - Dzień z 0 min: tylko „Brak nauki tego dnia.” (bez obu list).
- **Aktualizacja na żywo.** Karta wczytuje `getDay` przy zmianie wybranego dnia i po każdym zdarzeniu `activity.subscribe` (razem z mapą; sekwencja żądań jak w T06, wynik starszego żądania pomijany). Gdy `overview.running`, `ActivityPage` co 60 s wczytuje ponownie mapę i kartę; bez sesji w toku brak timera (mapa nie odświeża się sama o północy, jak w T06).
- **Błąd** `getDay`: w karcie „Nie udało się wczytać szczegółów dnia.” (`role="alert"`); mapa działa dalej.
- 360 px: karta bez poziomego przewijania; długie nazwy i notatki zawijają się.

Test ID: wszystkie litery są zajęte, więc przypadki T15 mają prefiks `T15-` (np. `T15-D1`).

## Pliki

Utwórz: `src/domain/dayDetail.ts`, `src/domain/dayDetail.test.ts`, `src/ui/activity/DayDetailCard.tsx`, `src/ui/activity/DayDetailCard.test.tsx`.

Zmień: `src/domain/time.ts`, `src/domain/time.test.ts`, `src/domain/index.ts`, `src/app/activity.ts`, `src/app/activity.test.ts`, `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności. Model danych, storage i kopia bez zmian.
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/storage/`, `src/domain/summary.ts`, `src/domain/session.ts`, `src/domain/activity.ts`, `src/domain/calendar.ts`, `src/app/sessions.ts`, `src/app/timer.ts`, `src/ui/timer/`, `src/ui/sessions/`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/goals/`, `src/ui/topics/`, `src/ui/data/`.
- Istniejące testy zielone; zmiana dozwolona tylko w zapytaniach V1–V6 (T06), jeśli przycisk w komórce zmienia sposób znalezienia `<td>`, i w A1 o nowe pola `from`, `running`. Każdą zmianę wymień w raporcie.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`), `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela), `createMemoryRepositories()`, `newId` z licznika; timer 60 s przez `vi.useFakeTimers({ shouldAdvanceTime: true })`.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/storage src/domain/summary.ts src/domain/session.ts src/domain/activity.ts src/domain/calendar.ts src/app/sessions.ts src/app/timer.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/topics src/ui/data` — brak zmian.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop): stuknięcie komórki z nauką pokazuje sesje i podział; „‹ ›” i strzałki zmieniają dzień; sesja przez północ widoczna w obu dniach z dopiskiem daty; timer uruchomiony → karta „dziś” rośnie co minutę bez przeładowania; brak poziomego przewijania karty. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane: przedmioty A „Matematyka” (#2563eb), B „Fizyka” (#16a34a); strefa `Europe/Warsaw` (UTC+2 w czerwcu).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| T15-D1 | domain | `toLocalTime(Date.UTC(2026,5,14,7,5), 'Europe/Warsaw')`; to samo dla `'America/Los_Angeles'` | `'09:05'`; `'00:05'` |
| T15-D2 | domain | dzień `'2026-06-13'`: sesja A 08:00–09:00 UTC z notatką „całki”, sesja B 10:00–10:30 UTC | `totalMs` 90 min; `bySubject` [A 60 min 2/3, B 30 min 1/3]; `sessions` [A `10:00–11:00` `finished` z `note`, B `12:00–12:30`] |
| T15-D3 | domain | sesja A 2026-06-13 21:30 – 2026-06-13 22:30 UTC (23:30–00:30 lokalnie); dni `'2026-06-13'` i `'2026-06-14'` | każdy dzień: jedna sesja, `dayMs` 30 min; `start` `{ '2026-06-13', '23:30' }`, `end` `{ '2026-06-14', '00:30' }` w obu |
| T15-D4 | domain | aktywna sesja od `now − 30 min`; druga w pauzie (`pausedAt`) | `status` `running` (bez `end`, `dayMs` 30 min) i `paused` |
| T15-D5 | domain | sesja zakończona z `startedAt` = `endedAt − pausedMs` (0 ms); dzień bez sesji | sesja pominięta; pusty dzień: `totalMs` 0, `[]`, `[]` |
| T15-D6 | domain | DST: dzień `'2026-03-29'` `Europe/Warsaw`, sesja 00:30–03:30 czasu lokalnego (2 h efektywnie) | `totalMs` 2 h; `start.time` `'00:30'`, `end.time` `'03:30'` |
| T15-D7 | domain | dla danych D2–D4: `dayDetail(...).totalMs` vs `dailySummaries(...)` tego dnia | równe |
| T15-A1 | app | `getOverview(53)` bez sesji; z aktywną sesją; z sesją w pauzie | `from` `'2025-06-09'`; `running` `false`, `true`, `false` |
| T15-A2 | app | dane D2 zapisane w repozytorium; `getDay('2026-06-13')` | wynik jak D2 |
| T15-U1 | ui | brak sesji | karta „niedziela, 14.06.2026 (dziś)”, „Brak nauki tego dnia.”; przycisk komórki 14.06 `aria-pressed="true"`, `tabIndex` 0; „Następny dzień” wyłączony |
| T15-U2 | ui | dane D2; klik komórki „13.06.2026: 1 h 30 min” | nagłówek „sobota, 13.06.2026”; „Łącznie: 1 h 30 min”; podział: Matematyka 1 h 67%, Fizyka 30 min 33%; sesje „10:00–11:00 Matematyka 1 h całki”, „12:00–12:30 Fizyka 30 min” |
| T15-U3 | ui | fokus na komórce 14.06; ↑; ←; klik „Następny dzień” | 13.06 (fokus na jej przycisku); 06.06; 07.06 |
| T15-U4 | ui | dane D3; wybór 14.06 | sesja „23:30 (13.06)–00:30”, 30 min |
| T15-U5 | ui | timer start na A (całe `App`), +5 min zegara i 60 s timera | karta dziś: sesja „14:00–trwa”, „Łącznie: 5 min”; po stopie „14:00–14:05” bez czekania na timer |
| T15-U6 | ui | wybrany 13.06; `sessions.add` sesji B 13.06 | karta 13.06 pokazuje nową sesję bez przeładowania |
| T15-U7 | ui | przedmiot B zarchiwizowany; sesja usuniętego `subjectId` | „Fizyka (archiwum)”; „Nieznany przedmiot” |
| T15-U8 | ui | `getDay` rzuca | „Nie udało się wczytać szczegółów dnia.” w karcie; mapa widoczna |

## Review Focus

- Spójność liczb: komórka, karta i podsumowania liczą z tych samych części `splitByDay` (D7).
- Godziny w strefie użytkownika z `AppDeps.timeZone`, nie z `Date` przeglądarki (testy w trzech `TZ`).
- Roving tabindex: jeden przystanek Tab w mapie; fokus idzie za wyborem; brak wyścigu przy szybkich strzałkach (wynik starszego `getDay` pomijany).
- Interwał 60 s tylko przy `running`, czyszczony przy odmontowaniu i po stopie.
- Mapa na telefonie: przycisk w komórce nie zmienia rozmiaru 12 px ani przewijania do bieżącego tygodnia.
