# T04 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki V/A/U, ograniczenia, kryteria): [`T04-subjects.md`](T04-subjects.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–4 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** przedmioty od walidacji w `src/domain/` przez serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('V3: rejects a name taken by an active subject', ...)`.
- Stałe testowe: `now = () => 1_000_000`, `newId` zwraca kolejno `'id-1'`, `'id-2'`, … (licznik w fabryce testu).

## Krok 0: gałąź i zależności

- [ ] `git switch main` ; `git pull` ; `git switch -c t04-subjects`
- [ ] `npm install -D jsdom @testing-library/react @testing-library/dom @testing-library/user-event`
- [ ] `npm test` → 53 testy zielone (T02 + T03).
- [ ] Commit: `chore: add React Testing Library and jsdom`

## Krok 1: walidacja przedmiotu (domena)

**Pliki:** utwórz `src/domain/subject.ts`, `src/domain/subject.test.ts`; zmień `src/domain/index.ts`.
**Produkuje:** `SUBJECT_NAME_MAX`, `WEEKLY_GOAL_MAX_MINUTES`, `SubjectInput`, `SubjectError`, `SubjectErrors`, `normalizeSubjectInput`, `validateSubjectInput`.

- [ ] Testy V1–V6 w `subject.test.ts` (wartości z tabeli specyfikacji). Fabryka `subject(p: Partial<Subject>)` lokalnie w pliku testu.
- [ ] `npx vitest run src/domain/subject.test.ts` → FAIL (brak `subject.ts`).
- [ ] `subject.ts` wg „Reguły domeny”. Kolejność sprawdzeń nazwy: `nameRequired` → `nameTooLong` → `nameTaken`.
- [ ] `npx vitest run src/domain/subject.test.ts` → PASS (6 testów).
- [ ] `index.ts`: dopisz `export * from './subject.ts';`
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add subject validation`

## Krok 2: serwis przedmiotów (app)

**Pliki:** utwórz `src/app/subjects.ts`, `src/app/subjects.test.ts`; zmień `src/app/index.ts`.
**Konsumuje:** krok 1, `createMemoryRepositories` z `src/storage/index.ts`.
**Produkuje:** `AppDeps`, `SubjectResult`, `SubjectService`, `createSubjectService`, `AppServices`, `createAppServices`.

- [ ] Testy A1–A6 w `subjects.test.ts`. Fabryka testu: `repos = createMemoryRepositories()`, `service = createSubjectService({ repos, now, newId })`; stan sprawdzaj przez `repos.subjects` i `repos.sessions`.
  - A3: brak klucza sprawdzaj przez `expect('weeklyGoalMinutes' in saved).toBe(false)`.
  - A4: zapisz wcześniej sesję z `subjectId` przedmiotu; po `archive` `repos.sessions.listAll()` zwraca ją bez zmian (`toEqual`).
  - A6: `await expect(service.archive('missing')).rejects.toThrow()` (tak samo `update`, `restore`).
- [ ] `npx vitest run src/app/subjects.test.ts` → FAIL.
- [ ] `subjects.ts` wg „Reguły `app/`”. Rekord budowany od zera z pól kontraktu (bez rozpakowania starego rekordu z `undefined`), żeby nieobecny cel/archiwum = brak klucza.
- [ ] `npx vitest run src/app/subjects.test.ts` → PASS (6 testów).
- [ ] `src/app/index.ts`: `export * from './subjects.ts';`, typ `AppServices` i `createAppServices(deps)` → `{ subjects: createSubjectService(deps) }`.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add subject service`

## Krok 3: widok przedmiotów (UI)

**Pliki:** utwórz `src/ui/appServices.ts`, `src/ui/subjects/SubjectForm.tsx`, `src/ui/subjects/SubjectsPage.tsx`, `src/ui/subjects/SubjectsPage.test.tsx`; zmień `src/ui/App.tsx`.
**Konsumuje:** krok 2.

- [ ] `SubjectsPage.test.tsx`:
  - linia 1: `// @vitest-environment jsdom`; `afterEach(cleanup)` z `@testing-library/react`;
  - helper `renderApp()`: tworzy `repos` (memory) i `services = createAppServices({ repos, now, newId })`, renderuje `<App services={services} />`, zwraca `{ repos, user: userEvent.setup() }`;
  - stan początkowy U3/U5/U6 zakładaj przez `services.subjects.create(...)` przed renderem;
  - zapytania przez `screen.findByRole` / `getByRole('button', { name: 'Edytuj: Matematyka' })` / `getByLabelText('Nazwa')`; pole koloru zmieniaj `fireEvent.input(el, { target: { value: '#ff0000' } })` (`user-event` nie obsługuje `type="color"`);
  - testy U1–U7; U7 renderuje komponent testowy wołający `useAppServices()` bez kontekstu i sprawdza `toThrow`.
- [ ] `npx vitest run src/ui` → FAIL.
- [ ] `appServices.ts`: `createContext<AppServices | null>(null)`; `useAppServices()` czyta przez `use(AppServicesContext)` i rzuca `Error`, gdy `null`.
- [ ] `SubjectForm.tsx`: kontrolowany formularz (`Nazwa`, `Kolor`, `Cel tygodniowy (min)`); props: wartości początkowe, etykieta przycisku zatwierdzenia („Dodaj” / „Zapisz”), `onSubmit(input) => Promise<SubjectErrors>` (`{}` = sukces), opcjonalne `onCancel`. Puste pole celu → `weeklyGoalMinutes` pominięte; wpisana wartość → `Number(...)`. Mapa `SubjectError` → komunikat z specyfikacji.
- [ ] `SubjectsPage.tsx`: lista aktywnych i archiwum z `services.subjects.list({ includeArchived: true })`, ładowana w `useEffect` (flaga anulowania przy odmontowaniu) i odświeżana po każdej udanej operacji; `editingId` w stanie; pusty stan, przyciski i komunikaty wg „Reguły UI”.
- [ ] `App.tsx`: `<AppServicesContext value={services}>`, nagłówek `<h1>Study Tracker</h1>`, `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (7 testów).
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów (`.tsx` eksportują tylko komponenty).
- [ ] Commit: `feat(ui): add subjects page`

## Krok 4: composition root, style, sprawdzenie ręczne

**Pliki:** utwórz `src/ui/styles.css`; zmień `src/main.tsx`.

- [ ] `styles.css`: zmienne CSS motywu (tło, tekst, akcent, błąd), `box-sizing`, jedna kolumna `max-width` ~40rem wyśrodkowana, pola i przyciski min. 44 px wysokości, komunikaty błędów w kolorze błędu. Klasy w komponentach z kroku 3 dopisz w tym kroku.
- [ ] `main.tsx`: `import './ui/styles.css';`; asynchronicznie `openIndexedDbRepositories()` → `createAppServices({ repos, now: () => Date.now(), newId: () => crypto.randomUUID() })` → `render(<StrictMode><App services={services} /></StrictMode>)`; w `catch` render `<p role="alert">Nie udało się otworzyć lokalnej bazy danych.</p>`.
- [ ] `npm test` → 72 testy zielone (53 + 6 + 6 + 7).
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/subjects/*.ts* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev`, w przeglądarce (DevTools: 360 px i pełna szerokość): dodaj 2 przedmioty, edytuj jeden, zarchiwizuj, przywróć, przeładuj stronę → dane zostają. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): wire IndexedDB and add base styles`
- [ ] Push gałęzi `t04-subjects`, PR do `main` z raportem w formacie `AGENTS.md`; w „Kryteria akceptacji” lista V1–V6, A1–A6, U1–U7 z nazwami testów.
