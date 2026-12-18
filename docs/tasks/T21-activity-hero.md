# T21 — Heatmapa jako główna karta, pasek „Start”, okno „Ustawienia”

**Status:** done (PR #62, review Architekta 2026-12-18)

## Cel

Główny ekran otwiera się kartą aktywności (seria, dziś, heatmapa), pod nią jest zwarty pasek „Start” z wyborem przedmiotu jako pigułki, niżej cele i podsumowanie. „Przedmioty” i „Dane” są w oknie „Ustawienia” otwieranym z nagłówka. Wygląd jest dopracowany w obecnym niebieskim motywie.

## Kontekst

- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T21.
- Zależność: T19 (nagłówek „Learnter”) i T20 (`src/ui/common/Dialog.tsx`, przyciski w nagłówku). Budowniczy zaczyna po merge'u T19.
- Obecny układ: `src/ui/App.tsx` renderuje sekcje jedna pod drugą w kolejności `TimerPanel`, `WeeklyGoalsPage`, `ActivityPage`, `SummaryPage`, `SubjectsPage`, `DataPage`; `.app-shell` ma `max-width: 40rem`, więc heatmapa (53 tygodnie) przewija się poziomo także na komputerze.
- Skille: `frontend-design` (wygląd: jeden motyw, zmienne z `:root`), `vercel-react-best-practices` (komponenty). `tdd` nie dotyczy (zmiany tylko w `src/ui/`).
- Motyw ciemny i wybór koloru akcentu: osobne zadanie T22. W T21 każdy nowy kolor to zmienna w `:root`, żeby T22 podmieniało tylko zmienne.

## Kroki

Plan wdrożenia: [`T21-activity-hero.plan.md`](T21-activity-hero.plan.md).

## Kontrakty

### `src/ui/App.tsx`

- Nagłówek: tytuł + pasek akcji „Dodaj” (bez zmian z T20), „Historia” (bez zmian), nowy przycisk ikony „Ustawienia” (`btn-secondary`, `aria-label="Ustawienia"`, `aria-haspopup="dialog"`, ikona koła zębatego jako inline `<svg aria-hidden="true">` w `currentColor`).
- `openPanel: 'add' | 'history' | 'settings' | null`; najwyżej jedno okno otwarte.
- Kolejność na głównym ekranie: `ActivityPage`, `TimerPanel`, potem `<div className="app-secondary">` z `WeeklyGoalsPage` i `SummaryPage`.
- Okno „Ustawienia”: `<Dialog open={openPanel === 'settings'} labelledBy="settings-heading" initialFocus="input" onClose={close}>` z `<h2 id="settings-heading" className="section-heading">Ustawienia</h2>`, `SubjectsPage` i `DataPage`. Treść stale zamontowana (jak „Historia”), więc fokus po otwarciu trafia na pole „Nazwa” formularza przedmiotu.
- `TimerPanel` dostaje `onAddSubject={openSettings}`.

### `src/ui/timer/TimerPanel.tsx`

```ts
type TimerPanelProps = { onAddSubject?: () => void };
export function TimerPanel(props: TimerPanelProps): React.JSX.Element;
```

- Brak aktywnych przedmiotów: tekst „Dodaj przedmiot, aby rozpocząć sesję.” zostaje; pod nim, gdy `onAddSubject` podany, przycisk „Dodaj przedmiot” (`btn-primary`) → `onAddSubject()`.
- Wybór przedmiotu (stan bezczynny): `<fieldset className="subject-picker">` z `<legend>` „Przedmiot” i jednym `<input type="radio" name=…>` na aktywny przedmiot, w `<label className="subject-chip">` z kropką w kolorze przedmiotu (`subject-color-dot`) i nazwą. Radio ukryte wizualnie (`visually-hidden`), zaznaczona pigułka ma obramowanie i tło akcentu, `:focus-visible` na pigułce widoczny. Zachowanie jak `<select>` dziś: domyślnie pierwszy aktywny, wybór zapamiętany w `selectedSubjectId`, `disabled` przy `busy`.
- Przycisk „Start” w tym samym wierszu co pigułki od 560 px; poniżej 560 px na pełną szerokość pod pigułkami (min. 44 px wysokości).
- Stan sesji (zegar, Pauza/Wznów, Stop, notatka, `OpenTopics`) bez zmian w zachowaniu.

### `src/ui/activity/ActivityPage.tsx`

- Sekcja „Aktywność” zostaje regionem o tej nazwie i jest kartą główną (`activity-section activity-hero`).
- `dl.activity-stats`: pierwsza pozycja „Obecna seria” (wartość większa, `activity-stat-primary`), potem nowa „Dziś”, potem „Najdłuższa seria”, „Aktywne dni”, „Łącznie”. Struktura `dt` + `dd` bez zmian (testy czytają `dt.nextElementSibling`).
- „Dziś” = `formatDuration(totalMs)` komórki `overview.today` z `overview.columns` (wyszukanie komórki, bez nowej agregacji); brak komórki → „0 min”.
- Heatmapa, karta dnia (T15) i legenda bez zmian w zachowaniu.

### CSS — `src/ui/styles.css`

- `.app-shell`: `max-width: 40rem` do 1023 px; od 1024 px `max-width: 64rem`.
- Od 1024 px komórki heatmapy 14 px (miesiące i dni tygodnia proporcjonalnie) i cała mapa mieści się bez poziomego przewijania przy szerokości okna 1280 px; poniżej 1024 px komórki 12 px i przewijanie jak dziś (T06).
- `.app-secondary`: jedna kolumna; od 1024 px dwie kolumny (`minmax(0, 1fr)`), wyrównane do góry.
- Karta główna: większy odstęp wewnętrzny, wartość „Obecna seria” min. 2 rem; pozostałe sekcje spokojniejsze (mniejszy nagłówek, ten sam promień i obramowanie kart). Kolory, promienie i cienie z zmiennych `:root`; nowe wartości jako nowe zmienne.
- `.app-dialog .subjects-section, .app-dialog .data-section` bez własnej ramki i cienia (jak historia w T20).

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Brak przedmiotów | „Sesja” pokazuje tekst i „Dodaj przedmiot”; klik otwiera „Ustawienia” z fokusem na „Nazwa” |
| Dodanie przedmiotu w „Ustawieniach” | po zamknięciu okna pigułka nowego przedmiotu jest w „Sesji” (subskrypcja przedmiotów) |
| Archiwizacja wybranego przedmiotu | wybór wraca do pierwszego aktywnego (jak `effectiveSelectedId` dziś) |
| Wiele przedmiotów (np. 12) | pigułki zawijają się w wiersze, bez poziomego przewijania przy 360 px |
| Trwa sesja | pasek pokazuje zegar i przyciski sesji; „Dziś” odświeża się z mapą (co 60 s, T15) |
| Import / scalanie w „Ustawieniach” | działa jak dziś (przeładowanie strony po imporcie z T11) |
| Brak sesji | karta główna: seria „0 dni”, „Dziś” „0 min”, tekst pustego stanu jak dziś |

## Pliki

Utwórz: `src/ui/App.layout.test.tsx`.

Zmień: `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`, `src/ui/subjects/SubjectsPage.test.tsx`, `src/ui/data/DataPage.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/summary/SummaryPage.test.tsx`, `src/ui/sessions/SessionsPage.test.tsx`, `src/ui/activity/DayDetailCard.test.tsx`, `src/ui/styles.css`.

Pliki testów na liście zmieniają się tylko wtedy, gdy test dochodzi do „Przedmiotów”, „Danych” albo wyboru przedmiotu w timerze; plik bez takiego testu zostaje nietknięty.

## Ograniczenia

- Bez nowych zależności, bibliotek UI i ikon z paczek. Domena, `src/app/`, storage, model danych, `SubjectsPage.tsx`, `DataPage.tsx`, `Dialog.tsx` bez zmian.
- Zmiany istniejących testów tylko w krokach dochodzenia do widoku:
  - otwarcie „Ustawień” (`getByRole('button', { name: 'Ustawienia' })`) przed zapytaniem o region „Przedmioty” lub „Dane”;
  - wybór przedmiotu przez `user.click(getByRole('radio', { name: … }))` zamiast `user.selectOptions(getByLabelText('Przedmiot'), …)`;
  - w T20-A1 przycisk „Dodaj” przedmiotu sprawdzany w oknie „Ustawienia” zamiast na głównym ekranie.
  Oczekiwane wartości i asercje o danych bez zmian.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika. Test ID: prefiks `T21-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t21-activity-hero`).
- [ ] Wszystkie istniejące testy zielone po zmianach dozwolonych w „Ograniczeniach”.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 1 przedmiot i kilka sesji):
  - 1280×800: `document.querySelector('.heatmap-scroll').scrollWidth <= document.querySelector('.heatmap-scroll').clientWidth`; cele i podsumowanie obok siebie;
  - 360×740: przycisk „Start” w pierwszym ekranie bez przewijania (`getBoundingClientRect().bottom <= 740`); `document.documentElement.scrollWidth <= document.documentElement.clientWidth` z zamkniętymi oknami i z otwartymi „Ustawieniami”;
  - pigułki: Tab do grupy, strzałki zmieniają przedmiot, fokus widoczny.
  Wynik (liczby i zrzuty ekranu 360 px i 1280 px) w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T21-L1 | `App.layout.test.tsx` | start aplikacji z 1 przedmiotem | regiony w kolejności DOM: „Aktywność”, „Sesja”, „Cele tygodniowe”, „Podsumowanie”; brak regionów „Przedmioty” i „Dane” w drzewie dostępności; przyciski „Dodaj sesję”, „Historia”, „Ustawienia” |
| T21-L2 | `App.layout.test.tsx` | klik „Ustawienia” | okno o nazwie „Ustawienia” z regionami „Przedmioty” i „Dane”; fokus na polu „Nazwa”; `dialog.close()` → fokus na „Ustawienia” |
| T21-L3 | `App.layout.test.tsx` | brak przedmiotów → „Dodaj przedmiot” w „Sesji” → dodanie „Fizyka” w oknie → zamknięcie | okno „Ustawienia” otwarte po kliku; po zamknięciu w „Sesji” radio „Fizyka” zaznaczone |
| T21-T1 | `TimerPanel.test.tsx` | 2 przedmioty | dwa radia w grupie „Przedmiot”, pierwsze zaznaczone |
| T21-T2 | `TimerPanel.test.tsx` | klik radia drugiego przedmiotu → „Start” | trwająca sesja w repo ma `subjectId` drugiego przedmiotu |
| T21-H1 | `ActivityPage.test.tsx` | sesja dziś 45 min, wczoraj 30 min | „Dziś” → „45 min”; „Obecna seria” → „2 dni” |
| T21-H2 | `ActivityPage.test.tsx` | brak sesji | „Dziś” → „0 min” |

## Review Focus

- Pigułki jako natywne radia: nazwa dostępna = nazwa przedmiotu, strzałki działają, fokus widoczny, brak własnej obsługi klawiszy.
- Brak regresji T15 (karta dnia, roving tabindex) i T06 (przewinięcie mapy do bieżącego tygodnia na telefonie).
- Kolory tylko przez zmienne `:root` (przygotowanie T22).
- Architekt sprawdza 360 px i 1280 px w przeglądarce i prosi Dawida o ocenę wyglądu na telefonie.
