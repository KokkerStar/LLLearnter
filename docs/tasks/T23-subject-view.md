# T23 — Lista przedmiotów i widok przedmiotu

**Status:** done (PR #65, review Architekta 2026-12-18)

## Cel

Główny ekran pokazuje aktywność, listę przedmiotów i ogólne podsumowania. Stuknięcie przedmiotu otwiera jego widok: timer tylko dla tego przedmiotu, jego zagadnienia do powtórki i jego czas. Trwająca sesja jest widoczna z każdego miejsca i nie przerywa się przy zmianie widoku.

## Kontekst

- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T23.
- Model już jest „per przedmiot”: `StudySession.subjectId`, `ReviewTopic.subjectId`, `TopicService.listOpen(subjectId)`, `OpenTopics({ subjectId })`, `PeriodSummary.bySubjectMs`, `WeekTotals.bySubjectMs`. Timer dopuszcza jedną trwającą sesję w całej aplikacji (`TimerError` `activeExists`).
- Obecny układ (T21): `src/ui/App.tsx` — `ActivityPage`, `TimerPanel` z pigułkami przedmiotów (`subject-picker`), `.app-secondary` (`WeeklyGoalsPage`, `SummaryPage`); okna „Dodaj”, „Historia”, „Ustawienia” (`src/ui/common/Dialog.tsx`).
- Uwaga z review T21 (PR #62): fokus po zamknięciu „Ustawień” otwartych z pustego stanu timera trafia na `body` — to zadanie ją usuwa (pusty stan przenosi się na listę przedmiotów).
- Nawigacja: hash w adresie, bez biblioteki routera. Działa z `base` `/LLLearnter/`, `navigateFallback` service workera i przyciskiem/gestem „wstecz” (Android, przeglądarka).
- Skille: `vercel-react-best-practices`, `frontend-design`. `tdd` nie dotyczy (domena, `src/app/` i storage bez zmian). `find-skills`: wzorzec hash-route bez biblioteki jest standardowy; brak skilla do dodania.
- Zależność: T21. Niezależne od T22 (motyw); oba zmieniają `styles.css`, drugi w kolejności merge'u robi rebase.

## Kroki

Plan wdrożenia: [`T23-subject-view.plan.md`](T23-subject-view.plan.md).

## Kontrakty

### `src/ui/navigation.ts` (nowy)

```ts
export type Route = { view: 'home' } | { view: 'subject'; subjectId: string };
export function parseRoute(hash: string): Route;      // '#/przedmiot/<id>' → subject; wszystko inne → home
export function routeHref(route: Route): string;      // home → '#/', subject → '#/przedmiot/<encodeURIComponent(id)>'
export function useRoute(): Route;                    // stan z location.hash, aktualizowany na 'hashchange'
export function replaceRoute(route: Route): void;    // history.replaceState + zdarzenie 'hashchange', bez wpisu historii
```

- Przejścia to zwykłe linki `<a href={routeHref(...)}>` (nowy wpis historii, „wstecz” wraca). Zamiana trasy bez wpisu (nieznany przedmiot) tylko przez `replaceRoute`.
- Po zmianie trasy: `window.scrollTo(0, 0)` i fokus na nagłówku `h1`/`h2` nowego widoku (`tabIndex={-1}`).

### `src/ui/App.tsx`

- Nagłówek i okna „Dodaj”, „Historia”, „Ustawienia” bez zmian; widoczne w obu widokach.
- `route.view === 'home'` → `ActiveSessionBar`, `ActivityPage`, `SubjectList`, `.app-secondary` (`WeeklyGoalsPage`, `SummaryPage`).
- `route.view === 'subject'` → `ActiveSessionBar` (gdy sesja trwa dla innego przedmiotu), `SubjectView`.
- Przedmiot z trasy nie istnieje albo jest zarchiwizowany i nie ma trwającej sesji → widok główny, `replaceState('#/')`.
- „Dodaj” w widoku przedmiotu otwiera formularz z tym przedmiotem wybranym (`AddSessionPanel` prop `defaultSubjectId?: string`); na widoku głównym jak dziś.

### `src/ui/home/SubjectList.tsx` (nowy)

- Region „Twoje przedmioty” (`<section aria-labelledby>`, nagłówek o tej treści; inna nazwa niż „Przedmioty” w oknie „Ustawienia”, bo dwa regiony o tej samej nazwie są nierozróżnialne dla czytnika ekranu i dla zapytań w testach), lista aktywnych przedmiotów w kolejności z `useSubjectList()`.
- Pozycja = link do widoku przedmiotu: kropka koloru, nazwa, „Dziś: X” (`summary.getOverview()` → `today.bySubjectMs[id]`), „Tydzień: X / cel Y” (`goals.getWeek()` → `bySubjectMs[id]`; „/ cel” tylko gdy `weeklyGoalMinutes`), znacznik „trwa” przy przedmiocie trwającej sesji. Dostępna nazwa linku zaczyna się od nazwy przedmiotu.
- Brak aktywnych przedmiotów: „Dodaj przedmiot, aby zacząć.” + przycisk „Dodaj przedmiot” → okno „Ustawienia” (fokus wraca na ten przycisk, bo zostaje w DOM do zamknięcia okna).
- Odświeżanie po zdarzeniach przedmiotów i sesji (`subscribe` jak w `WeeklyGoalsPage`).

### `src/ui/subject/SubjectView.tsx` (nowy)

```ts
type SubjectViewProps = { subjectId: string };
```

- Nagłówek: link „‹ Przedmioty” (`href="#/"`) i `h2` z kropką koloru i nazwą przedmiotu (`tabIndex={-1}`).
- Statystyki przedmiotu: „Dziś”, „7 dni”, „Łącznie” z `summary.getOverview()` (`today` / `7d` / `all` → `bySubjectMs[subjectId] ?? 0`) i „Ten tydzień: X / cel Y” z `goals.getWeek()`. Bez nowych agregacji.
- `TimerPanel subjectId={subjectId}` (zawiera „Do powtórki” tego przedmiotu, jak dziś).

### `src/ui/timer/TimerPanel.tsx`

```ts
type TimerPanelProps = { subjectId: string };   // zastępuje onAddSubject i pigułki z T21
```

- Bezczynny: przycisk „Start” dla `subjectId` (pełna szerokość < 560 px, min. 44 px), pod nim `OpenTopics subjectId`.
- Trwa sesja tego przedmiotu: zegar, Pauza/Wznów, Stop, notatka, `OpenTopics` — bez zmian (T05, T12).
- Trwa sesja innego przedmiotu: „Trwa sesja: <nazwa> (<zegar>).” + link „Przejdź do <nazwa>”; „Start” niewidoczny; `OpenTopics subjectId` widoczne.
- Usunięte: `subject-picker`, `subject-chip`, prop `onAddSubject`, pusty stan „Dodaj przedmiot” (przeniesiony do `SubjectList`).

### `src/ui/timer/ActiveSessionBar.tsx` (nowy)

- Gdy trwa sesja (`timer.getActive()`, odświeżane po zdarzeniach sesji): pasek `<aside aria-label="Trwająca sesja">` (bez regionu live, żeby zegar nie był odczytywany co sekundę) z kropką, nazwą przedmiotu, zegarem (co 1 s tylko gdy pasek widoczny), dopiskiem „pauza” w pauzie i linkiem „Otwórz” do widoku przedmiotu. Brak sesji → nic.
- Bez Stop/Pauzy w pasku: sterowanie (z potwierdzeniem > 12 h z T05) zostaje w `TimerPanel`.

### CSS — `src/ui/styles.css`

- Lista przedmiotów: jedna kolumna < 1024 px, dwie od 1024 px; pozycja min. 44 px wysokości, cała klikalna, `:focus-visible` widoczny.
- Pasek sesji: przyklejony pod nagłówkiem (`position: sticky`), nie zasłania treści okien.
- Nowe kolory tylko jako zmienne `:root` (T22).
- Usunięcie reguł `.subject-picker`, `.subject-chip*`, `.timer-empty*`.

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Trwa sesja A, wejście w widok B | „Trwa sesja: A” + „Przejdź do A”; bez „Start”; pasek sesji widoczny |
| Trwa sesja, zmiana widoku / „wstecz” / przeładowanie | sesja trwa (stan w bazie, jak T05); pasek pokazuje ją na każdym widoku poza widokiem jej przedmiotu |
| Adres z nieznanym lub zarchiwizowanym przedmiotem (bez trwającej sesji) | widok główny, hash `#/` bez nowego wpisu historii |
| Zarchiwizowanie przedmiotu w „Ustawieniach”, gdy otwarty jest jego widok | po zamknięciu okna widok główny |
| Zarchiwizowany przedmiot z trwającą sesją | widok przedmiotu działa (Stop dostępny); brak go na liście, pasek prowadzi do niego |
| Brak przedmiotów | lista: tekst + „Dodaj przedmiot” → „Ustawienia”; po zamknięciu fokus na tym przycisku |
| Brak sesji | statystyki „0 min”; lista „Dziś: 0 min” |
| Wiele przedmiotów (np. 12) | lista przewija się ze stroną; bez poziomego przewijania przy 360 px |
| Start PWA z ekranu głównego | `start_url` `./` → widok główny |

## Pliki

Utwórz: `src/ui/navigation.ts`, `src/ui/navigation.test.ts`, `src/ui/home/SubjectList.tsx`, `src/ui/subject/SubjectView.tsx`, `src/ui/timer/ActiveSessionBar.tsx`, `src/ui/App.navigation.test.tsx`.

Zmień: `src/ui/App.tsx`, `src/ui/timer/TimerPanel.tsx`, `src/ui/sessions/AddSessionPanel.tsx`, `src/ui/styles.css`, `src/ui/App.test.tsx`, `src/ui/App.layout.test.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/sessions/SessionsPage.test.tsx`, `src/ui/activity/ActivityPage.test.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/summary/SummaryPage.test.tsx`.

Pliki testów zmieniają się tylko tam, gdzie test dochodzi do timera albo do pustego stanu przedmiotów.

## Ograniczenia

- Bez nowych zależności (w tym routera). Domena, `src/app/`, storage, model danych, `DB_VERSION`, format kopii bez zmian.
- Zmiany istniejących testów tylko w krokach dochodzenia do widoku: przejście linkiem przedmiotu (`getByRole('link', { name: /^<nazwa>/ })`) przed zapytaniem o region „Sesja”, zamiast wyboru pigułki. Testy pigułek i pustego stanu timera (T21-T1, T21-T2, T21-L3) zastępują T23-V2, T23-V3, T23-L2; ich usunięcie wymienić w raporcie.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika; `afterEach` przywraca `window.location.hash = ''`. Test ID: prefiks `T23-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t23-subject-view`).
- [ ] Wszystkie istniejące testy zielone po zmianach dozwolonych w „Ograniczeniach”.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 360×740 i 1280×800, 3 przedmioty): lista → widok → „wstecz” przeglądarki wraca do listy; sesja trwa po przeładowaniu w widoku przedmiotu; pasek sesji na liście; `document.documentElement.scrollWidth <= document.documentElement.clientWidth` na obu widokach. Wynik i zrzuty w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T23-N1 | `navigation.test.ts` | `parseRoute` dla `''`, `'#/'`, `'#/przedmiot/a%20b'`, `'#/inne'` | home, home, subject `'a b'`, home |
| T23-N2 | `navigation.test.ts` | `routeHref` dla obu tras | `'#/'`, `'#/przedmiot/a%20b'` |
| T23-L1 | `App.navigation.test.tsx` | start z 2 przedmiotami | regiony „Aktywność”, „Twoje przedmioty”, „Cele tygodniowe”, „Podsumowanie”; brak regionu „Sesja”; dwa linki przedmiotów |
| T23-L2 | `App.navigation.test.tsx` | brak przedmiotów → „Dodaj przedmiot” | okno „Ustawienia”; `dialog.close()` → fokus na „Dodaj przedmiot” |
| T23-V1 | `App.navigation.test.tsx` | link „Matematyka” | `h2` „Matematyka” z fokusem; region „Sesja” z „Start”; link „‹ Przedmioty” |
| T23-V2 | `App.navigation.test.tsx` | widok „Fizyka” → „Start” | trwająca sesja w repo ma `subjectId` „Fizyki” |
| T23-V3 | `App.navigation.test.tsx` | sesja trwa w „Matematyce”; przejście do „Fizyki” | „Trwa sesja: Matematyka”, link „Przejdź do Matematyka”, brak „Start” |
| T23-V4 | `App.navigation.test.tsx` | sesja trwa; powrót do listy | pasek z „Matematyka” i linkiem „Otwórz”; sesja w repo nadal bez `endedAt` |
| T23-V5 | `App.navigation.test.tsx` | hash `#/przedmiot/nieznany` przy starcie | widok główny, `location.hash === '#/'` |
| T23-V6 | `App.navigation.test.tsx` | sesje dziś 45 min i wczoraj 30 min dla „Matematyki”; jej widok | „Dziś” 45 min, „7 dni” 1 h 15 min, „Łącznie” 1 h 15 min |
| T23-V7 | `App.navigation.test.tsx` | widok „Fizyka” → „Dodaj” | pole „Przedmiot” w oknie ma wartość „Fizyki” |

## Review Focus

- Jedna trwająca sesja: brak ścieżki, która uruchamia drugą albo zatrzymuje sesję przy zmianie widoku.
- „Wstecz” na Androidzie: najpierw zamyka otwarte okno (natywny `dialog`), dopiero potem zmienia widok.
- iPhone (PWA z ekranu głównego, brak paska przeglądarki): link „‹ Przedmioty” jedynym pewnym powrotem — musi być widoczny bez przewijania.
- Liczba odczytów: lista nie woła `topics.listOpen` per przedmiot (bez liczników zagadnień w tym zadaniu).
