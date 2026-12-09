# T06 — Widok heatmapy aktywności

**Status:** done (PR #22, review Architekta 2026-12-09)

## Cel

Użytkownik widzi mapę aktywności z ostatnich 53 tygodni (kolumna = tydzień od poniedziałku, wiersz = dzień tygodnia, kolor = poziom minut nauki) oraz obecną serię, najdłuższą serię, liczbę aktywnych dni i łączny czas. Widok odświeża się po każdej zmianie sesji, bez przeładowania strony.

## Kontekst

- Agregacje już istnieją: `dailySummaries` (`src/domain/summary.ts`), `heatmap`, `currentStreak`, `longestStreak`, `DEFAULT_LEVEL_THRESHOLDS_MIN` (`src/domain/activity.ts`), `toDateKey`, `addDays`, `dateRange` (`src/domain/time.ts`).
- Dzień lokalny, sesja przez północ, DST, dzień z 0 minut: `PLAN.md` → „Model danych”, „Przypadki brzegowe”.
- Wzorce serwisu, `ChangeEmitter`, testów UI i komunikatu błędu wczytania: `docs/tasks/T05b-manual-sessions.md`.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T06.
- Zależy od T05c (oba zmieniają `SessionsPage.test.tsx`): gałąź T06 z `main` po merge T05c.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). Kolory: skala sekwencyjna jednego odcienia (skill `dataviz`); kolor nie jest jedyną informacją: każda komórka ma tekst, a obok są liczby.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T06-heatmap.plan.md`](T06-heatmap.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/calendar.ts — czyste funkcje na DateKey, bez strefy czasowej
export type HeatmapColumn = (HeatmapCell | null)[];  // zawsze 7 pozycji: pon … nd; null = dzień spoza danych
export function weekdayIndex(date: DateKey): number;  // 0 = poniedziałek … 6 = niedziela
export function heatmapRange(today: DateKey, weeks: number): { from: DateKey; to: DateKey };
// from = poniedziałek tygodnia zawierającego `today` minus (weeks − 1) tygodni; to = today
export function toWeekColumns(cells: HeatmapCell[]): HeatmapColumn[];
// cells: kolejne dni rosnąco; null przed pierwszym dniem (wg weekdayIndex) i po ostatnim; [] → []

// src/app/subjects.ts — AppDeps dostaje opcjonalne pole
export type AppDeps = { repos: Repositories; now: () => number; newId: () => string; timeZone?: () => string };

// src/app/activity.ts
export const HEATMAP_WEEKS = 53;
export type ActivityOverview = {
  today: DateKey;
  columns: HeatmapColumn[];  // zakres heatmapRange(today, weeks)
  totalMs: number;           // suma w zakresie
  activeDays: number;        // dni zakresu z totalMs > 0
  currentStreak: number;     // z całej historii
  longestStreak: number;     // z całej historii
};
export type ActivityService = {
  getOverview(weeks: number): Promise<ActivityOverview>;
  subscribe(listener: () => void): () => void;
};
export function createActivityService(deps: AppDeps, events: ChangeEmitter): ActivityService;

// src/app/index.ts
export type AppServices = { subjects; timer; sessions; activity: ActivityService; now };
// createAppServices przekazuje do createActivityService ten sam ChangeEmitter sesji co do timera i historii

// src/ui/format.ts — dodatkowo
export function formatDuration(ms: number): string; // pełne minuty w dół: '0 min', '45 min', '1 h 30 min', '2 h'
export function formatDateKey(date: DateKey): string; // '2026-06-14' → '14.06.2026' (operacja na tekście)
```

Reguły `app/activity.ts`:

- Strefa: `deps.timeZone?.()`, a gdy brak — `Intl.DateTimeFormat().resolvedOptions().timeZone`. `now = deps.now()`, `today = toDateKey(now, timeZone)`.
- Dane: `repos.sessions.listAll()` (także aktywna sesja, liczona do `now`).
- `dailySummaries` od `min(from, dzień najwcześniejszej sesji)` do `today`; z nich `currentStreak(summaries, today)` i `longestStreak(summaries)`.
- `columns = toWeekColumns(heatmap(summaries z zakresu [from, today]))`; `totalMs` i `activeDays` z tego samego zakresu.
- `subscribe` = `events.subscribe`.

Reguły UI (`src/ui/activity/ActivityPage.tsx`):

- `App` renderuje kolejno: nagłówek, `<TimerPanel />`, `<ActivityPage />`, `<SessionsPage />`, `<SubjectsPage />`.
- Sekcja `aria-labelledby` z nagłówkiem „Aktywność”. Dane z `activity.getOverview(HEATMAP_WEEKS)` w `useEffect` (flaga anulowania, licznik żądań, ponowne wczytanie po `activity.subscribe`, wypisanie w cleanup).
- Liczby nad mapą (`<dl>`): „Obecna seria” i „Najdłuższa seria” jako `1 dzień` / `N dni`; „Aktywne dni” jako liczba; „Łącznie” jako `formatDuration(totalMs)`.
- Pusty stan (`totalMs = 0` i `longestStreak = 0`): tekst „Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.”; mapa nadal widoczna.
- Mapa: `<table>` z `<caption>` (ukryty wizualnie) „Aktywność w ostatnich 53 tygodniach”, w kontenerze z przewijaniem poziomym (`tabIndex={0}`, `role="region"`, `aria-label="Mapa aktywności"`), po wczytaniu przewiniętym do prawej krawędzi (bieżący tydzień).
  - Wiersz nagłówka: pierwsza komórka pusta (`<td>`), potem po jednej komórce na kolumnę: `<th scope="col">` ze skrótem miesiąca (`sty lut mar kwi maj cze lip sie wrz paź lis gru`), gdy kolumna zawiera 1. dzień miesiąca; inaczej pusty `<td>`.
  - 7 wierszy: `<th scope="row">` z `pon wt śr czw pt sob nd`, potem komórki kolumn.
  - Komórka dnia: `<td data-level={level} title={etykieta}>` z ukrytym wizualnie tekstem etykiety; etykieta = `${formatDateKey(date)}: ${formatDuration(totalMs)}`. Komórka `today` dodatkowo `data-today="true"`. Pozycja `null` → pusty `<td>`.
- Legenda pod mapą: „Mniej”, 5 próbek poziomów 0–4 (`aria-hidden`, `title`: `< 1 min`, `1–29 min`, `30–59 min`, `1–2 h`, `≥ 2 h`), „Więcej”.
- Kolory poziomów (zmienne CSS, jeden odcień, jasny → ciemny): 0 `var(--surface-muted)`, 1 `#bfdbfe`, 2 `#60a5fa`, 3 `#2563eb`, 4 `#1e3a8a`. Komórka 12 × 12 px, odstęp 2 px, zaokrąglenie 2 px; `today` z obrysem `var(--text)`.
- Klasa `.visually-hidden` (wzorzec „sr-only”) w `styles.css`.
- Nieudane wczytanie → „Nie udało się wczytać danych. Odśwież stronę.” (`role="alert"`).

## Pliki

Utwórz:

- `src/domain/calendar.ts`, `src/domain/calendar.test.ts`
- `src/app/activity.ts`, `src/app/activity.test.ts`
- `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`

Zmień:

- `src/domain/index.ts`
- `src/app/subjects.ts` (tylko typ `AppDeps`), `src/app/index.ts`
- `src/ui/format.ts`, `src/ui/format.test.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`
- `src/ui/sessions/SessionsPage.test.tsx` (tylko R8: `mockRejectedValueOnce` → `mockRejectedValue` dla `listAll`, bo sesje wczytują teraz dwa widoki)

## Ograniczenia

- Bez nowych zależności; mapa w czystym HTML/CSS (`<table>`), bez SVG i bibliotek wykresów.
- Bez zmian: `src/storage/`, `src/main.tsx`, `vite.config.ts`, `src/domain/activity.ts`, `src/domain/summary.ts`, `src/domain/session.ts`, `src/domain/time.ts`, `src/domain/types.ts`.
- `src/domain/calendar.ts` — czyste funkcje na `DateKey` (arytmetyka kalendarza przez `addDays` z `./time.ts`).
- Testy `app/` i UI podają `timeZone` jawnie (`() => 'Europe/Warsaw'`, wyjątek: A6), `clock = Date.UTC(2026, 5, 14, 12, 0)` (niedziela; `today = '2026-06-14'`), `createMemoryRepositories()`, `newId` z licznika. Wynik testów niezależny od strefy maszyny.
- Istniejące testy zielone bez zmian oczekiwań; zawężenie zapytań przez `within(region)` dozwolone.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/activity.ts src/domain/summary.ts src/domain/session.ts src/domain/time.ts src/domain/types.ts` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): mapa przewinięta do bieżącego tygodnia; brak poziomego przewijania strony poza kontenerem mapy; po stopie timera i po dodaniu/usunięciu sesji ręcznej dzisiejsza komórka i liczby zmieniają się bez przeładowania; podpowiedź `title` po najechaniu na komórkę. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| K1 | domain | `weekdayIndex` dla `'2026-06-15'`, `'2026-06-14'`, `'2026-12-09'` | `0`, `6`, `2` |
| K2 | domain | `heatmapRange('2026-06-14', 53)`; `('2026-12-09', 53)`; `('2026-06-15', 1)` | `from` `'2025-06-09'`, `'2025-12-08'`, `'2026-06-15'`; `to` = `today` |
| K3 | domain | `toWeekColumns` dla dni `'2026-06-01'`…`'2026-06-10'`; dla dni `'2026-06-03'`…`'2026-06-07'`; dla `[]` | 2 kolumny, druga: 3 komórki + 4 × `null`; 1 kolumna: 2 × `null` + 5 komórek; `[]`; każda kolumna ma 7 pozycji |
| A1 | app | brak sesji, `getOverview(53)` | `today` `'2026-06-14'`; 53 kolumny, 371 komórek z `level: 0`; `totalMs`, `activeDays`, obie serie = 0 |
| A2 | app | sesja `Date.UTC(2026, 5, 13, 23, 30)`–`Date.UTC(2026, 5, 14, 0, 30)`; strefa `Europe/Warsaw`, potem `America/Los_Angeles` | 60 min w komórce `'2026-06-14'`; 60 min w komórce `'2026-06-13'` |
| A3 | app | aktywna sesja od `clock − 30 min` | komórka `'2026-06-14'`: `totalMs` 30 min |
| A4 | app | sesje w dniach `today − 400`, `− 399`, `− 398` oraz `today − 1`, `today` | `currentStreak` 2, `longestStreak` 3, `activeDays` 2; brak komórki `'2025-05-10'` |
| A5 | app | `createAppServices`: listener `activity.subscribe`; `timer.start` → `timer.stop`; `sessions.add` | listener wywołany po każdym zapisie |
| A6 | app | `AppDeps` bez `timeZone` | `today = toDateKey(clock, Intl.DateTimeFormat().resolvedOptions().timeZone)` |
| F3 | ui | `formatDuration`: `0`; `59_999`; `45 min`; `90 min`; `120 min` | `'0 min'`, `'0 min'`, `'45 min'`, `'1 h 30 min'`, `'2 h'` |
| F4 | ui | `formatDateKey('2026-06-14')` | `'14.06.2026'` |
| V1 | ui | brak sesji | tekst pustego stanu; 7 nagłówków wierszy; komórka `14.06.2026: 0 min` z `data-level="0"` i `data-today="true"` |
| V2 | ui | sesja 13.06 10:00–11:30 UTC | komórka `13.06.2026: 1 h 30 min` z `data-level="3"`; brak tekstu pustego stanu |
| V3 | ui | dane jak w A4 | „Obecna seria” `2 dni`, „Najdłuższa seria” `3 dni`, „Aktywne dni” `2` |
| V4 | ui | start w `TimerPanel`, +45 min, stop (całe `App`) | komórka `14.06.2026: 45 min` bez przeładowania |
| V5 | ui | `repos.sessions.listAll` rzuca przy pierwszym wczytaniu | „Nie udało się wczytać danych. Odśwież stronę.” w regionie „Aktywność” |
| V6 | ui | brak sesji, zakres `'2025-06-09'`–`'2026-06-14'` | 12 nagłówków kolumn ze skrótem miesiąca: pierwszy `lip`, ostatni `cze` |

Komórki w testach UI: `within(region).getByRole('cell', { name: '<etykieta>' })`.

## Review Focus

- Strefa czasowa tylko w `app/` (`toDateKey`); `calendar.ts` i UI liczą na `DateKey` bez `Date` lokalnego.
- Serie z całej historii, liczby `totalMs` / `activeDays` tylko z zakresu mapy.
- Listener wypisywany w cleanup; wynik starego żądania odrzucany (flaga anulowania, licznik żądań).
- Dostępność: tekst w każdej komórce, legenda, przewijany kontener osiągalny klawiaturą.
- 371 komórek: render bez zbędnych obiektów w pętli; klucze stabilne (`date`, indeks kolumny dla `null`).
