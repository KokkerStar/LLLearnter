# T05b — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki M/H/F/R/W, ograniczenia, kryteria): [`T05b-manual-sessions.md`](T05b-manual-sessions.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–5 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** historia sesji z ręcznym dodaniem, korektą i usunięciem — od walidacji w `src/domain/` przez serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('M3: detects overlap within the same subject', ...)`.
- Stałe i fabryki testów jak w `src/app/timer.test.ts` i `src/ui/timer/TimerPanel.test.tsx` (`MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika).
- Czasy w testach UI liczone względem `clock` (np. początek `clock − 2 * HOUR`, koniec `clock − 30 * MIN`), wpisywane przez `fireEvent.change(el, { target: { value: toDateTimeLocalValue(ms) } })`.
- Raport w **opisie PR** (kryterium akceptacji).

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t05b-manual-sessions`
- [ ] `npm test` → 99 testów zielonych.

## Krok 1: domena — walidacja sesji

**Pliki:** utwórz `src/domain/sessionInput.ts`, `src/domain/sessionInput.test.ts`; zmień `src/domain/index.ts`.
**Produkuje:** `SESSION_NOTE_MAX`, `SessionInput`, `SessionError`, `SessionErrors`, `SessionValidationContext`, `normalizeSessionInput`, `validateSessionInput`.

- [ ] Testy M1–M6 w `sessionInput.test.ts`. Lokalne fabryki `subject(p)` i `session(p)`; godziny w M3 jako `Date.UTC(2026, 5, 14, h, m)`.
- [ ] `npx vitest run src/domain/sessionInput.test.ts` → FAIL.
- [ ] `sessionInput.ts` wg „Reguły domeny”. Czas efektywny dla reguły > 12 h: `endedAt − startedAt − (self?.pausedMs ?? 0)` porównany z `LONG_SESSION_MS` z `./session.ts` (import, bez zmian w `session.ts`). Przecięcie: `a.start < b.end && b.start < a.end`.
- [ ] `npx vitest run src/domain` → PASS.
- [ ] `index.ts`: dopisz `export * from './sessionInput.ts';`
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add session input validation`

## Krok 2: app — emiter zmian, serwis sesji, powiadomienia timera

**Pliki:** utwórz `src/app/events.ts`, `src/app/sessions.ts`, `src/app/sessions.test.ts`; zmień `src/app/timer.ts`, `src/app/timer.test.ts`, `src/app/index.ts`.
**Konsumuje:** krok 1.
**Produkuje:** `ChangeEmitter`, `createChangeEmitter`, `SessionResult`, `SessionService`, `createSessionService`, `AppServices.sessions`.

- [ ] Testy H1–H6 w `sessions.test.ts` (fabryka: `events = createChangeEmitter()`, `sessions = createSessionService(deps, events)`, listener `vi.fn()` przez `sessions.subscribe`). H7 w `timer.test.ts` przez `createAppServices` (import z `./index.ts`).
- [ ] `npx vitest run src/app` → FAIL.
- [ ] `events.ts`: `Set` listenerów; `emit()` woła każdy; `subscribe` zwraca wypisanie.
- [ ] `sessions.ts` wg „Reguły `app/`”. Rekord budowany od zera z pól kontraktu (wzorzec `buildSubject`), żeby pusta notatka = brak klucza.
- [ ] `timer.ts`: drugi, opcjonalny argument `events`; `events?.emit()` po każdym udanym `save` (`start`, `pause`, `resume`, `stop`). Istniejące testy B1–B7 bez zmian.
- [ ] `index.ts`: `createAppServices` tworzy `const sessionEvents = createChangeEmitter()`, przekazuje go do `createTimerService` i `createSessionService`; `export * from './events.ts'` i `'./sessions.ts'`.
- [ ] `npx vitest run src/app` → PASS.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add session service and change events`

## Krok 3: UI — `formatDateTime`, błędy wczytania, poprawka `TimerPanel`

**Pliki:** zmień `src/ui/format.ts`, `src/ui/format.test.ts`, `src/ui/subjects/useSubjectList.ts`, `src/ui/subjects/SubjectsPage.test.tsx`, `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`.

- [ ] `format.test.ts`: F2. `format.ts`: `formatDateTime` przez `getDate()`/`getMonth()`/`getFullYear()`/`getHours()`/`getMinutes()` i `pad2`.
- [ ] `useSubjectList`: zwraca dodatkowo `error: boolean` (rozszerzenie zwracanego obiektu); `catch` przy wczytaniu → `error = true`. `SubjectsPage` i `TimerPanel` przy `error` pokazują „Nie udało się wczytać danych. Odśwież stronę.” (`role="alert"`).
- [ ] `TimerPanel`: `catch` przy `timer.getActive()` na starcie → ten sam komunikat wczytania. Wynik `noActive` / `activeExists` / `invalidState` z dowolnej operacji → `timer.getActive()` i `setSession(...)`.
- [ ] Test W11 w `TimerPanel.test.tsx`: start przez UI, potem `repos.sessions.save({ ...active, endedAt: clock })` poza panelem, klik „Pauza” → `findByRole('button', { name: 'Start' })`.
- [ ] `npx vitest run src/ui` → PASS (wszystkie dotychczasowe + F2 + W11).
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `fix(ui): handle load errors and stale timer state`

## Krok 4: UI — `SessionsPage` i `SessionForm`

**Pliki:** utwórz `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionForm.tsx`, `src/ui/sessions/SessionsPage.test.tsx`; zmień `src/ui/App.tsx`.

- [ ] `SessionsPage.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)`; helper `renderApp(seed?)` jak w `TimerPanel.test.tsx`; zapytania zawężone do `within(screen.getByRole('region', { name: 'Historia sesji' }))`. Testy R1–R8.
  - R4: sesja `clock − 13 * HOUR` → `clock`; po pierwszym „Zapisz” `getByRole('checkbox', { name: 'Potwierdzam sesję dłuższą niż 12 h' })`.
  - R6: przyciski pozycji przez `getByRole('button', { name: \`Usuń sesję z ${formatDateTime(startedAt)}\` })`.
  - R7: start i stop w regionie „Sesja”, potem pozycja w regionie „Historia sesji”.
  - R8: `vi.spyOn(repos.sessions, 'save').mockRejectedValueOnce(...)` przed „Zapisz”; osobno `vi.spyOn(repos.sessions, 'listAll').mockRejectedValueOnce(...)` przed renderem.
- [ ] `npx vitest run src/ui/sessions` → FAIL.
- [ ] `SessionsPage.tsx`: sekcja `aria-labelledby` z nagłówkiem „Historia sesji”; lista z `sessions.listRecent(20)` w `useEffect` (flaga anulowania, licznik żądań, ponowne wczytanie po `sessions.subscribe`, wypisanie w cleanup); przedmioty z `useSubjectList()`; stany `adding`, `editingId`, `confirmDeleteId`, `saveError`, `loadError`.
- [ ] `SessionForm.tsx`: props: wartości początkowe (`SessionInput`), lista przedmiotów do wyboru, `onSubmit(input, confirmLong) => Promise<SessionErrors>` (`{}` = sukces), `onCancel`. Checkbox potwierdzenia widoczny po błędzie `longSessionNeedsConfirm` i przy edycji sesji > 12 h. Mapa `SessionError` → komunikat ze specyfikacji. Nieczytelne pole daty → błąd `range: 'rangeInvalid'` bez wywołania serwisu.
- [ ] Lista wyboru przedmiotu: aktywne + (przy edycji) przedmiot edytowanej sesji, jeśli zarchiwizowany.
- [ ] `App.tsx`: nagłówek, `<TimerPanel />`, `<SessionsPage />`, `<SubjectsPage />`. Istniejące testy zawężaj przez `within(region)`, jeśli zapytanie trafia w nowy widok.
- [ ] `npx vitest run src/ui` → PASS.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add session history with manual entry`

## Krok 5: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Style listy historii (wiersz: kropka, przedmiot, zakres godzin, czas `tabular-nums`, notatka mniejszą czcionką, etykieta „ręczna”), formularza sesji (pola daty pełnej szerokości na 360 px) i potwierdzenia usunięcia (kolor ostrzeżenia z istniejących zmiennych).
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts src/main.tsx src/domain/session.ts src/domain/timer.ts` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): dodanie sesji ręcznej, edycja sesji z timera, usunięcie z potwierdzeniem, sesja zatrzymana timerem od razu w historii, przeładowanie strony. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style session history`
- [ ] Push gałęzi `t05b-manual-sessions`, PR do `main`; **raport w formacie `AGENTS.md` w opisie PR**, w „Kryteria akceptacji” lista M1–M6, H1–H7, F2, R1–R8, W11 z nazwami testów.
