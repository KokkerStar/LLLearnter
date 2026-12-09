# T02 — Domena: czas lokalny, sesje, podsumowania, heatmapa, streak

**Status:** approved (start po merge `t01-scaffold` do `main`)

## Cel

`src/domain/` zawiera typy z `PLAN.md` i czyste funkcje liczące dzienne podsumowania, podsumowania okresów, poziomy heatmapy i streak, pokryte testami wszystkich przypadków brzegowych z `PLAN.md`.

## Kontekst

- Model danych, reguła czasu efektywnego, jednostki (ms): `PLAN.md` → „Model danych”.
- Reguły brzegowe: `PLAN.md` → „Przypadki brzegowe”.
- Pracuj skillem `tdd` (`.claude/skills/tdd/`): dla każdej funkcji najpierw test czerwony, potem minimalna implementacja, potem refaktor.
- Środowisko i składnia komend: `AGENTS.md` → „Środowisko”.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T02-domain.plan.md`](T02-domain.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

Wszystkie funkcje są czyste: zero `Date.now()`, zero odczytu strefy z systemu. `now` (epoch ms) i `timeZone` (IANA) zawsze przychodzą w argumentach.

```ts
// types.ts — Subject, StudySession, DateKey, DailySummary dokładnie wg PLAN.md, plus:
export type Period = 'today' | '7d' | '30d' | 'all';
export type PeriodSummary = { from: DateKey; to: DateKey; totalMs: number; bySubjectMs: Record<string, number> };
export type HeatmapCell = { date: DateKey; totalMs: number; level: 0 | 1 | 2 | 3 | 4 };
export type AggregateOptions = { timeZone: string; now: number };

// time.ts
export function toDateKey(instant: number, timeZone: string): DateKey;
export function startOfDay(date: DateKey, timeZone: string): number;      // instant lokalnej północy
export function addDays(date: DateKey, days: number): DateKey;
export function dateRange(from: DateKey, to: DateKey): DateKey[];         // włącznie; from > to → []

// session.ts
export const LONG_SESSION_MS = 12 * 60 * 60 * 1000;
export function effectiveMs(session: StudySession, now: number): number;
export function isLongSession(session: StudySession, now: number): boolean; // effectiveMs > LONG_SESSION_MS
export function splitByDay(session: StudySession, opts: AggregateOptions): Array<{ date: DateKey; ms: number }>;

// summary.ts
export function dailySummaries(sessions: StudySession[], from: DateKey, to: DateKey, opts: AggregateOptions): DailySummary[];
export function periodSummary(sessions: StudySession[], period: Period, opts: AggregateOptions): PeriodSummary;

// activity.ts
export const DEFAULT_LEVEL_THRESHOLDS_MIN = [1, 30, 60, 120] as const; // próg poziomu 1..4 w minutach
export function heatmap(summaries: DailySummary[], thresholdsMin?: readonly number[]): HeatmapCell[];
export function currentStreak(summaries: DailySummary[], today: DateKey): number;
export function longestStreak(summaries: DailySummary[]): number;
```

Reguły:

- **`effectiveMs`** — wzór z `PLAN.md`; wynik ≥ 0.
- **`splitByDay`** — czas efektywny rozdzielony na dni lokalne proporcjonalnie do udziału czasu zegarowego (`startedAt` → koniec) w każdym dniu. Suma części = `effectiveMs`. Sesja w jednym dniu → jeden element. `effectiveMs` = 0 → `[]`.
- **`dailySummaries`** — liczy tylko części sesji (z `splitByDay`) z dni `from..to`; jeden element na każdy dzień `from..to` (także `totalMs: 0`, `bySubjectMs: {}`); sesje dowolnych przedmiotów (także zarchiwizowanych i nieznanych) wliczane; `totalMs` = suma `bySubjectMs`.
- **`periodSummary`** — `today`: dzień `now`; `7d`: dziś + 6 poprzednich; `30d`: dziś + 29 poprzednich; `all`: od dnia najwcześniejszej sesji do dziś (brak sesji → `from = to = dziś`, zera).
- **`heatmap`** — `level` = liczba progów ≤ `totalMs` w minutach (0 min → 0).
- **`currentStreak`** — liczba kolejnych dni z `totalMs > 0` kończących się dziś; gdy dziś = 0, liczona do wczoraj (seria nadal trwa). Brak danych → 0.
- **`longestStreak`** — najdłuższa seria dni z `totalMs > 0` w `summaries`.

## Pliki

Utwórz:

- `src/domain/types.ts`
- `src/domain/time.ts`, `src/domain/time.test.ts`
- `src/domain/session.ts`, `src/domain/session.test.ts`
- `src/domain/summary.ts`, `src/domain/summary.test.ts`
- `src/domain/activity.ts`, `src/domain/activity.test.ts`

Zmień:

- `src/domain/index.ts` — reeksport publicznego API powyżej
- `package.json`, `package-lock.json` — zależności `date-fns`, `@date-fns/tz`

Usuń: `src/domain/smoke.test.ts`.

## Ograniczenia

- Zależności runtime dodane w tym zadaniu: tylko `date-fns` i `@date-fns/tz`.
- `src/domain/` importuje wyłącznie z `src/domain/` i tych dwóch pakietów.
- Testy podają `timeZone` jawnie (`Europe/Warsaw`, `UTC`) — wynik nie zależy od strefy maszyny.
- Sygnatury z sekcji „Kontrakty” bez zmian; potrzeba zmiany → sekcja „Pytania” w raporcie.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli niżej ma własny test (nazwa testu zawiera jego ID).
- [ ] `npm run typecheck`, `npm run lint` — 0 błędów.
- [ ] `Select-String -Path src/domain/*.ts -Pattern "Date.now|new Date\(\)"` — brak wyników.
- [ ] `Select-String -Path src/domain/*.ts -Pattern "from '\.\./"` — brak wyników.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.

| ID | Przypadek | Oczekiwany wynik |
| -- | --------- | ---------------- |
| E1 | brak sesji, `dailySummaries` 7 dni | 7 elementów, każdy `totalMs: 0`, `bySubjectMs: {}` |
| E2 | brak sesji, `periodSummary('all')` | `from = to = dziś`, `totalMs: 0` |
| E3 | dzień bez sesji między dwoma dniami z sesjami | ten dzień obecny z `totalMs: 0`; `heatmap` → `level: 0` |
| E4 | sesja 23:30–00:30 (Europe/Warsaw), bez pauz | 30 min w dniu 1, 30 min w dniu 2 |
| E5 | jak E4, `pausedMs` = 20 min | 20 min w dniu 1, 20 min w dniu 2 |
| E6 | `startOfDay('2026-03-29', 'Europe/Warsaw')` → `startOfDay('2026-03-30', ...)` | różnica 23 h |
| E7 | `startOfDay('2026-10-25', 'Europe/Warsaw')` → `startOfDay('2026-10-26', ...)` | różnica 25 h |
| E8 | instant 2026-06-30T22:30Z | `Europe/Warsaw` → `2026-07-01`; `UTC` → `2026-06-30` |
| E9 | sesja przedmiotu zarchiwizowanego / nieistniejącego | wliczona w `totalMs` i `bySubjectMs` |
| E10 | sesja trwająca (`endedAt` brak) | `effectiveMs` = `now − startedAt − pausedMs` |
| E11 | sesja w pauzie (`pausedAt` obecne) | `effectiveMs` liczony do `pausedAt` |
| E12 | sesja 12 h 00 min / 12 h 01 min | `isLongSession` → `false` / `true` |
| E13 | sesja 30 h przez 3 dni | `splitByDay` → 3 elementy, suma = `effectiveMs` |
| E14 | dziś 0, wczoraj i przedwczoraj > 0 | `currentStreak` → 2 |
| E15 | dziś > 0, wczoraj 0 | `currentStreak` → 1 |
| E16 | progi domyślne: 0, 1, 29, 30, 119, 120 min | poziomy 0, 1, 1, 2, 3, 4 |
| E17 | dwa przedmioty tego samego dnia | `totalMs` = suma `bySubjectMs` |
| E18 | `endedAt < startedAt` albo `pausedMs` > czas trwania | `effectiveMs` → 0; `splitByDay` → `[]` |
| E19 | sesja 23:30–00:30, zakres `from = to =` dzień 2 | tylko 30 min z dnia 2 |
| E20 | `dailySummaries` z `from > to` | `[]` |
| E21 | wejście zamrożone (`Object.freeze`) | funkcje nie rzucają, wynik poprawny (brak mutacji) |

## Review Focus

Na co Architekt patrzy w review (ryzyka, których tabela może nie złapać):

- Pętla po dniach przez dodawanie 24 h zamiast przez `addDays`/`startOfDay` → błąd w dniach DST.
- Ułamki ms przy podziale proporcjonalnym → suma części ≠ `effectiveMs` (reszta trafia do ostatniego dnia).
- Parsowanie `DateKey` przez `new Date('YYYY-MM-DD')` w strefie maszyny zamiast przez `TZDate`/UTC.
