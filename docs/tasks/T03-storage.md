# T03 — Storage: repozytoria, in-memory i IndexedDB

**Status:** done (gałąź `t03-storage`, review Architekta 2026-12-09)

## Cel

`src/storage/` udostępnia interfejsy repozytoriów `Subject` i `StudySession` oraz dwie implementacje — in-memory (testy, prototypy) i IndexedDB (aplikacja) — przechodzące ten sam zestaw testów kontraktowych.

## Kontekst

- Model danych: `PLAN.md` → „Model danych”; typy z `src/domain/types.ts`.
- Zasada: `AGENTS.md` → „Zasady jakości” (storage za repozytorium).
- Przedmioty tylko archiwizujemy (`PLAN.md` → „Przypadki brzegowe”), więc repozytorium przedmiotów nie ma operacji usuwania.
- Reguła „jedna aktywna sesja naraz” należy do warstwy `app/` (T05); storage tylko udostępnia `getActive`.
- Pracuj skillem `tdd`. Testy kontraktowe piszesz raz i uruchamiasz dla obu implementacji.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T03-storage.plan.md`](T03-storage.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// types.ts
import type { StudySession, Subject } from '../domain/index.ts';

export interface SubjectRepository {
  list(opts?: { includeArchived?: boolean }): Promise<Subject[]>; // sort: createdAt rosnąco
  get(id: string): Promise<Subject | undefined>;
  save(subject: Subject): Promise<void>;                            // upsert po id
}

export interface SessionRepository {
  listAll(): Promise<StudySession[]>;                               // sort: startedAt rosnąco
  listOverlapping(from: number, to: number): Promise<StudySession[]>; // sesje z [startedAt, endedAt ?? +∞) ∩ [from, to) ≠ ∅; sort jw.
  get(id: string): Promise<StudySession | undefined>;
  getActive(): Promise<StudySession | undefined>;                   // sesja bez endedAt; brak → undefined
  save(session: StudySession): Promise<void>;                       // upsert po id
  delete(id: string): Promise<void>;                                // brak id → bez błędu
}

export type Repositories = {
  subjects: SubjectRepository;
  sessions: SessionRepository;
  close(): void;
};

// memory.ts
export function createMemoryRepositories(): Repositories;

// indexeddb.ts
export const DB_VERSION = 1;
export function openIndexedDbRepositories(dbName?: string): Promise<Repositories>; // domyślnie 'study-tracker'

// contract.ts (pomocnik testów, bez sufiksu .test)
export function runRepositoryContract(name: string, create: () => Promise<Repositories>): void;
```

Reguły:

- Zwracane obiekty to kopie: zmiana obiektu po `get`/`list` lub po `save` nie zmienia danych w repozytorium (in-memory: `structuredClone`).
- IndexedDB, wersja 1: magazyny `subjects` i `sessions` (`keyPath: 'id'`), indeks `startedAt` w `sessions`. Każda przyszła zmiana schematu → nowa wersja + migracja w `onupgradeneeded`.
- `listOverlapping`: zapytanie po indeksie `startedAt < to`, potem filtr `(endedAt ?? +∞) > from`.

## Pliki

Utwórz:

- `src/storage/types.ts`
- `src/storage/memory.ts`, `src/storage/memory.test.ts`
- `src/storage/indexeddb.ts`, `src/storage/indexeddb.test.ts`
- `src/storage/contract.ts`

Zmień:

- `src/storage/index.ts` — reeksport `types.ts`, `memory.ts`, `indexeddb.ts`
- `package.json`, `package-lock.json` — `idb` (dependencies), `fake-indexeddb` (devDependencies)

## Ograniczenia

- Nowe zależności: tylko `idb` i `fake-indexeddb`.
- `src/storage/` importuje z `src/domain/` tylko typy (`import type`).
- `src/domain/` pozostaje bez zmian.
- `indexeddb.test.ts` zaczyna się od `import 'fake-indexeddb/auto';`; konfiguracja Vitest bez zmian.
- Każdy test IndexedDB używa unikalnej nazwy bazy (np. `crypto.randomUUID()`).

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma test dla obu implementacji (S1–S9 w `contract.ts`), S10 tylko dla IndexedDB; nazwa testu zawiera ID.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `git diff --stat main -- src/domain` — brak zmian.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.

| ID | Przypadek | Oczekiwany wynik |
| -- | --------- | ---------------- |
| S1 | pusta baza | `list` → `[]`, `listAll` → `[]`, `getActive` → `undefined`, `get('x')` → `undefined` |
| S2 | `save` + `get` przedmiotu i sesji (z polami opcjonalnymi i bez) | obiekt równy zapisanemu (`toEqual`) |
| S3 | dwa `save` z tym samym `id` | jeden rekord, wartości z drugiego zapisu |
| S4 | przedmiot z `archivedAt` | `list()` go pomija; `list({ includeArchived: true })` zawiera |
| S5 | zapis w losowej kolejności | `list` po `createdAt`, `listAll`/`listOverlapping` po `startedAt` rosnąco |
| S6 | `listOverlapping(from, to)` | zawiera: sesję przecinającą `from`, sesję trwającą (bez `endedAt`) z `startedAt < to`; pomija: sesję kończącą się dokładnie w `from`, sesję zaczynającą się dokładnie w `to` |
| S7 | `getActive` | zwraca sesję bez `endedAt`; po jej zakończeniu (`save` z `endedAt`) → `undefined` |
| S8 | `delete` istniejącego i nieistniejącego `id` | rekord usunięty; brak błędu dla nieistniejącego |
| S9 | modyfikacja obiektu zwróconego z `get` i obiektu przekazanego do `save` | ponowny `get` zwraca stan z chwili zapisu |
| S10 | IndexedDB: `save`, `close`, ponowne `openIndexedDbRepositories` z tą samą nazwą | dane obecne |

## Review Focus

- Transakcje IndexedDB zamykane przed `await` na czymś spoza transakcji (auto-commit `idb`).
- Indeksowanie `endedAt: undefined` — IndexedDB pomija rekordy bez klucza indeksu; `getActive` nie może opierać się na indeksie `endedAt`.
- `close()` zwalnia połączenie (inaczej S10 i przyszłe migracje się blokują).
