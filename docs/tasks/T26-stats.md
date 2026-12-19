# T26 — Statystyki: trend tygodniowy, dni tygodnia, pora dnia

**Status:** done (PR #74, review Architekta 2026-12-19)

## Cel

W karcie „Podsumowanie” jest przycisk „Statystyki”, który otwiera okno z trzema wykresami: czas w ostatnich 12 tygodniach ze średnią, suma według dni tygodnia z tych 12 tygodni i podział ostatnich 30 dni na pory dnia. Ekran główny się nie zmienia (poza przyciskiem).

## Kontekst

- Decyzje: `PLAN.md` → „Decyzje”, wiersze T26.
- Agregacje: `dailySummaries` (`src/domain/summary.ts`), `splitByDay` i `effectiveMs` (`src/domain/session.ts`, rozkład czasu proporcjonalnie do czasu ściennego), `weekRange` (`src/domain/goals.ts`, tydzień pon–nd), `weekdayIndex` (`src/domain/calendar.ts`), `toDateKey`, `toLocalTime`, `startOfDay`, `addDays` (`src/domain/time.ts`). Wzorzec usługi: `src/app/goals.ts` (`getPastWeeks`), `src/app/summary.ts`.
- Okna: `src/ui/common/Dialog.tsx` (T20). Wykres słupkowy HTML/CSS: wzorzec T24 (`WeeklyGoalsPage`, bez biblioteki).
- Skille: `tdd` (`src/domain/`, `src/app/`), `vercel-react-best-practices`, `frontend-design`.

## Kroki

Plan wdrożenia: [`T26-stats.plan.md`](T26-stats.plan.md).

## Kontrakty

### Domena — `src/domain/stats.ts` (nowy, eksport przez `src/domain/index.ts`)

```ts
export const STATS_WEEKS = 12;
export const DAY_PART_DAYS = 30;

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export const DAY_PARTS: readonly DayPart[]; // kolejność: morning, afternoon, evening, night
// godziny lokalne: morning [5, 12), afternoon [12, 17), evening [17, 22), night [22, 24) ∪ [0, 5)
export function dayPartOfHour(hour: number): DayPart;

export type WeekTotal = { from: DateKey; to: DateKey; ms: number };

// days: ciągłe dni od firstMonday, długość weeks * 7 (jak wynik dailySummaries)
export function weeklyTotals(days: DailySummary[], firstMonday: DateKey, weeks: number): WeekTotal[];
// średnia tygodni zakończonych: bez ostatniego elementu (bieżący tydzień) i bez początkowych tygodni z ms = 0; brak takich → 0; Math.round
export function completedWeeksAverage(weeks: WeekTotal[]): number;
// 7 sum, indeks 0 = poniedziałek (weekdayIndex)
export function weekdayTotals(days: DailySummary[]): number[];
// czas sesji w oknie [from, to) rozdzielony na pory dnia w strefie opts.timeZone
export function dayPartTotals(
  sessions: StudySession[],
  from: number,
  to: number,
  opts: AggregateOptions,
): Record<DayPart, number>;
```

Reguły `dayPartTotals`:

- Sesja przycinana do okna `[from, to)`; czas efektywny części w oknie = `effectiveMs * (ściana w oknie) / (ściana całej sesji)` (pauzy nie mają pozycji w czasie, rozkład proporcjonalny jak w `splitByDay`).
- Ściana w oknie dzielona na odcinki na granicach co 15 minut czasu UTC (wszystkie strefy mają przesunięcia będące wielokrotnością 15 min); odcinek przypisany do pory dnia według lokalnej godziny jego początku (`toLocalTime`) — poprawne przy DST i strefach z przesunięciem :30/:45.
- Udział pory = czas efektywny części w oknie × (ściana odcinków tej pory) / (ściana w oknie); zaokrąglenie w dół, reszta do pory ostatniego odcinka (suma = czas efektywny części w oknie).
- Sesja trwająca: koniec = `now` (pauza: `pausedAt`), jak `effectiveMs`.

### Aplikacja — `src/app/stats.ts` (nowy)

```ts
export type StatsOverview = {
  weeks: WeekTotal[];            // STATS_WEEKS tygodni, ostatni = bieżący (niepełny)
  averageWeekMs: number;         // completedWeeksAverage(weeks)
  weekdayMs: number[];           // weekdayTotals z tych samych dni co weeks (do dziś włącznie)
  dayParts: Record<DayPart, number>;
  dayPartsFrom: DateKey;         // dziś − (DAY_PART_DAYS − 1)
  dayPartsTo: DateKey;           // dziś
  hasData: boolean;              // jakakolwiek sesja z effectiveMs > 0 w historii
};
export type StatsService = {
  getOverview(): Promise<StatsOverview>;
  subscribe(listener: () => void): () => void;
};
export function createStatsService(deps: AppDeps, events: ChangeEmitter): StatsService;
```

- `weeks`: `firstMonday = weekRange(today).from − 7 × (STATS_WEEKS − 1)`, `dailySummaries(sessions, firstMonday, niedziela bieżącego tygodnia, opts)`.
- `dayParts`: okno `[startOfDay(dayPartsFrom), now)`.
- `src/app/index.ts`: `AppServices.stats: StatsService`, tworzony z `sessionEvents`.

### UI

- `src/ui/stats/StatsPanel.tsx` (nowy): `export function StatsPanel({ active }: { active: boolean }): React.JSX.Element` — dane z `stats.getOverview()` wczytywane, gdy `active` zmienia się na `true`, i odświeżane przez `stats.subscribe` tylko gdy `active`.
  - Nagłówek okna `h2` „Statystyki” (`id` dla `labelledBy`).
  - `hasData === false` → tylko „Brak danych do statystyk. Zacznij sesję, a pojawią się tutaj.”
  - Sekcja „Ostatnie 12 tygodni”: zdanie „Średnio {formatDuration(averageWeekMs)} tygodniowo · ten tydzień: {formatDuration(ostatni.ms)}”; wykres pionowy 12 słupków (`<ul>`, siatka `repeat(12, minmax(0, 1fr))`, obszar 120 px), wysokość = `ms / max(ms wszystkich tygodni, averageWeekMs)`, słupek bieżącego tygodnia z klasą `is-current` (jaśniejszy, `opacity`), przerywana linia średniej (gdy `averageWeekMs > 0`) z etykietą „śr.”; pod słupkiem `dd.mm` początku tygodnia (`< 420 px` co drugi podpis ukryty CSS-em, bez poziomego przewijania). Każdy `<li>` ma tekst dla czytnika (`visually-hidden`): „Tydzień {dd.mm}–{dd.mm.rrrr}: {czas}”.
  - Sekcja „Dni tygodnia (12 tygodni)”: 7 wierszy „Pn”, „Wt”, „Śr”, „Cz”, „Pt”, „So”, „Nd” z poziomym paskiem (szerokość = `ms / max`) i wartością „{czas} ({P}%)” (P = udział w sumie 7 dni, `Math.round`; suma 0 → „0 min (0%)”).
  - Sekcja „Pora dnia (30 dni)”: 4 wiersze „Rano (5–12)”, „Popołudnie (12–17)”, „Wieczór (17–22)”, „Noc (22–5)”, pasek i wartość jak wyżej.
  - Paski: `--accent`; wiersze to `<li>` z pełnym tekstem (czytelne bez koloru).
- `src/ui/summary/SummaryPage.tsx`: pod kafelkami przycisk „Statystyki” (`btn-secondary`, `aria-haspopup="dialog"`) → `Dialog` (`labelledBy` nagłówka panelu) z `<StatsPanel active={open} />`.
- `src/ui/styles.css`: style panelu (wykres pionowy i wiersze z paskami); bez nowych literałów kolorów (tylko tokeny). Drobna poprawka z review T22: `.theme-options` w fieldsecie „Motyw” jako siatka 3 równych kolumn (radia w jednym wierszu na 360 px).

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Brak sesji | okno z tekstem „Brak danych…”, bez wykresów |
| Pierwsza sesja w bieżącym tygodniu | średnia 0 → brak linii średniej, „Średnio 0 min tygodniowo” |
| Tygodnie przed pierwszą sesją | słupki 0, nie wliczane do średniej |
| Sesja przez północ / przez granicę tygodnia | czas w obu dniach / tygodniach (`dailySummaries`) |
| Sesja 21:00–23:00 | 1 h „Wieczór”, 1 h „Noc” |
| Zmiana czasu (DST) w nocy sesji | pora według lokalnej godziny, suma = czas efektywny |
| Strefa z przesunięciem :30 (`Asia/Kolkata`) | granica 12:00 lokalnie dzieli sesję poprawnie |
| Sesja zaczęta przed oknem 30 dni | liczona tylko część w oknie |
| Trwająca sesja | liczona do `now` |
| Przedmiot zarchiwizowany | jego sesje liczą się w statystykach (sumy dla wszystkich przedmiotów) |

## Pliki

Utwórz: `src/domain/stats.ts`, `src/domain/stats.test.ts`, `src/app/stats.ts`, `src/app/stats.test.ts`, `src/ui/stats/StatsPanel.tsx`, `src/ui/stats/StatsPanel.test.tsx`.

Zmień: `src/domain/index.ts`, `src/app/index.ts`, `src/ui/summary/SummaryPage.tsx`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności i bibliotek wykresów. Model, storage, `DB_VERSION`, `Backup` bez zmian.
- Istniejące testy bez zmian.
- Testy domeny i usługi: `timeZone` jawnie (`'Europe/Warsaw'`, `'America/Los_Angeles'`, `'Asia/Kolkata'` gdzie wskazano); testy UI: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika. Test ID: prefiks `T26-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t26-stats`).
- [ ] Wszystkie istniejące testy zielone bez zmian.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 360×740 i 1280×800, jasny i ciemny motyw, dane z sesjami z kilku tygodni i różnych godzin): okno „Statystyki” bez poziomego przewijania (`scrollWidth` okna = `clientWidth`), linia średniej widoczna, podpisy tygodni nie nachodzą na siebie; radia „Motyw” w jednym wierszu na 360 px. Zrzuty w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T26-D1 | `stats.test.ts` | `dayPartOfHour` dla 0, 4, 5, 11, 12, 16, 17, 21, 22, 23 | night, night, morning, morning, afternoon, afternoon, evening, evening, night, night |
| T26-D2 | `stats.test.ts` | `weeklyTotals`: 14 dni od poniedziałku, 2 tygodnie, czas w dniu 1, 7 i 8 | 2 tygodnie z `from`/`to` pon–nd, `ms` = suma dni 1–7 i 8–14 |
| T26-D3 | `stats.test.ts` | `completedWeeksAverage`: `[0, 0, 60, 0, 120, 999]` min | `(60 + 0 + 120) / 3` = 60 min (bez wiodących zer i bieżącego) |
| T26-D4 | `stats.test.ts` | `completedWeeksAverage`: `[]`, `[50]`, `[0, 0, 30]` | 0, 0, 0 |
| T26-D5 | `stats.test.ts` | `weekdayTotals`: dni od środy, czas w środę i niedzielę | indeks 2 i 6 z czasem, reszta 0 |
| T26-D6 | `stats.test.ts` | `dayPartTotals`, Warszawa, sesja 21:00–23:00 lokalnie | evening 1 h, night 1 h, reszta 0 |
| T26-D7 | `stats.test.ts` | sesja 11:00–13:00 lokalnie z `pausedMs` 30 min | morning 45 min, afternoon 45 min |
| T26-D8 | `stats.test.ts` | Warszawa, sesja 01:30–04:30 lokalnie 2026-03-29 (DST) | night = czas efektywny (2 h ściany), suma = `effectiveMs` |
| T26-D9 | `stats.test.ts` | `Asia/Kolkata`, sesja 11:30–12:30 lokalnie | morning 30 min, afternoon 30 min |
| T26-D10 | `stats.test.ts` | sesja zaczęta 1 h przed `from`, trwa 2 h | liczona tylko 1 h w oknie |
| T26-D11 | `stats.test.ts` | trwająca sesja od 2 h przed `now` (17:00 lokalnie) | 2 h rozdzielone wg godzin, suma 2 h |
| T26-A1 | `app/stats.test.ts` | brak sesji | `hasData` false, 12 tygodni z `ms` 0, `averageWeekMs` 0, `weekdayMs` 7 zer, `dayParts` zera |
| T26-A2 | `app/stats.test.ts` | sesje w bieżącym i 2 tygodnie wcześniej (w tym przedmiot zarchiwizowany) | ostatni tydzień = bieżący `weekRange`, `ms` w odpowiednich tygodniach, `averageWeekMs` wg reguły, `dayPartsFrom` = dziś − 29 dni |
| T26-A3 | `app/stats.test.ts` | `subscribe` + dodanie sesji przez `sessions` | listener wywołany |
| T26-U1 | `StatsPanel.test.tsx` | „Podsumowanie” → „Statystyki”, brak sesji | okno „Statystyki” z tekstem „Brak danych do statystyk. Zacznij sesję, a pojawią się tutaj.” |
| T26-U2 | `StatsPanel.test.tsx` | sesje: 14.06 10:00–11:00 lokalnie (bieżący tydzień), 07.06 08:00–10:00 lokalnie (tydzień 01.06–07.06) | zdanie „Średnio 2 h tygodniowo · ten tydzień: 1 h”; 12 elementów listy tygodni; tekst „Tydzień 08.06–14.06.2026: 1 h” |
| T26-U3 | `StatsPanel.test.tsx` | jak U2 | wiersz „Nd” z „3 h (100%)”, wiersz „Pn” z „0 min (0%)”; wiersz „Rano (5–12)” z „3 h (100%)” (obie sesje w oknie 30 dni) |
| T26-U4 | `StatsPanel.test.tsx` | okno zamknięte przy starcie | `stats.getOverview` nie wywołane przed otwarciem (spy) |

## Review Focus

- `dayPartTotals`: suma części = czas efektywny w oknie (bez gubienia ms), DST i strefy :30.
- Brak zmian ekranu głównego poza przyciskiem; dane okna wczytywane tylko po otwarciu.
- Czytelność bez koloru (tekst w wierszach, ukryty opis słupków), brak poziomego przewijania na 360 px.
