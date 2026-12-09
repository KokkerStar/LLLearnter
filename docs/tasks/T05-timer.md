# T05 — Timer sesji: start, pauza, wznowienie, stop

**Status:** done (PR #15, review Architekta 2026-12-09)

## Cel

Użytkownik wybiera aktywny przedmiot i mierzy czas nauki timerem: start, pauza, wznowienie, stop. Stan timera wraca po przeładowaniu strony, a stop sesji dłuższej niż 12 h wymaga potwierdzenia albo korekty końca. Ręczne dodawanie i korekta sesji: T05b.

## Kontekst

- Model `StudySession`, wzór czasu efektywnego, reguły „jedna aktywna sesja” i „> 12 h”: `PLAN.md` → „Model danych”, „Przypadki brzegowe”. Funkcje `effectiveMs`, `isLongSession`: `src/domain/session.ts`.
- Wzorce z T04 (serwis w `app/`, kontekst `AppServicesContext`, testy UI z `jsdom`): `docs/tasks/T04-subjects.md`, `docs/tasks/T04-subjects.plan.md`.
- Uwagi z review T04 realizowane tutaj: wspólna reguła nazwy (`isNameTaken`), komunikat przy błędzie zapisu w UI.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze oznaczone T05.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T05-timer.plan.md`](T05-timer.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/timer.ts — czyste funkcje; zwracają nowy obiekt, wejście bez zmian
export type TimerState = 'idle' | 'running' | 'paused';
export function timerState(session: StudySession | undefined): TimerState;
export function pauseSession(session: StudySession, now: number): StudySession;   // tylko 'running', inaczej throw Error
export function resumeSession(session: StudySession, now: number): StudySession;  // tylko 'paused', inaczej throw Error
export function stopSession(session: StudySession, endedAt: number): StudySession; // 'running' | 'paused', inaczej throw Error

// src/domain/subject.ts — dodatkowo
export function isNameTaken(name: string, existing: Subject[], selfId?: string): boolean;

// src/app/timer.ts
export type TimerError = 'activeExists' | 'subjectUnavailable' | 'noActive' | 'invalidState' | 'longSessionNeedsConfirm' | 'endInvalid';
export type TimerResult = { ok: true; session: StudySession } | { ok: false; error: TimerError };
export type TimerService = {
  getActive(): Promise<StudySession | undefined>;
  start(subjectId: string): Promise<TimerResult>;
  pause(): Promise<TimerResult>;
  resume(): Promise<TimerResult>;
  stop(endedAt?: number): Promise<TimerResult>;
};
export function createTimerService(deps: AppDeps): TimerService;

// src/app/subjects.ts — SubjectService dodatkowo
subscribe(listener: () => void): () => void; // wywołuje listenery po każdej udanej mutacji; zwraca funkcję wypisania

// src/app/index.ts
export type AppServices = { subjects: SubjectService; timer: TimerService; now: () => number };

// src/ui/format.ts
export function formatClock(ms: number): string; // 'H:MM:SS', godziny bez górnej granicy, sekundy w dół
export function toDateTimeLocalValue(ms: number): string;                 // 'YYYY-MM-DDTHH:mm', czas lokalny przeglądarki
export function fromDateTimeLocalValue(value: string): number | undefined; // niepoprawna/pusta → undefined

// src/ui/subjects/useSubjectList.ts
export function useSubjectList(): { subjects: Subject[]; loaded: boolean }; // includeArchived: true; przeładowanie po powiadomieniu z subscribe
```

Reguły domeny:

- `timerState`: brak sesji lub `endedAt` obecne → `'idle'`; `pausedAt` obecne → `'paused'`; inaczej `'running'`.
- `pauseSession`: ustawia `pausedAt = now`.
- `resumeSession`: `pausedMs += max(0, now − pausedAt)`; wynik bez klucza `pausedAt`.
- `stopSession`: ustawia `endedAt`; wynik bez klucza `pausedAt`. Gdy sesja w pauzie: `endedAt ≥ pausedAt` → `pausedMs += endedAt − pausedAt`; `endedAt < pausedAt` → `pausedMs` bez zmian.
- `isNameTaken`: porównanie po `trim()` + `toLowerCase()` z aktywnymi przedmiotami (bez `archivedAt`), z pominięciem `selfId`. `validateSubjectInput` i `restore` korzystają z tej funkcji.

Reguły `app/` (`createTimerService`):

- `start`: aktywna sesja istnieje → `activeExists`; przedmiot nie istnieje lub jest zarchiwizowany → `subjectUnavailable`; inaczej zapis `{ id: newId(), subjectId, startedAt: now(), pausedMs: 0, source: 'timer' }`.
- `pause` / `resume` / `stop` bez aktywnej sesji → `noActive`; `pause` w pauzie albo `resume` w biegu → `invalidState`.
- `stop()` bez argumentu: `isLongSession(active, now())` → `longSessionNeedsConfirm` i sesja bez zmian; inaczej `stopSession(active, now())`.
- `stop(endedAt)`: jawny koniec = potwierdzenie; warunek `startedAt < endedAt ≤ now()`, inaczej `endInvalid`.
- Sesja zarchiwizowanego w trakcie przedmiotu biegnie dalej i daje się zatrzymać.

Reguły UI:

- `App` renderuje kolejno: nagłówek, `<TimerPanel />` (sekcja „Sesja”), `<SubjectsPage />`.
- `TimerPanel`, stan `idle`: lista wyboru „Przedmiot” (aktywne przedmioty, sort jak w repo) i przycisk „Start”. Brak aktywnych przedmiotów → tekst „Dodaj przedmiot, aby rozpocząć sesję.” bez przycisku „Start”.
- Stan `running`: nazwa przedmiotu, zegar `formatClock(effectiveMs(session, now()))` odświeżany co 1 s (`setInterval`, czyszczony przy odmontowaniu i zmianie stanu), przyciski „Pauza” i „Stop”.
- Stan `paused`: zegar zatrzymany, etykieta „Pauza”, przyciski „Wznów” i „Stop”.
- Po starcie strony panel czyta `timer.getActive()` i pokazuje odpowiedni stan.
- `longSessionNeedsConfirm` → panel potwierdzenia w miejscu przycisków: tekst „Sesja trwa ponad 12 h (<zegar>). Zapisz cały czas albo ustaw godzinę końca.”, przycisk „Zapisz całość” (`stop(now())`), pole „Koniec sesji” (`<input type="datetime-local">`, czas lokalny przeglądarki), przycisk „Zapisz z tym końcem”, przycisk „Anuluj” (powrót, sesja trwa). `endInvalid` → „Koniec musi być po starcie i nie później niż teraz.”
- Odrzucony `Promise` z serwisu w `TimerPanel` i `SubjectsPage` → komunikat `role="alert"` „Nie udało się zapisać zmian. Spróbuj ponownie.”; widok pozostaje używalny.
- `SubjectsPage` i `TimerPanel` czytają przedmioty przez `useSubjectList()`; zmiana w jednym widoku jest widoczna w drugim bez przeładowania.

## Pliki

Utwórz:

- `src/domain/timer.ts`, `src/domain/timer.test.ts`
- `src/app/timer.ts`, `src/app/timer.test.ts`
- `src/ui/format.ts`, `src/ui/format.test.ts`
- `src/ui/subjects/useSubjectList.ts`
- `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/LongSessionConfirm.tsx`, `src/ui/timer/TimerPanel.test.tsx`

Zmień:

- `src/domain/subject.ts`, `src/domain/subject.test.ts`, `src/domain/index.ts`
- `src/app/subjects.ts`, `src/app/subjects.test.ts`, `src/app/index.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`
- `src/ui/subjects/SubjectsPage.tsx`, `src/ui/subjects/SubjectsPage.test.tsx`

## Ograniczenia

- Bez nowych zależności.
- `src/storage/`, `vite.config.ts`, `src/main.tsx`, `src/domain/session.ts` bez zmian (`main.tsx` dostaje nowe serwisy przez `createAppServices`).
- `src/domain/timer.ts` — czyste funkcje, `now` w argumentach.
- Testy `app/` i UI: `createMemoryRepositories()`, zegar przez zmienną (`let clock = …; now: () => clock`), `newId` z licznika.
- Test odświeżania zegara: `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })`, przywracane w `afterEach`.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID; testy T01–T04 zielone bez zmian oczekiwań.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage vite.config.ts src/main.tsx src/domain/session.ts` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): start, pauza, wznowienie, stop; przeładowanie strony w trakcie sesji i w pauzie zachowuje stan i czas; nowy przedmiot pojawia się w liście wyboru od razu. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| D1 | domain | `timerState` dla: `undefined`, sesji z `endedAt`, z `pausedAt`, bez obu | `idle`, `idle`, `paused`, `running` |
| D2 | domain | `pauseSession` biegnącej; na sesji w pauzie / zakończonej | `pausedAt = now`; throw / throw |
| D3 | domain | `resumeSession` po 5 min pauzy; na biegnącej | `pausedMs` +5 min, brak klucza `pausedAt`; throw |
| D4 | domain | `stopSession` biegnącej; w pauzie z `endedAt ≥ pausedAt`; w pauzie z `endedAt < pausedAt`; zakończonej | `endedAt` ustawione; `pausedMs` + (`endedAt − pausedAt`) i brak `pausedAt`; `pausedMs` bez zmian i brak `pausedAt`; throw |
| D5 | domain | wejście `Object.freeze` dla D2–D4 | brak wyjątku z powodu mutacji; wejście bez zmian |
| V7 | domain | `isNameTaken` z nazwą różniącą się wielkością liter i spacjami; z archiwalnym; z `selfId` | `true` / `false` / `false` |
| A7 | app | `subjects.subscribe`: udany `create`, `update`, `archive`, `restore`; nieudany `create`; po wypisaniu | listener ×4; bez wywołania; bez wywołania |
| B1 | app | `start` dla aktywnego przedmiotu | rekord wg reguły `start`; `getActive()` go zwraca |
| B2 | app | `start` przy aktywnej sesji; dla zarchiwizowanego; dla nieistniejącego `id` | `activeExists`; `subjectUnavailable` ×2 |
| B3 | app | start → pauza 5 min → wznów → pauza 3 min → wznów → stop po 60 min od startu | `pausedMs` = 8 min; `effectiveMs` = 52 min |
| B4 | app | `pause`/`resume`/`stop` bez sesji; `pause` w pauzie; `resume` w biegu | `noActive` ×3; `invalidState` ×2 |
| B5 | app | `stop()` sesji 12 h 00 min; sesji 12 h 01 min | zapis z `endedAt = now()`; `longSessionNeedsConfirm`, rekord bez zmian |
| B6 | app | `stop(endedAt)` sesji 13 h: `endedAt = startedAt + 2 h`; `= startedAt`; `> now()` | zapis z tym `endedAt`; `endInvalid` ×2 |
| B7 | app | archiwizacja przedmiotu z biegnącą sesją, potem `stop()` | `ok: true`, sesja zakończona |
| F1 | ui | `formatClock(0)`, `(999)`, `(65_000)`, `(13 h)` | `0:00:00`, `0:00:00`, `0:01:05`, `13:00:00` |
| W1 | ui | brak aktywnych przedmiotów | tekst „Dodaj przedmiot, aby rozpocząć sesję.”, brak „Start” |
| W2 | ui | wybór przedmiotu, „Start” | nazwa przedmiotu, zegar `0:00:00`, „Pauza” i „Stop”; aktywna sesja w repo |
| W3 | ui | aktywna sesja w repo przed renderem (start 65 s temu); wariant w pauzie | zegar `0:01:05` i „Pauza”; wariant: „Wznów” |
| W4 | ui | „Pauza”, potem „Wznów” | „Wznów” i `pausedAt` w repo; potem „Pauza” i brak `pausedAt` |
| W5 | ui | „Stop” sesji krótkiej | stan `idle`; sesja w repo z `endedAt` |
| W6 | ui | „Stop” sesji 13 h: „Zapisz całość”; wariant „Anuluj” | `endedAt = now()`; wariant: sesja trwa, widoczne „Pauza” |
| W7 | ui | panel potwierdzenia: koniec = start + 2 h, „Zapisz z tym końcem”; koniec przed startem | zapis z tym końcem; komunikat `endInvalid`, sesja trwa |
| W8 | ui | dodanie przedmiotu w `SubjectsPage` | przedmiot w liście „Przedmiot” bez przeładowania |
| W9 | ui | biegnąca sesja; zegar +3 s i `vi.advanceTimersByTime(3000)` | zegar `0:00:03` |
| W10 | ui | `repos.sessions.save` rzuca (`vi.spyOn`) przy „Start”; `repos.subjects.save` rzuca przy „Archiwizuj” | komunikat „Nie udało się zapisać zmian. Spróbuj ponownie.” w obu widokach |

## Review Focus

- `setInterval` czyszczony przy odmontowaniu i zmianie stanu; zegar liczony z `effectiveMs`, nie z sumowania ticków (dryf, uśpiona karta).
- `useSubjectList`: wypisanie z `subscribe` w cleanup efektu, brak wyścigu przy szybkich powiadomieniach (StrictMode).
- Konwersja `datetime-local` ↔ epoch ms w strefie przeglądarki; wartość domyślna pola = teraz.
- Brak klucza vs `undefined` dla `pausedAt` po `resume` / `stop`.
- Podwójne kliknięcie „Start” / „Stop” (przycisk zablokowany w trakcie operacji).
