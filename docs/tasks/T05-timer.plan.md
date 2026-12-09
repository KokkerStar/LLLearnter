# T05 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki D/V/A/B/F/W, ograniczenia, kryteria): [`T05-timer.md`](T05-timer.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–5 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** timer sesji od przejść w `src/domain/` przez serwis w `src/app/` do panelu w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('B5: requires confirmation to stop a session over 12 h', ...)`.
- Stałe testowe: `HOUR = 60 * 60 * 1000`, `MIN = 60 * 1000`; zegar `let clock = Date.UTC(2026, 5, 14, 12, 0); const now = () => clock;`; `newId` z licznika (`'id-1'`, `'id-2'`, …).
- Brak klucza sprawdzaj przez `'pausedAt' in session` → `false`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t05-timer`
- [ ] `npm test` → 72 testy zielone (T02–T04).

## Krok 1: domena — przejścia timera i `isNameTaken`

**Pliki:** utwórz `src/domain/timer.ts`, `src/domain/timer.test.ts`; zmień `src/domain/subject.ts`, `src/domain/subject.test.ts`, `src/domain/index.ts`.
**Produkuje:** `TimerState`, `timerState`, `pauseSession`, `resumeSession`, `stopSession`, `isNameTaken`.

- [ ] Testy D1–D5 w `timer.test.ts`; V7 w `subject.test.ts`.
- [ ] `npx vitest run src/domain/timer.test.ts src/domain/subject.test.ts` → FAIL.
- [ ] `timer.ts` wg „Reguły domeny”. Wynik budowany od zera z pól sesji (wzorzec `buildSubject` z `src/app/subjects.ts`), żeby `pausedAt` znikał jako klucz. Komunikat wyjątku zawiera bieżący stan, np. `Cannot pause session in state paused`.
- [ ] `subject.ts`: `isNameTaken` wg reguły; `validateSubjectInput` używa jej do `nameTaken`.
- [ ] `npx vitest run src/domain` → PASS (V1–V6 bez zmian oczekiwań).
- [ ] `index.ts`: dopisz `export * from './timer.ts';`
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add timer transitions and isNameTaken`

## Krok 2: app — `subscribe` przedmiotów i serwis timera

**Pliki:** utwórz `src/app/timer.ts`, `src/app/timer.test.ts`; zmień `src/app/subjects.ts`, `src/app/subjects.test.ts`, `src/app/index.ts`.
**Konsumuje:** krok 1.
**Produkuje:** `SubjectService.subscribe`, `TimerError`, `TimerResult`, `TimerService`, `createTimerService`, `AppServices` z `timer` i `now`.

- [ ] Test A7 w `subjects.test.ts`; testy B1–B7 w `timer.test.ts`. Fabryka testu timera tworzy `repos`, `subjects = createSubjectService(deps)` i `timer = createTimerService(deps)` na tych samych `deps`; przedmioty zakładaj przez `subjects.create`.
  - B3: przesuwaj `clock` między wywołaniami; sprawdź `pausedMs` zapisanej sesji i `effectiveMs(session, clock)`.
  - B5: sesja startuje w `clock`, potem `clock += 12 * HOUR` (stop OK) / `clock += 12 * HOUR + MIN` (`longSessionNeedsConfirm`, `repos.sessions.get` zwraca rekord bez `endedAt`).
- [ ] `npx vitest run src/app` → FAIL.
- [ ] `subjects.ts`: zbiór listenerów (`Set<() => void>`); `notify()` po każdym udanym `save` w `create`, `update`, `archive`, `restore` (archiwizacja już zarchiwizowanego nic nie zapisuje i nie powiadamia); `restore` sprawdza konflikt przez `isNameTaken(current.name, active, id)`.
- [ ] `timer.ts` wg „Reguły `app/`”: `getActive` → `repos.sessions.getActive()`; każda operacja czyta aktywną sesję z repo (jedno źródło prawdy), stosuje funkcję z domeny i zapisuje wynik.
- [ ] `index.ts`: `createAppServices(deps)` → `{ subjects: createSubjectService(deps), timer: createTimerService(deps), now: deps.now }`; `export * from './timer.ts';`.
- [ ] `npx vitest run src/app` → PASS.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add timer service and subject subscriptions`

## Krok 3: UI — `formatClock`, `useSubjectList`, `SubjectsPage` na wspólnej liście

**Pliki:** utwórz `src/ui/format.ts`, `src/ui/format.test.ts`, `src/ui/subjects/useSubjectList.ts`; zmień `src/ui/subjects/SubjectsPage.tsx`, `src/ui/subjects/SubjectsPage.test.tsx`.

- [ ] `format.test.ts` (środowisko node, bez `jsdom`): F1.
- [ ] `format.ts`: `formatClock` wg kontraktu. Tamże dwie funkcje dla pola `datetime-local` (czas lokalny przeglądarki): `toDateTimeLocalValue(ms: number): string` → `'YYYY-MM-DDTHH:mm'` przez `getFullYear()`/`getMonth()`/… oraz `fromDateTimeLocalValue(value: string): number | undefined` → `new Date(value).getTime()`, `NaN`/pusty → `undefined`.
- [ ] `npx vitest run src/ui/format.test.ts` → PASS.
- [ ] `useSubjectList.ts`: `useEffect` z flagą `cancelled` i licznikiem żądań; ładuje `subjects.list({ includeArchived: true })` przy montowaniu i po każdym powiadomieniu z `subjects.subscribe`; cleanup wypisuje listener i ustawia `cancelled`.
- [ ] `SubjectsPage.tsx`: lista z `useSubjectList()` zamiast lokalnego ładowania i `refreshSubjects`; obsługa zdarzeń w `try/catch` → stan `saveError` i `<p role="alert">Nie udało się zapisać zmian. Spróbuj ponownie.</p>` nad listą (czyszczony przy następnej udanej operacji).
- [ ] `SubjectsPage.test.tsx`: test `W10: shows save error in subjects page` — `vi.spyOn(repos.subjects, 'save').mockRejectedValueOnce(new Error('db'))` przed „Archiwizuj” → komunikat błędu, przedmiot nadal na liście aktywnych.
- [ ] `npx vitest run src/ui` → U1–U7 zielone.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `refactor(ui): share subject list via subscription`

## Krok 4: UI — `TimerPanel`

**Pliki:** utwórz `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/LongSessionConfirm.tsx`, `src/ui/timer/TimerPanel.test.tsx`; zmień `src/ui/App.tsx`.

- [ ] `TimerPanel.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(() => { cleanup(); vi.useRealTimers(); })`; helper `renderApp(seed?)` jak w `SubjectsPage.test.tsx`, z mutowalnym `clock`.
  - W3: sesję zapisz przez `repos.sessions.save` przed renderem (`startedAt: clock − 65_000`); wariant pauzy z `pausedAt`.
  - W6/W7: sesja startuje, potem `clock += 13 * HOUR`, „Stop” → panel potwierdzenia. Pole „Koniec sesji” zmieniaj `fireEvent.change(el, { target: { value } })`; oczekiwany `endedAt` licz w teście przez `new Date(value).getTime()` (wynik niezależny od strefy maszyny).
  - W8: renderuj całe `App`; dodaj przedmiot formularzem „Dodaj”, potem `findByRole('option', { name })` w liście „Przedmiot”.
  - W9: `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })` przed renderem; po starcie `clock += 3000` i `act(() => { vi.advanceTimersByTime(3000); })`.
  - W10: test `W10: shows save error in timer panel` — `vi.spyOn(repos.sessions, 'save').mockRejectedValueOnce(new Error('db'))` przed „Start” → komunikat błędu, stan `idle`, „Start” dostępny.
- [ ] `npx vitest run src/ui/timer` → FAIL.
- [ ] `TimerPanel.tsx`: stan `session` (z `timer.getActive()` przy montowaniu, z flagą anulowania), `busy` (blokuje przyciski w trakcie operacji), `confirming` (panel > 12 h), `saveError`. Przedmioty z `useSubjectList()`. Każda operacja: `ok: true` → `session = result.session` (po `stop` → `undefined`); `longSessionNeedsConfirm` → `confirming = true`; odrzucony `Promise` → `saveError`. Etykieta listy: „Przedmiot”; nazwa przedmiotu sesji szukana także wśród zarchiwizowanych.
- [ ] Zegar: osobny `useEffect` zależny od stanu timera; `setInterval(…, 1000)` tylko w `running`, wymusza render; wyświetlana wartość zawsze `formatClock(effectiveMs(session, now()))`.
- [ ] `LongSessionConfirm.tsx`: props `session`, `now`, `onConfirm(endedAt: number) => Promise<TimerError | undefined>`, `onCancel`; pole „Koniec sesji” z wartością domyślną `toDateTimeLocalValue(now)`; błąd `endInvalid` lub nieczytelna wartość → komunikat ze specyfikacji.
- [ ] `App.tsx`: nagłówek, `<TimerPanel />`, `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (F1, U1–U7, W1–W10).
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add session timer panel`

## Krok 5: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Style panelu: zegar dużą cyfrą o stałej szerokości (`font-variant-numeric: tabular-nums`), przyciski ≥ 44 px, panel potwierdzenia wyróżniony kolorem ostrzeżenia z istniejących zmiennych motywu, komunikat błędu jak w T04.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts src/main.tsx src/domain/session.ts` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): start, pauza, wznowienie, stop; przeładowanie strony w biegu i w pauzie (czas zgodny); nowy przedmiot od razu w liście „Przedmiot”. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style timer panel`
- [ ] Push gałęzi `t05-timer`, PR do `main` z raportem w formacie `AGENTS.md`; w „Kryteria akceptacji” lista D1–D5, V7, A7, B1–B7, F1, W1–W10 z nazwami testów.
