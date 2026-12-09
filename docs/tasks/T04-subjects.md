# T04 — Przedmioty: walidacja, use-case'y i widok CRUD

**Status:** done (gałąź `t04-subjects`, review Architekta 2026-12-09)

## Cel

Użytkownik w przeglądarce dodaje, edytuje, archiwizuje i przywraca przedmioty; dane trwają w IndexedDB po przeładowaniu strony. Reguły walidacji żyją w `src/domain/`, operacje w `src/app/`, widok w `src/ui/`.

## Kontekst

- Model `Subject` i reguła „unikalna nazwa wśród aktywnych”: `PLAN.md` → „Model danych”. Archiwizacja zamiast usuwania: `PLAN.md` → „Przypadki brzegowe”.
- Warstwy i kierunek zależności: `PLAN.md` → „Architektura”. Repozytoria: `src/storage/types.ts` (T03).
- Decyzje tego zadania (testy UI, wstrzykiwanie zależności, teksty po polsku): `PLAN.md` → „Decyzje”, wiersze z 2026-12-09 oznaczone T04.
- Skille: `tdd` (domena i `app/`: test czerwony → zielony), `vercel-react-best-practices` i `frontend-design` (widok; prosty, czytelny, responsywny).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T04-subjects.plan.md`](T04-subjects.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/subject.ts
export const SUBJECT_NAME_MAX = 50;
export const WEEKLY_GOAL_MAX_MINUTES = 7 * 24 * 60; // 10080
export type SubjectInput = { name: string; color: string; weeklyGoalMinutes?: number };
export type SubjectError = 'nameRequired' | 'nameTooLong' | 'nameTaken' | 'colorInvalid' | 'goalInvalid';
export type SubjectErrors = Partial<Record<'name' | 'color' | 'weeklyGoalMinutes', SubjectError>>;
export function normalizeSubjectInput(input: SubjectInput): SubjectInput;
export function validateSubjectInput(input: SubjectInput, existing: Subject[], selfId?: string): SubjectErrors; // {} = poprawne

// src/app/subjects.ts
import type { Repositories } from '../storage/index.ts';
export type AppDeps = { repos: Repositories; now: () => number; newId: () => string };
export type SubjectResult = { ok: true; subject: Subject } | { ok: false; errors: SubjectErrors };
export type SubjectService = {
  list(opts?: { includeArchived?: boolean }): Promise<Subject[]>;
  create(input: SubjectInput): Promise<SubjectResult>;
  update(id: string, input: SubjectInput): Promise<SubjectResult>;
  archive(id: string): Promise<void>;
  restore(id: string): Promise<SubjectResult>;
};
export function createSubjectService(deps: AppDeps): SubjectService;

// src/app/index.ts
export type AppServices = { subjects: SubjectService };
export function createAppServices(deps: AppDeps): AppServices;
// + reeksport typów i createSubjectService z subjects.ts

// src/ui/appServices.ts
export const AppServicesContext: React.Context<AppServices | null>;
export function useAppServices(): AppServices; // poza providerem → throw Error

// src/ui/App.tsx
export function App(props: { services: AppServices }): JSX.Element; // <AppServicesContext value={services}> + nagłówek + <SubjectsPage />
```

Reguły domeny:

- `normalizeSubjectInput`: `name` po `trim()`, `color` małymi literami, `weeklyGoalMinutes` bez zmian. Wynik nie zawiera klucza `weeklyGoalMinutes`, gdy wejście go nie ma lub ma `undefined`.
- `validateSubjectInput` sprawdza wejście po normalizacji (woła `normalizeSubjectInput` sam). Dla każdego pola najwyżej jeden błąd:
  - `name`: pusta → `nameRequired`; dłuższa niż `SUBJECT_NAME_MAX` → `nameTooLong`; równa (po `trim` + `toLowerCase`) nazwie innego **aktywnego** przedmiotu z `existing` (pomijając `selfId`) → `nameTaken`.
  - `color`: niezgodny z `/^#[0-9a-f]{6}$/` → `colorInvalid`.
  - `weeklyGoalMinutes`: obecny i nie jest liczbą całkowitą z zakresu `1..WEEKLY_GOAL_MAX_MINUTES` → `goalInvalid`.

Reguły `app/`:

- `create`: normalizuje, waliduje względem `repos.subjects.list({ includeArchived: true })`; poprawne → zapis `{ id: newId(), createdAt: now(), ...znormalizowane }` bez `archivedAt`.
- `update`: zachowuje `id`, `createdAt`, `archivedAt`; `name`, `color`, `weeklyGoalMinutes` z wejścia (brak celu w wejściu usuwa go z rekordu). Walidacja z `selfId = id`.
- `archive`: ustawia `archivedAt = now()`; przedmiot już zarchiwizowany → bez zmian. Sesje przedmiotu pozostają nietknięte.
- `restore`: usuwa klucz `archivedAt`; gdy aktywny przedmiot ma tę samą nazwę → `{ ok: false, errors: { name: 'nameTaken' } }` i rekord bez zmian.
- `update` / `archive` / `restore` z nieistniejącym `id` → odrzucony `Promise` z `Error`.
- `list` deleguje do `repos.subjects.list`.

Reguły UI (widok `SubjectsPage`):

- Teksty po polsku. Pola formularza z etykietami: „Nazwa”, „Kolor” (`<input type="color">`, domyślnie `#3b82f6`), „Cel tygodniowy (min)” (`type="number"`, puste = brak celu).
- Przyciski (dostępna nazwa dokładnie tak): „Dodaj”, „Zapisz”, „Anuluj”, `Edytuj: <nazwa>`, `Archiwizuj: <nazwa>`, `Przywróć: <nazwa>`, „Pokaż archiwum (<liczba>)” / „Ukryj archiwum”.
- Komunikaty błędów pod polem, powiązane przez `aria-describedby`:
  - `nameRequired` → „Podaj nazwę.”
  - `nameTooLong` → „Nazwa może mieć najwyżej 50 znaków.”
  - `nameTaken` → „Masz już aktywny przedmiot o tej nazwie.”
  - `colorInvalid` → „Wybierz poprawny kolor.”
  - `goalInvalid` → „Cel: liczba całkowita od 1 do 10080 minut.”
- Lista aktywnych: kolorowa kropka, nazwa, cel („cel: 300 min/tydz.” albo nic). Pusty stan: „Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.”
- Edycja: `Edytuj: <nazwa>` zamienia pozycję listy na formularz wypełniony danymi przedmiotu; „Zapisz” / „Anuluj” wracają do listy.
- Archiwum: domyślnie zwinięte; przycisk pokazuje liczbę zarchiwizowanych i jest ukryty, gdy jest ich 0. Błąd `restore` → komunikat `nameTaken` przy pozycji archiwum.
- Archiwizacja bez okna potwierdzenia (operacja odwracalna).
- Układ: jedna kolumna, czytelny od 360 px szerokości; style w `src/ui/styles.css` (zmienne CSS dla kolorów motywu).

`src/main.tsx` (composition root): otwiera `openIndexedDbRepositories()`, tworzy `createAppServices({ repos, now: () => Date.now(), newId: () => crypto.randomUUID() })`, renderuje `<App services={...} />`. Błąd otwarcia bazy → render tekstu „Nie udało się otworzyć lokalnej bazy danych.” (element z `role="alert"`).

## Pliki

Utwórz:

- `src/domain/subject.ts`, `src/domain/subject.test.ts`
- `src/app/subjects.ts`, `src/app/subjects.test.ts`
- `src/ui/appServices.ts`
- `src/ui/subjects/SubjectsPage.tsx`, `src/ui/subjects/SubjectForm.tsx`, `src/ui/subjects/SubjectsPage.test.tsx`
- `src/ui/styles.css`

Zmień:

- `src/domain/index.ts` — reeksport `subject.ts`
- `src/app/index.ts` — `AppServices`, `createAppServices`, reeksport `subjects.ts`
- `src/ui/App.tsx`, `src/main.tsx` — wg „Kontrakty”
- `package.json`, `package-lock.json` — devDependencies: `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`

## Ograniczenia

- Nowe zależności: tylko cztery devDependencies z listy „Pliki”. Zależności runtime bez zmian.
- `vite.config.ts` bez zmian. Plik testu UI zaczyna się od komentarza `// @vitest-environment jsdom` i rejestruje `afterEach(cleanup)` z `@testing-library/react`.
- Kierunek importów: `ui → app → (domain, storage)`. `src/ui/` importuje z `src/app/` i typy z `src/domain/`; `src/storage/` importuje tylko `src/main.tsx`. `src/storage/` bez zmian.
- `src/domain/subject.ts` — czyste funkcje, bez `Date.now()` i bez importów spoza `src/domain/`.
- Testy `app/` i UI używają `createMemoryRepositories()` oraz stałych `now`/`newId`.
- Pliki `.tsx` eksportują wyłącznie komponenty (reguła `react-refresh/only-export-components`); kontekst i hook leżą w `appServices.ts`.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/subjects/*.ts* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts` — brak zmian.
- [ ] Ręcznie (`npm run dev`, szerokość 360 px i desktop): dodanie, edycja, archiwizacja i przywrócenie działają; po przeładowaniu strony dane zostają. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| V1 | domain | nazwa `'   '` | `{ name: 'nameRequired' }` |
| V2 | domain | nazwa 50 / 51 znaków (po `trim`) | brak błędu / `nameTooLong` |
| V3 | domain | `' matematyka '` przy aktywnym `'Matematyka'`; ta sama nazwa przy zarchiwizowanym; ta sama nazwa z `selfId` tego przedmiotu | `nameTaken` / brak błędu / brak błędu |
| V4 | domain | kolor `'red'`, `'#fff'`, `'#12345g'`; `'#3B82F6'` | `colorInvalid` ×3; brak błędu |
| V5 | domain | cel `0`, `-1`, `1.5`, `10081`, `NaN`; `undefined`, `1`, `10080` | `goalInvalid` ×5; brak błędu ×3 |
| V6 | domain | `normalizeSubjectInput({ name: ' A ', color: '#ABCDEF' })` | `{ name: 'A', color: '#abcdef' }`, bez klucza `weeklyGoalMinutes` |
| A1 | app | `create` poprawnego wejścia | `ok: true`; rekord w repo z `id = newId()`, `createdAt = now()`, znormalizowany, bez `archivedAt` |
| A2 | app | `create` niepoprawnego wejścia | `ok: false` z błędami; repo bez zmian |
| A3 | app | `update` zmienia nazwę i usuwa cel | `id`, `createdAt`, `archivedAt` zachowane; brak klucza `weeklyGoalMinutes`; własna nazwa nie daje `nameTaken` |
| A4 | app | `archive` dwa razy | `archivedAt` = `now()` z pierwszego wywołania; `list()` go pomija; sesje przedmiotu bez zmian |
| A5 | app | `restore`; `restore` przy aktywnym przedmiocie o tej samej nazwie | brak klucza `archivedAt`; `{ ok: false, errors: { name: 'nameTaken' } }` i rekord nadal zarchiwizowany |
| A6 | app | `update` / `archive` / `restore` z nieznanym `id` | odrzucony `Promise` z `Error` |
| U1 | ui | brak przedmiotów | tekst pustego stanu i formularz „Dodaj” |
| U2 | ui | wpisanie nazwy i celu, „Dodaj” | przedmiot na liście z celem; formularz wyczyszczony; rekord w repo |
| U3 | ui | „Dodaj” z pustą nazwą; z nazwą istniejącego aktywnego | komunikat „Podaj nazwę.” / „Masz już aktywny przedmiot o tej nazwie.”; liczba rekordów bez zmian |
| U4 | ui | `Edytuj: <nazwa>`, zmiana nazwy, „Zapisz”; drugi raz z „Anuluj” | lista pokazuje nową nazwę; po „Anuluj” nazwa bez zmian |
| U5 | ui | `Archiwizuj: <nazwa>`, potem „Pokaż archiwum (1)” | przedmiot znika z aktywnych, widoczny w archiwum |
| U6 | ui | `Przywróć: <nazwa>`; wariant z konfliktem nazwy | przedmiot wraca do aktywnych; przy konflikcie komunikat `nameTaken` i przedmiot zostaje w archiwum |
| U7 | ui | `useAppServices()` poza `AppServicesContext` | rzuca `Error` |

## Review Focus

- Stan listy po mutacji: odświeżenie z serwisu po każdej operacji (jedno źródło prawdy), bez równoległej kopii stanu rozjeżdżającej się z repo.
- `useEffect` ładujący listę: obsługa odmontowania (StrictMode montuje dwa razy) i brak wyścigu przy szybkich operacjach.
- Brak klucza vs `undefined` w `weeklyGoalMinutes`/`archivedAt` (`'archivedAt' in subject` po `restore`).
- Dostępność: etykiety pól, `aria-describedby` błędów, nazwy przycisków z nazwą przedmiotu, fokus po „Anuluj”/„Zapisz” w rozsądnym miejscu.
- Testy UI przez role i etykiety (`getByRole`, `getByLabelText`), nie przez klasy CSS.
