# T05b — Historia sesji: ręczne dodanie, korekta, usunięcie

**Status:** done (PR #18, review Architekta 2026-12-09; poprawka błędu edycji czasu: T05c)

## Cel

Użytkownik widzi listę ostatnich zakończonych sesji, dodaje sesję ręcznie, poprawia początek, koniec, przedmiot i notatkę dowolnej zakończonej sesji oraz usuwa sesję po potwierdzeniu. Reguły poprawności sesji (zakres, przyszłość, nakładanie, > 12 h) żyją w domenie.

## Kontekst

- Reguła „ręczna sesja: `endedAt > startedAt`, bez nakładania z sesjami tego samego przedmiotu” i „> 12 h wymaga potwierdzenia”: `PLAN.md` → „Przypadki brzegowe”.
- Wzorce z T04/T05 (serwis w `app/`, `subscribe`, `useSubjectList`, `datetime-local` przez `ui/format.ts`, komunikat błędu zapisu): `docs/tasks/T05-timer.md`.
- Uwagi z review T05 realizowane tutaj: odświeżenie stanu timera po błędzie stanu, komunikat przy nieudanym pierwszym wczytaniu.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze oznaczone T05b.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T05b-manual-sessions.plan.md`](T05b-manual-sessions.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/sessionInput.ts
export const SESSION_NOTE_MAX = 200;
export type SessionInput = { subjectId: string; startedAt: number; endedAt: number; note?: string };
export type SessionError = 'subjectUnavailable' | 'rangeInvalid' | 'inFuture' | 'overlap' | 'longSessionNeedsConfirm' | 'noteTooLong';
export type SessionErrors = Partial<Record<'subjectId' | 'range' | 'note', SessionError>>;
export type SessionValidationContext = {
  subjects: Subject[];          // wszystkie, także zarchiwizowane
  sessions: StudySession[];     // wszystkie, także aktywna
  now: number;
  self?: StudySession;          // edytowana sesja; brak = nowa
  confirmLong?: boolean;
};
export function normalizeSessionInput(input: SessionInput): SessionInput;
export function validateSessionInput(input: SessionInput, ctx: SessionValidationContext): SessionErrors; // {} = poprawne

// src/app/events.ts
export type ChangeEmitter = { subscribe(listener: () => void): () => void; emit(): void };
export function createChangeEmitter(): ChangeEmitter;

// src/app/sessions.ts
export type SessionResult = { ok: true; session: StudySession } | { ok: false; errors: SessionErrors };
export type SessionService = {
  listRecent(limit: number): Promise<StudySession[]>;
  add(input: SessionInput, opts?: { confirmLong?: boolean }): Promise<SessionResult>;
  update(id: string, input: SessionInput, opts?: { confirmLong?: boolean }): Promise<SessionResult>;
  remove(id: string): Promise<void>;
  subscribe(listener: () => void): () => void;
};
export function createSessionService(deps: AppDeps, events: ChangeEmitter): SessionService;

// src/app/timer.ts — zmiana sygnatury
export function createTimerService(deps: AppDeps, events?: ChangeEmitter): TimerService; // emit() po każdym udanym zapisie

// src/app/index.ts
export type AppServices = { subjects: SubjectService; timer: TimerService; sessions: SessionService; now: () => number };
// createAppServices tworzy jeden ChangeEmitter sesji i przekazuje go do timera i serwisu sesji

// src/ui/format.ts — dodatkowo
export function formatDateTime(ms: number): string; // 'DD.MM.YYYY HH:mm', czas lokalny przeglądarki

// src/ui/subjects/useSubjectList.ts — zmiana zwracanego typu
export function useSubjectList(): { subjects: Subject[]; loaded: boolean; error: boolean };
```

Reguły domeny:

- `normalizeSessionInput`: `note` po `trim()`; pusta notatka → brak klucza `note`.
- `validateSessionInput` normalizuje sam. Dla każdego pola najwyżej jeden błąd, w kolejności z listy:
  - `subjectId`: przedmiot nie istnieje albo jest zarchiwizowany → `subjectUnavailable`. Wyjątek: edycja (`self`) z `subjectId === self.subjectId` przyjmuje przedmiot zarchiwizowany.
  - `range`: `endedAt ≤ startedAt` lub `endedAt − startedAt ≤ (self?.pausedMs ?? 0)` → `rangeInvalid`; `endedAt > now` → `inFuture`; przecięcie `[startedAt, endedAt)` z `[s.startedAt, s.endedAt ?? now)` innej sesji tego samego przedmiotu (z pominięciem `self.id`) → `overlap`; czas efektywny > `LONG_SESSION_MS` bez `confirmLong` → `longSessionNeedsConfirm`.
  - `note`: dłuższa niż `SESSION_NOTE_MAX` → `noteTooLong`.

Reguły `app/`:

- `listRecent(limit)`: sesje z `endedAt`, sort `startedAt` malejąco, najwyżej `limit`.
- `add`: kontekst z `repos.subjects.list({ includeArchived: true })`, `repos.sessions.listAll()`, `now()`; poprawne → zapis `{ id: newId(), subjectId, startedAt, endedAt, pausedMs: 0, source: 'manual', note? }`, `emit()`.
- `update`: sesja nie istnieje lub nie ma `endedAt` → odrzucony `Promise` z `Error`. Zachowuje `id`, `source`, `pausedMs`; reszta z wejścia; walidacja z `self`. Poprawne → zapis, `emit()`.
- `remove`: sesja nie istnieje lub nie ma `endedAt` → odrzucony `Promise` z `Error`; inaczej `repos.sessions.delete`, `emit()`.
- `subscribe` = `events.subscribe`.

Reguły UI:

- `App` renderuje kolejno: nagłówek, `<TimerPanel />`, `<SessionsPage />` (sekcja „Historia sesji”), `<SubjectsPage />`.
- Lista: 20 ostatnich sesji (`listRecent(20)`), odświeżana po powiadomieniu z `sessions.subscribe`. Pozycja: kropka koloru i nazwa przedmiotu (także zarchiwizowanego), `formatDateTime(startedAt)`–`HH:mm` końca, czas `formatClock(effectiveMs)`, notatka, etykieta „ręczna” dla `source: 'manual'`. Pusty stan: „Brak zakończonych sesji.”
- Przycisk „Dodaj sesję ręcznie” otwiera formularz nad listą. Pola: „Przedmiot” (aktywne przedmioty; przy edycji także bieżący zarchiwizowany), „Początek”, „Koniec” (`datetime-local`), „Notatka” (`textarea`). Przyciski „Zapisz”, „Anuluj”. Domyślnie przy dodawaniu: koniec = teraz, początek = teraz − 1 h.
- Przyciski pozycji (dostępna nazwa): `Edytuj sesję z <formatDateTime(startedAt)>`, `Usuń sesję z <formatDateTime(startedAt)>`. Edycja zamienia pozycję na formularz wypełniony danymi.
- Usunięcie: pierwsze kliknięcie pokazuje przy pozycji „Usunąć tę sesję?” z przyciskami „Usuń” i „Anuluj”; dopiero „Usuń” wywołuje `remove`.
- `longSessionNeedsConfirm` → pod polami czasu checkbox „Potwierdzam sesję dłuższą niż 12 h”; ponowne „Zapisz” z zaznaczonym checkboxem wysyła `confirmLong: true`.
- Komunikaty błędów pod polem (`aria-describedby`):
  - `subjectUnavailable` → „Wybierz aktywny przedmiot.”
  - `rangeInvalid` → „Koniec musi być później niż początek.”
  - `inFuture` → „Sesja nie może kończyć się w przyszłości.”
  - `overlap` → „Ta sesja nakłada się na inną sesję tego przedmiotu.”
  - `longSessionNeedsConfirm` → „Sesja trwa ponad 12 h. Potwierdź, aby zapisać.”
  - `noteTooLong` → „Notatka może mieć najwyżej 200 znaków.”
  - nieczytelna data w polu → `rangeInvalid`.
- Odrzucony `Promise` przy zapisie lub usunięciu → „Nie udało się zapisać zmian. Spróbuj ponownie.” (`role="alert"`).
- Nieudane pierwsze wczytanie w `SessionsPage`, `TimerPanel`, `useSubjectList` → „Nie udało się wczytać danych. Odśwież stronę.” (`role="alert"`).
- `TimerPanel`: wynik `noActive`, `activeExists` lub `invalidState` → ponowne `timer.getActive()` i pokazanie aktualnego stanu.

## Pliki

Utwórz:

- `src/domain/sessionInput.ts`, `src/domain/sessionInput.test.ts`
- `src/app/events.ts`, `src/app/sessions.ts`, `src/app/sessions.test.ts`
- `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionForm.tsx`, `src/ui/sessions/SessionsPage.test.tsx`

Zmień:

- `src/domain/index.ts`
- `src/app/timer.ts`, `src/app/timer.test.ts`, `src/app/index.ts`
- `src/ui/format.ts`, `src/ui/format.test.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`
- `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`
- `src/ui/subjects/useSubjectList.ts`, `src/ui/subjects/SubjectsPage.test.tsx`

## Ograniczenia

- Bez nowych zależności.
- `src/storage/`, `vite.config.ts`, `src/main.tsx`, `src/domain/session.ts`, `src/domain/timer.ts` bez zmian.
- `src/domain/sessionInput.ts` — czyste funkcje, `now` w kontekście.
- Testy `app/` i UI: `createMemoryRepositories()`, zegar przez zmienną, `newId` z licznika; daty w polach `datetime-local` przez `toDateTimeLocalValue`, oczekiwane ms przez `fromDateTimeLocalValue` (wynik niezależny od strefy maszyny).
- Istniejące testy zielone bez zmian oczekiwań; zawężenie zapytań przez `within(region)` dozwolone.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts src/main.tsx src/domain/session.ts src/domain/timer.ts` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): dodanie sesji ręcznej, edycja sesji z timera, usunięcie z potwierdzeniem; sesja zatrzymana timerem pojawia się w historii od razu; dane zostają po przeładowaniu. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` **w opisie PR**.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| M1 | domain | `endedAt = startedAt`; `endedAt < startedAt`; edycja z `pausedMs` ≥ czas trwania | `rangeInvalid` ×3 |
| M2 | domain | `endedAt = now`; `endedAt = now + 1` | brak błędu; `inFuture` |
| M3 | domain | ten sam przedmiot: istniejąca 10:00–12:00, nowa 11:00–13:00; nowa 12:00–13:00; inny przedmiot 11:00–13:00; aktywna sesja od 11:00 (`now` 14:00) i nowa 13:00–13:30; edycja tej samej sesji (`self`) | `overlap`; brak; brak; `overlap`; brak |
| M4 | domain | przedmiot nieistniejący; zarchiwizowany (nowa sesja); zarchiwizowany = `self.subjectId` | `subjectUnavailable` ×2; brak błędu |
| M5 | domain | czas 12 h; 12 h 01 min bez `confirmLong`; 12 h 01 min z `confirmLong` | brak; `longSessionNeedsConfirm`; brak |
| M6 | domain | notatka `'  abc  '`; `'   '`; 201 znaków | `note: 'abc'`; brak klucza `note`; `noteTooLong` |
| H1 | app | `add` poprawnej sesji | rekord wg reguły `add` (`source: 'manual'`, `pausedMs: 0`); listener `subscribe` wywołany |
| H2 | app | `add` niepoprawnej sesji | `ok: false` z błędami; repo bez zmian; listener bez wywołania |
| H3 | app | `update` sesji z timera (`pausedMs` 5 min): nowe godziny, pusta notatka | `id`, `source: 'timer'`, `pausedMs` zachowane; brak klucza `note` |
| H4 | app | `update` / `remove` aktywnej sesji i nieistniejącego `id` | odrzucony `Promise` z `Error` ×4 |
| H5 | app | `remove` zakończonej sesji | rekord usunięty; listener wywołany |
| H6 | app | 3 zakończone + 1 aktywna, `listRecent(2)` | 2 najnowsze zakończone, `startedAt` malejąco |
| H7 | app | `timer.start` → `timer.stop` przez `createAppServices` | listener `sessions.subscribe` wywołany po każdym zapisie timera |
| F2 | ui | `formatDateTime(new Date(2026, 5, 14, 9, 5).getTime())` | `'14.06.2026 09:05'` |
| R1 | ui | brak zakończonych sesji | „Brak zakończonych sesji.” |
| R2 | ui | „Dodaj sesję ręcznie”, przedmiot, 10:00–11:30, „Zapisz” | pozycja z czasem `1:30:00` i etykietą „ręczna”; rekord w repo; formularz zamknięty |
| R3 | ui | koniec przed początkiem; sesja nakładająca się | komunikaty `rangeInvalid` / `overlap`; repo bez zmian |
| R4 | ui | sesja 13 h: „Zapisz”, zaznaczenie checkboxa, „Zapisz” | najpierw komunikat i checkbox; potem rekord w repo |
| R5 | ui | `Edytuj sesję z …`, zmiana końca, „Zapisz” | pozycja z nowym czasem; rekord zaktualizowany |
| R6 | ui | `Usuń sesję z …` → „Anuluj”; `Usuń sesję z …` → „Usuń” | sesja zostaje; sesja znika z listy i repo |
| R7 | ui | start i stop w `TimerPanel` (całe `App`) | sesja w „Historia sesji” bez przeładowania |
| R8 | ui | `repos.sessions.save` rzuca przy „Zapisz” formularza; `repos.sessions.listAll` rzuca przy pierwszym wczytaniu | „Nie udało się zapisać zmian. Spróbuj ponownie.”; „Nie udało się wczytać danych. Odśwież stronę.” |
| W11 | ui | sesja zakończona poza panelem (`repos.sessions.save` z `endedAt`) przy widocznym stanie `running`, potem „Pauza” | panel przechodzi do stanu `idle` |

## Review Focus

- Przecięcie przedziałów półotwartych `[start, end)`; aktywna sesja liczona do `now`.
- Zarchiwizowany przedmiot w edycji: widoczny w liście wyboru tylko dla tej sesji.
- `emit()` tylko po udanym zapisie; listener wypisywany w cleanup efektu.
- Potwierdzenie usunięcia: jedno kliknięcie nigdy nie usuwa.
- Strefa czasowa: wszystkie konwersje pól przez `toDateTimeLocalValue` / `fromDateTimeLocalValue`.
