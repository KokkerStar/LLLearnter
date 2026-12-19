# T24 — „Start sesji” i wykres celów tygodniowych

**Status:** done (PR #68, review Architekta 2026-12-19)

## Cel

Ekran główny jest lżejszy: zamiast listy przedmiotów jest jedna karta z przyciskiem „Start sesji” (wybór przedmiotu w oknie), a „Cele tygodniowe” to jeden wykres słupkowy z przerywaną linią 100% i zdaniem „Zrealizowano X z Y celów (Z%)”. Historia celów jest w oknie otwieranym z wykresu.

## Kontekst

- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T24.
- Stan po T23: ekran główny = `ActivityPage`, `SubjectList` (region „Twoje przedmioty”), `.app-secondary` (`WeeklyGoalsPage`, `SummaryPage`); widok przedmiotu `#/przedmiot/<id>` (`SubjectView`: statystyki, `TimerPanel`, „Do powtórki”); `ActiveSessionBar` poza widokiem przedmiotu trwającej sesji.
- Cele: `src/domain/goals.ts` (`goalProgress`, `goalHistory`), `src/app/goals.ts` (`getWeek`, `getPastWeeks`), widok `src/ui/goals/WeeklyGoalsPage.tsx` (paski postępu per przedmiot + historia 8 tygodni per przedmiot, T10/T16).
- Okna: `src/ui/common/Dialog.tsx` (T20). Nawigacja: `src/ui/navigation.ts` (T23).
- Skille: `tdd` (`src/domain/`), `vercel-react-best-practices`, `frontend-design`. Wykres: HTML + CSS, bez biblioteki wykresów (decyzja frontend-design z `AGENTS.md`).
- Zależność: T23. Niezależne od T22 (motyw); oba zmieniają `styles.css`.

## Kroki

Plan wdrożenia: [`T24-start-goals-chart.plan.md`](T24-start-goals-chart.plan.md).

## Kontrakty

### Domena — `src/domain/goals.ts`

```ts
export type GoalChart = {
  scaleMax: number;                 // górna granica osi: clamp(max ratio, 1, 1.5)
  bars: Array<{ subjectId: string; ratio: number; height: number }>; // height = min(ratio, scaleMax) / scaleMax, 0–1
  goalLine: number;                 // 1 / scaleMax, 0–1 (pozycja linii 100% od dołu)
  met: number;                      // liczba ratio >= 1
  total: number;                    // liczba celów (= bars.length)
  percent: number;                  // total = 0 → 0; inaczej Math.round(met / total * 100)
};
export function goalChart(progress: GoalProgress[]): GoalChart;
```

Kolejność `bars` = kolejność `progress` (kolejność przedmiotów).

### Karta „Start sesji” — `src/ui/home/StartSessionCard.tsx` (nowy, zastępuje `SubjectList.tsx`)

```ts
type StartSessionCardProps = { onAddSubject: () => void };
```

- Region „Sesja” (`<section aria-labelledby>`), jedna karta:
  - brak trwającej sesji, są aktywne przedmioty → przycisk „Start sesji” (`btn-primary`, pełna szerokość < 560 px, min. 44 px, `aria-haspopup="dialog"`);
  - trwa sesja → kropka, nazwa przedmiotu, zegar (co 1 s, bez regionu live), „pauza” w pauzie i link „Wróć do sesji” (`routeHref` widoku przedmiotu);
  - brak aktywnych przedmiotów → „Dodaj przedmiot, aby zacząć.” + przycisk „Dodaj przedmiot” → `onAddSubject()`.
- Okno „Start sesji” (`Dialog`, `labelledBy`, `initialFocus="input:checked"`): `<fieldset>` z `<legend>` „Przedmiot” i jednym radiem na aktywny przedmiot (wiersz min. 44 px, kropka koloru + pełna nazwa, zawijanie tekstu, jedna kolumna, przewijanie pionowe w oknie). Domyślnie zaznaczony przedmiot ostatniej sesji (`sessions.listRecent(1)`), gdy aktywny; inaczej pierwszy aktywny.
- Przyciski okna: „Start” (`btn-primary`) → `timer.start(subjectId)`; sukces → zamknięcie okna i przejście do `#/przedmiot/<id>` (zwykła nawigacja hash, nowy wpis historii); błąd (`activeExists` lub wyjątek) → alert w oknie „Nie udało się rozpocząć sesji.”, okno otwarte. „Otwórz przedmiot” (`btn-secondary`) → zamknięcie i przejście do widoku bez startu. „Anuluj” → zamknięcie.

### `src/ui/App.tsx`

- Ekran główny: `ActivityPage`, `StartSessionCard`, `.app-secondary` (`WeeklyGoalsPage`, `SummaryPage`). `SubjectList` usunięty.
- `ActiveSessionBar` niewidoczny na ekranie głównym (karta pokazuje sesję) i w widoku przedmiotu trwającej sesji; widoczny w widoku innego przedmiotu (jak T23).
- Zwrot fokusu po „Ustawieniach” z T23 (opener zniknął): cel = przycisk „Start sesji”, brak → `h1`.

### Cele tygodniowe — `src/ui/goals/WeeklyGoalsPage.tsx`

- Region „Cele tygodniowe” z zakresem tygodnia (jak dziś). Brak celów → tekst z W1 bez zmian; wykres i zdanie niewidoczne.
- Zdanie nad wykresem: „Zrealizowano X z Y celów (Z%)” (`goalChart`; „celów” bez odmiany liczebnika).
- Wykres: `<figure>` z `<figcaption className="visually-hidden">` „Postęp celów w tym tygodniu”; słupki pionowe w siatce `repeat(n, minmax(0, 1fr))` o wysokości obszaru 160 px; każdy słupek to link do widoku przedmiotu z `aria-label` „<nazwa>: <zrobione> z <cel> (<P>%)”; nad słupkiem widoczny procent (bez limitu, jak W3), pod słupkiem nazwa skrócona wielokropkiem (`text-overflow: ellipsis`, jedna linia). Kolor słupka: zmienna akcentu; cel osiągnięty: zmienna „osiągnięto” + ikonka ✓ w etykiecie procentu (nie tylko kolor). Przerywana linia 100% na wysokości `goalLine` z etykietą „100%” przy lewej krawędzi.
- Usunięte: paski `progressbar` per przedmiot, „Cel osiągnięty” per przedmiot, historia pod każdym przedmiotem.
- Przycisk „Historia celów” (`btn-secondary`, `aria-haspopup="dialog"`) → okno „Historia celów” z dotychczasową historią T16 (znaczniki 8 tygodni, „X z Y”, „Historia według obecnego celu.”), bez zmian w treści i etykietach.

### CSS — `src/ui/styles.css`

- Karta „Sesja” niska (jeden przycisk albo jeden wiersz sesji). Okno „Start sesji”: lista radiów jedna kolumna, `max-height` okna jak T20.
- Wykres: słupki `min-width: 0`, odstęp 4–8 px, zaokrąglenie góry; przy 12 przedmiotach na 360 px brak poziomego przewijania (słupki się zwężają, etykiety skracają).
- Nowe kolory jako zmienne `:root`. Usunięcie reguł `SubjectList` (`.home-subject-list`, `.subject-link`) i pasków celów (`.goals-bar-*`, `.goals-item*`).

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Brak przedmiotów | karta: tekst + „Dodaj przedmiot”; po dodaniu i zamknięciu „Ustawień” fokus na „Start sesji” |
| Ostatnia sesja dotyczy przedmiotu zarchiwizowanego | domyślnie pierwszy aktywny |
| Trwa sesja | karta pokazuje sesję i „Wróć do sesji”; brak „Start sesji” (nie da się uruchomić drugiej) |
| Sesja zatrzymana w widoku przedmiotu, powrót na ekran główny | karta znów z „Start sesji” (odświeżenie po zdarzeniach sesji) |
| `timer.start` zwraca `activeExists` (np. druga karta przeglądarki) | alert w oknie, okno otwarte, bez nawigacji |
| 12+ przedmiotów | okno: lista przewija się w pionie; wykres: węższe słupki, skrócone nazwy, bez poziomego przewijania przy 360 px |
| Cel przekroczony (np. 180%) | słupek do górnej krawędzi (`scaleMax` 1,5), etykieta „180%” |
| Wszystkie przedmioty 0 min | słupki o wysokości 0 z widoczną linią bazową, „0%”; „Zrealizowano 0 z Y celów (0%)” |
| Brak celów | tekst W1; brak wykresu, zdania i „Historii celów” |
| Przedmiot bez celu | nie ma słupka (jak `goalProgress`) |

## Pliki

Utwórz: `src/ui/home/StartSessionCard.tsx`, `src/ui/App.home.test.tsx`.

Usuń: `src/ui/home/SubjectList.tsx`.

Zmień: `src/domain/goals.ts`, `src/domain/goals.test.ts`, `src/ui/App.tsx`, `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/styles.css`, `src/ui/App.navigation.test.tsx`, `src/ui/App.test.tsx`, `src/ui/App.layout.test.tsx`, `src/ui/activity/ActivityPage.test.tsx`, `src/ui/summary/SummaryPage.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/sessions/SessionsPage.test.tsx`, `src/ui/timer/TimerPanel.test.tsx`.

Pliki testów zmieniają się tylko tam, gdzie test dochodzi do widoku przedmiotu z listy, do pasków celów albo do historii celów.

## Ograniczenia

- Bez nowych zależności (w tym bibliotek wykresów). `src/app/`, storage, model danych, `DB_VERSION`, format kopii, `SubjectView`, `TimerPanel`, `Dialog` bez zmian.
- Zmiany istniejących testów tylko w krokach dochodzenia do widoku:
  - przejście do widoku przedmiotu przez `window.location.hash = routeHref(...)` przed `render` albo przez okno „Start sesji” → radio → „Otwórz przedmiot” (zamiast linku z „Twoje przedmioty”);
  - historia T16 (T16-U1–U7) po kliknięciu „Historia celów” i zapytaniach w oknie „Historia celów”;
  - T23-L1, T23-L2, T23-L3 dostosowane do karty „Sesja” zamiast listy.
- W2, W3 (paski `progressbar`) zastąpione przez T24-C1–C3; ich usunięcie wymienić w raporcie. Pozostałe asercje o danych bez zmian.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika; reset `window.location.hash` w `afterEach`. Test ID: prefiks `T24-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t24-start-goals-chart`).
- [ ] Wszystkie istniejące testy zielone po zmianach dozwolonych w „Ograniczeniach”.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 360×740 i 1280×800, 12 przedmiotów z celami, część przekroczonych): „Start sesji” → okno → Start → widok przedmiotu z biegnącym zegarem; powrót → karta „Wróć do sesji”; wykres bez poziomego przewijania (`document.documentElement.scrollWidth <= document.documentElement.clientWidth`), linia 100% widoczna; „Historia celów” w oknie. Liczby i zrzuty w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T24-G1 | `goals.test.ts` | `goalChart([])` | `{ scaleMax: 1, bars: [], goalLine: 1, met: 0, total: 0, percent: 0 }` |
| T24-G2 | `goals.test.ts` | ratio 0,5 i 1 | `scaleMax` 1, `height` 0,5 i 1, `goalLine` 1, `met` 1, `percent` 50 |
| T24-G3 | `goals.test.ts` | ratio 1,2 i 0,3 | `scaleMax` 1,2, `height` 1 i 0,25, `goalLine` ≈ 0,833 |
| T24-G4 | `goals.test.ts` | ratio 3 i 0 | `scaleMax` 1,5, `height` 1 i 0, `met` 1, `percent` 50 |
| T24-S1 | `App.home.test.tsx` | 2 przedmioty, ostatnia sesja „Fizyka”; „Start sesji” | okno „Start sesji”, radio „Fizyka” zaznaczone i z fokusem |
| T24-S2 | `App.home.test.tsx` | okno → „Matematyka” → „Start” | okno zamknięte, hash `#/przedmiot/<id Matematyki>`, trwająca sesja w repo z jej `subjectId`, region „Sesja” z „Stop” |
| T24-S3 | `App.home.test.tsx` | sesja trwa; ekran główny | karta z „Matematyka”, link „Wróć do sesji”; brak „Start sesji”; brak paska `aside` „Trwająca sesja” |
| T24-S4 | `App.home.test.tsx` | okno → „Fizyka” → „Otwórz przedmiot” | hash widoku „Fizyki”, brak trwającej sesji w repo |
| T24-S5 | `App.home.test.tsx` | `timer.start` zwraca `activeExists` (mock) | alert „Nie udało się rozpocząć sesji.” w oknie, okno otwarte, hash bez zmian |
| T24-S6 | `App.home.test.tsx` | ostatnia sesja przedmiotu zarchiwizowanego | zaznaczony pierwszy aktywny przedmiot |
| T24-C1 | `WeeklyGoalsPage.test.tsx` | cele: Matematyka 60 min (zrobione 60), Fizyka 120 min (zrobione 30) | „Zrealizowano 1 z 2 celów (50%)”; linki „Matematyka: 1 h z 1 h (100%)” i „Fizyka: 30 min z 2 h (25%)” |
| T24-C2 | `WeeklyGoalsPage.test.tsx` | Matematyka zrobione 180% celu | etykieta „180%”; brak elementów `progressbar` w regionie |
| T24-C3 | `WeeklyGoalsPage.test.tsx` | klik słupka „Fizyka” | hash `#/przedmiot/<id Fizyki>` |
| T24-C4 | `WeeklyGoalsPage.test.tsx` | „Historia celów” | okno „Historia celów” z listą „Historia: Matematyka” (jak T16-U1) |

## Review Focus

- Jedna trwająca sesja: karta nie pokazuje „Start sesji”, gdy sesja trwa; `activeExists` obsłużony.
- Wykres czytelny bez koloru (procent i ✓ w tekście), dostępny jako lista linków z pełną nazwą i wartościami.
- 360 px z 12 przedmiotami: brak poziomego przewijania strony i okien; nazwy skrócone, nie nachodzą na siebie.
- Brak regresji T16 (historia) i T23 (widok przedmiotu, „wstecz”, fokus po „Ustawieniach”).
