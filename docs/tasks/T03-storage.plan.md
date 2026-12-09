# T03 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki S1–S10, ograniczenia, kryteria): [`T03-storage.md`](T03-storage.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Pracuj skillem `tdd`; kroki odhaczaj w opisie PR.

**Cel:** repozytoria w `src/storage/` wg sekcji „Kontrakty” specyfikacji.
**Stack:** TypeScript, Vitest, `idb`, `fake-indexeddb`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty”. Importy wewnątrz `src/storage/` przez `./plik.ts`; typy domeny przez `import type { ... } from '../domain/index.ts'`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('S6: returns sessions overlapping [from, to)', ...)`.
- Testy S1–S9 istnieją tylko w `contract.ts`; pliki `*.test.ts` jedynie wywołują `runRepositoryContract`.

## Krok 0: zależności

- [ ] `git switch main` ; `git pull` ; `git switch -c t03-storage`
- [ ] `npm install idb`
- [ ] `npm install -D fake-indexeddb`
- [ ] `npm test` → 34 testy zielone (domena z T02).
- [ ] Commit: `chore: add idb and fake-indexeddb`

## Krok 1: interfejsy

**Pliki:** utwórz `src/storage/types.ts`.
**Produkuje:** `SubjectRepository`, `SessionRepository`, `Repositories` (wg „Kontrakty”).

- [ ] Napisz interfejsy z komentarzami reguł sortowania i `listOverlapping` z „Kontrakty”.
- [ ] `npm run typecheck` → 0 błędów.
- [ ] Commit: `feat(storage): add repository interfaces`

## Krok 2: testy kontraktowe + in-memory

**Pliki:** utwórz `src/storage/contract.ts`, `src/storage/memory.ts`, `src/storage/memory.test.ts`.
**Konsumuje:** typy z kroku 1.
**Produkuje:** `runRepositoryContract`, `createMemoryRepositories`.

- [ ] `contract.ts`: `runRepositoryContract(name, create)` = `describe(name, ...)` z `beforeEach` (`repos = await create()`) i `afterEach` (`repos.close()`), plus lokalne fabryki `subject(p: Partial<Subject>)` i `session(p: Partial<StudySession>)` z domyślnymi wartościami.
- [ ] Testy S1–S9 w `contract.ts` (wartości z tabeli specyfikacji). Dla `S6` użyj `T = Date.UTC(2026, 5, 14, 12, 0)`, `from = T`, `to = T + 10 h` i sesji:
  - `a`: `T − 1 h` → `T + 1 h` (w wyniku),
  - `b`: `T − 2 h` → `T` (poza wynikiem),
  - `c`: `T + 10 h` → `T + 11 h` (poza wynikiem),
  - `d`: start `T + 5 h`, bez `endedAt` (w wyniku),
  - `e`: start `T − 5 h`, bez `endedAt` (w wyniku).

  Oczekiwane `id` w kolejności: `['e', 'a', 'd']`.
- [ ] `memory.test.ts`: `runRepositoryContract('memory', async () => createMemoryRepositories())`.
- [ ] `npx vitest run src/storage/memory.test.ts` → FAIL (brak `memory.ts`).
- [ ] `memory.ts`: dwie `Map<string, T>`; `structuredClone` przy zapisie i przy każdym odczycie; sortowanie przy odczycie; `close()` bez efektu.
- [ ] `npx vitest run src/storage/memory.test.ts` → PASS (9 testów).
- [ ] Commit: `feat(storage): add repository contract and in-memory implementation`

## Krok 3: IndexedDB

**Pliki:** utwórz `src/storage/indexeddb.ts`, `src/storage/indexeddb.test.ts`.
**Konsumuje:** typy z kroku 1, `runRepositoryContract` z kroku 2.
**Produkuje:** `DB_VERSION`, `openIndexedDbRepositories`.

- [ ] `indexeddb.test.ts`:
  - pierwsza linia: `import 'fake-indexeddb/auto';`
  - `runRepositoryContract('indexeddb', () => openIndexedDbRepositories(crypto.randomUUID()))`
  - `S10`: `const name = crypto.randomUUID()`; zapis przedmiotu i sesji → `close()` → ponowne `openIndexedDbRepositories(name)` → `get` zwraca oba rekordy.
- [ ] `npx vitest run src/storage/indexeddb.test.ts` → FAIL.
- [ ] `indexeddb.ts`:
  - schemat typowany przez `DBSchema` z `idb`; `openDB(name, DB_VERSION, { upgrade })` tworzy magazyny `subjects`, `sessions` (`keyPath: 'id'`) i indeks `startedAt` na `sessions`;
  - `listOverlapping`: `getAllFromIndex('sessions', 'startedAt', IDBKeyRange.upperBound(to, true))`, potem filtr `(endedAt ?? Infinity) > from`;
  - `getActive`: `getAll('sessions')` i pierwszy rekord bez `endedAt` (bez indeksu `endedAt`, patrz „Review Focus” specyfikacji);
  - `list` przedmiotów: `getAll`, filtr `archivedAt`, sortowanie po `createdAt`;
  - `close()`: `db.close()`.
- [ ] `npx vitest run src/storage/indexeddb.test.ts` → PASS (10 testów).
- [ ] Commit: `feat(storage): add IndexedDB repositories`

## Krok 4: eksporty i domknięcie

**Pliki:** zmień `src/storage/index.ts`.

- [ ] `index.ts`: `export * from './types.ts'`, `'./memory.ts'`, `'./indexeddb.ts'` (bez `contract.ts`).
- [ ] `npm test` → 53 testy zielone (34 domena + 9 memory + 10 indexeddb).
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `git diff --stat main -- src/domain` → brak wyniku.
- [ ] `git ls-files --eol src/storage` → same `i/lf`.
- [ ] Commit: `feat(storage): export storage API`
- [ ] Push gałęzi `t03-storage`, PR do `main` z raportem w formacie `AGENTS.md`; w sekcji „Kryteria akceptacji” lista S1–S10 z nazwami testów dla obu implementacji.
