# T23 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki brzegowe, testy `T23-*`, ograniczenia, kryteria): [`T23-subject-view.md`](T23-subject-view.md). Skille: `vercel-react-best-practices` (komponenty, hooki), `frontend-design` (lista i widok przedmiotu). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** lista przedmiotów na ekranie głównym, widok przedmiotu pod `#/przedmiot/<id>`, pasek trwającej sesji; timer bez pigułek.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, teksty i etykiety dokładnie jak w „Kontrakty” specyfikacji.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T23-V3: shows running session of another subject instead of Start', ...)`.
- W każdym pliku testów, który renderuje `App`: `afterEach(() => { cleanup(); window.location.hash = ''; })`. W jsdom 31 klik w `<a href="#/…">` zmienia `location.hash` i wysyła `hashchange` (sprawdzone prototypem); czekaj na nowy widok przez `findBy…`.
- Przejście do widoku przedmiotu w testach: `await user.click(screen.getByRole('link', { name: /^Matematyka/ }))`, potem `await screen.findByRole('heading', { name: 'Matematyka' })`.
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t23-subject-view`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: nawigacja

**Pliki:** utwórz `src/ui/navigation.ts`, `src/ui/navigation.test.ts`.

- [ ] Testy T23-N1, T23-N2 (środowisko node wystarcza dla `parseRoute`/`routeHref`).
- [ ] `npx vitest run src/ui/navigation.test.ts` → FAIL.
- [ ] `parseRoute`: dopasowanie `^#\/przedmiot\/(.+)$`, `decodeURIComponent` w `try` (błąd dekodowania → home); pusty `subjectId` → home.
- [ ] `useRoute`: `useSyncExternalStore` z `subscribe` = nasłuch `hashchange` na `window`, `getSnapshot` = `window.location.hash`; zwraca `parseRoute(snapshot)`. Brak własnego stanu kopiującego hash.
- [ ] Eksport pomocnika `replaceRoute(route: Route): void` = `history.replaceState(null, '', routeHref(route))` + `window.dispatchEvent(new HashChangeEvent('hashchange'))` (jedyna droga zmiany bez wpisu historii).
- [ ] `npx vitest run src/ui/navigation.test.ts` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): hash route helpers`

## Krok 2: `TimerPanel` dla jednego przedmiotu i `ActiveSessionBar`

**Pliki:** zmień `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`; utwórz `src/ui/timer/ActiveSessionBar.tsx`.

- [ ] `TimerPanel({ subjectId })`: usuń `selectedSubjectId`, `effectiveSelectedId`, `subject-picker`, pusty stan z `onAddSubject`; „Start” woła `timer.start(subjectId)`; `OpenTopics subjectId={subjectId}` w stanie bezczynnym.
- [ ] Trwa sesja innego przedmiotu (`session.subjectId !== subjectId`): tekst „Trwa sesja: <nazwa> (<zegar>).” i link „Przejdź do <nazwa>” (`routeHref`); bez przycisków sterowania; zegar z istniejącego interwału.
- [ ] `ActiveSessionBar({ hideForSubjectId?: string })`: `timer.getActive()` po starcie i po `sessions.subscribe`; nazwa z `useSubjectList()` (także zarchiwizowane); interwał 1 s tylko gdy sesja trwa i nie jest w pauzie; `<aside aria-label="Trwająca sesja">` z kropką, nazwą, zegarem, „pauza” i linkiem „Otwórz”. `hideForSubjectId === session.subjectId` → nic.
- [ ] `TimerPanel.test.tsx`: helper `openSubject(user, name)` przed zapytaniem o region „Sesja”; usuń T21-T1, T21-T2 (zastąpione przez T23-V2); W2, W8 bez pigułek (przejście do widoku zamiast `click(radio)`); asercje o danych bez zmian.
- [ ] Commit po kroku 3 (testy wymagają nowego `App`).

## Krok 3: lista, widok przedmiotu, `App`

**Pliki:** utwórz `src/ui/home/SubjectList.tsx`, `src/ui/subject/SubjectView.tsx`, `src/ui/App.navigation.test.tsx`; zmień `src/ui/App.tsx`, `src/ui/sessions/AddSessionPanel.tsx`, `src/ui/styles.css` i pliki testów z „Pliki” specyfikacji, które dochodzą do timera.

- [ ] Testy T23-L1, T23-L2, T23-V1–V7 w `App.navigation.test.tsx` (helper `renderApp` jak w `App.test.tsx`; V5: `window.location.hash = '#/przedmiot/nieznany'` przed `render`).
- [ ] `npx vitest run src/ui/App.navigation.test.tsx` → FAIL.
- [ ] `SubjectList`: `summary.getOverview()` i `goals.getWeek()` z sekwencją żądań i `subscribe` jak w `WeeklyGoalsPage`; trwająca sesja z `timer.getActive()` dla znacznika „trwa”; `<ul>` z `<li><a className="subject-link" href={routeHref(...)}>`; pusty stan z przyciskiem `onAddSubject`.
- [ ] `SubjectView({ subjectId })`: przedmiot z `useSubjectList()`; `h2` z `ref` i `tabIndex={-1}`; `useEffect` na `subjectId`: `window.scrollTo(0, 0)` i `ref.current?.focus()`; statystyki z `summary.getOverview()` / `goals.getWeek()`; `TimerPanel subjectId`.
- [ ] `App`: `const route = useRoute()`; przedmiot trasy: aktywny albo z trwającą sesją → `SubjectView`; wczytane przedmioty i brak takiego → `replaceRoute({ view: 'home' })` w `useEffect` (nie w renderze). Zarchiwizowanie przy otwartym widoku obsługuje ta sama reguła. `AddSessionPanel defaultSubjectId={route.view === 'subject' ? route.subjectId : undefined}`.
- [ ] `AddSessionPanel`: `defaultSubjectId` (gdy aktywny) jako wartość początkowa pola „Przedmiot”, inaczej pierwszy aktywny jak dziś; zmiana `defaultSubjectId` przy zamkniętym, nieruszonym formularzu → nowy `key` formularza (szkic po Escape zostaje bez zmian, reguła T20).
- [ ] Istniejące testy (`App.test.tsx`, `App.layout.test.tsx`, `OpenTopics.test.tsx`, `SessionsPage.test.tsx`, `ActivityPage.test.tsx`, `WeeklyGoalsPage.test.tsx`, `SummaryPage.test.tsx`): `openSubject` przed regionem „Sesja”; T21-L1 → kolejność regionów z listą „Twoje przedmioty” zamiast „Sesji”; T21-L3 usunięty (zastąpiony przez T23-L2); `afterEach` z resetem hash. Tylko zmiany dozwolone w „Ograniczeniach”.
- [ ] `styles.css`: `.subject-list` (1 kolumna, 2 od 1024 px), `.subject-link` (min. 44 px, cała karta klikalna, `:focus-visible`), `.subject-view-header` (link „‹ Przedmioty” + nagłówek w jednym wierszu, zawijanie na 360 px), `.subject-stats`, `.active-session-bar` (`position: sticky; top: 0`, `z-index` niższy niż okna `dialog` w top layer); usuń `.subject-picker`, `.subject-chip*`, `.timer-empty*`; nowe kolory jako zmienne `:root`.
- [ ] `npm test` → PASS; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): subject list and subject view with hash navigation`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie wg kryteriów akceptacji (`npm run build` ; `npm run preview`, 360×740 i 1280×800, 3 przedmioty): lista → widok → „wstecz” przeglądarki; Start → przeładowanie (F5) w widoku → sesja trwa; powrót na listę → pasek z zegarem; widok innego przedmiotu → „Trwa sesja”; Escape w otwartym oknie nie zmienia widoku; `scrollWidth <= clientWidth` na obu widokach. Liczby i zrzuty w raporcie.
- [ ] Push gałęzi `t23-subject-view`, PR do `main` z szablonu (raport + pakiet); w „Kryteria akceptacji” T23-N1–N2, T23-L1–L2, T23-V1–V7 z nazwami testów i lista usuniętych/zmienionych testów (T21-T1, T21-T2, T21-L3).
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
