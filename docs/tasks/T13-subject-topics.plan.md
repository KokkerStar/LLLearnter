# T13 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki N/S/C/L/X, ograniczenia, kryteria): [`T13-subject-topics.md`](T13-subject-topics.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–4 skillem `tdd`; kroki 6–7 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** własne zagadnienia do powtórki — od typu `ReviewTopic` i `openTopics` w `src/domain/` przez magazyn `topics` (migracja v2) i kopię v2 do formularza „Nowe zagadnienie” i „Cofnij” w `OpenTopics`.
**Stack:** TypeScript, React 19, `idb`, Vitest, `fake-indexeddb`, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('L1: adds trimmed topic and emits', ...)`.
- Stałe testów: `MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`.
- Usuwanie pola: obiekt bez klucza (`delete copy.doneAt` na kopii), nigdy `doneAt: undefined`; w testach `expect('doneAt' in saved).toBe(false)`.
- Zmiany istniejących testów tylko z listy w „Ograniczenia” specyfikacji; każdą wymień w raporcie („Odstępstwa” nie są potrzebne, wystarczy lista).
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t13-subject-topics`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — typ, tekst, lista łączona

**Pliki:** zmień `src/domain/types.ts`, `src/domain/topics.ts`, `src/domain/topics.test.ts`.
**Produkuje:** `ReviewTopic`, `TOPIC_TEXT_MAX`, `TopicTextError`, `normalizeTopicText`, unia `OpenTopic`, `openTopics` z czwartym argumentem.

- [ ] `types.ts`: typ `ReviewTopic` po `StudySession`.
- [ ] Testy N1–N3; w O1–O4 dopisz `kind: 'session'` w oczekiwanych obiektach.
- [ ] `npx vitest run src/domain/topics.test.ts` → FAIL.
- [ ] `normalizeTopicText`: `trim()`; długość 0 → `textEmpty`; > `TOPIC_TEXT_MAX` → `textTooLong`.
- [ ] `openTopics`: pozycje sesji (reguła T12, `kind: 'session'`) + pozycje zagadnień (`subjectId`, bez `doneAt`, `kind: 'subject'`, `note = text`); sortowanie łączne po czasie źródłowym malejąco (sesja `startedAt`, zagadnienie `createdAt`) przed mapowaniem do `OpenTopic`.
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` pokaże błędy w `src/app/topics.test.ts` i `src/ui/topics/` (pole `kind`) — naprawiasz je w krokach 4 i 5; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add review topic type and merged open list`

## Krok 2: storage — repozytorium zagadnień i migracja

**Pliki:** zmień `src/storage/types.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`, `src/storage/contract.ts`, `src/storage/indexeddb.test.ts`.
**Produkuje:** `TopicRepository`, `Repositories.topics`, `replaceAll` z `topics`, `DB_VERSION = 2`.

- [ ] Helper `topic(overrides)` w `contract.ts` jak `session(...)`. Testy S14–S16 w `runRepositoryContract`; S16 wzorem S13 (zagadnienie z `id: undefined as unknown as string`).
- [ ] S17 w `indexeddb.test.ts` (tylko IndexedDB):
  - `const legacy = await openDB(name, 1, { upgrade(db) { db.createObjectStore('subjects', { keyPath: 'id' }); db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('startedAt', 'startedAt'); } })` (import `openDB` z `idb`); `put` przedmiotu i sesji; `legacy.close()`.
  - `openIndexedDbRepositories(name)` → oczekiwania S17.
- [ ] `npx vitest run src/storage` → FAIL.
- [ ] `memory.ts`: `topicStore` (`Map`), `listAll` sortowane po `createdAt`, kopie przez `structuredClone`; `replaceAll`: walidacja `id` zagadnień przed czyszczeniem (jak sesje), `data.topics ?? []`.
- [ ] `indexeddb.ts`: schemat `topics: { key: string; value: ReviewTopic }`; `DB_VERSION = 2`; w `upgrade` blok `if (oldVersion < 2) database.createObjectStore('topics', { keyPath: 'id' });`; opcja `blocking() { db.close(); }` (zmienna `db` przypisana przed użyciem — zadeklaruj `let db` i przypisz wynik `openDB`); `listAll` przez `getAll` + sortowanie; `replaceAll` z transakcją na `['subjects', 'sessions', 'topics']`.
- [ ] `npx vitest run src/storage` → PASS; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(storage): add topics store with v2 migration`

## Krok 3: domena — kopia v2

**Pliki:** zmień `src/domain/backup.ts`, `src/domain/backup.test.ts`.

- [ ] Testy C1–C3. W istniejących testach: wersja „nowsza” jako `BACKUP_VERSION + 1` (jeśli gdzieś jest literał `2`), oczekiwane wyniki `createBackup` z `version: 2` i `topics: []`.
- [ ] `npx vitest run src/domain/backup.test.ts` → FAIL.
- [ ] `backup.ts`: `BACKUP_VERSION = 2`; wynik parsera zawsze ma `version: 2` (budowany przez `createBackup`), także dla pliku v1; `parseTopic(value, subjectIds)` wg reguł specyfikacji; v1 → `topics = []`; `createBackup(subjects, sessions, exportedAt, topics = [])`.
- [ ] `npx vitest run src/domain` → PASS; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add topics to backup v2`

## Krok 4: app — serwis zagadnień i kopia

**Pliki:** zmień `src/app/topics.ts`, `src/app/topics.test.ts`, `src/app/backup.ts`, `src/app/backup.test.ts`.

- [ ] Testy L1–L3 w `topics.test.ts` przez `createAppServices`; listener `vi.fn()` przez `topics.subscribe`. W Q3 dopisz `kind: 'session'`.
- [ ] Test L4 w `backup.test.ts`: zagadnienia zapisane przez `services.topics.add` i `setTopicDone`; eksport z jednych repozytoriów, import do drugich (`createMemoryRepositories()`), porównanie `repos.topics.listAll()` i `repos.sessions.listAll()`.
- [ ] `npx vitest run src/app` → FAIL.
- [ ] `topics.ts`: `listOpen`, `add`, `setTopicDone` wg „Reguły `app/`”; `deps.newId`.
- [ ] `backup.ts`: eksport z `repos.topics.listAll()` jako czwarty argument `createBackup`; import z `topics: backup.topics`.
- [ ] `npx vitest run src/app` → PASS; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add subject topics to service and backup`

## Krok 5: UI — dopasowanie do unii

**Pliki:** zmień `src/ui/topics/OpenTopics.tsx`, `src/ui/data/DataPage.test.tsx`.

- [ ] `OpenTopics.tsx`: klucz `${kind}-${id}`; zaznaczenie rozgałęzione po `kind` (`setDone(sessionId, true)` / `setTopicDone(topicId, true)`), bez `as` i `!`.
- [ ] `DataPage.test.tsx` U3: wersja nieobsługiwana jako `BACKUP_VERSION + 1`.
- [ ] `npm test` → PASS (wszystkie dotychczasowe + nowe z kroków 1–4); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `refactor(ui): handle merged open topics`

## Krok 6: UI — dodawanie i „Cofnij”

**Pliki:** zmień `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`.

- [ ] Testy X1–X6 w `OpenTopics.test.tsx` (helper `renderApp` z pliku):
  - X1: `user.type(getByLabelText('Nowe zagadnienie'), 'całki')`, klik „Dodaj”; pierwsza pozycja listy = „całki”;
  - X3/X4: `findByRole('status')` z tekstem „Opanowane: …”, klik „Cofnij”; X4 sprawdza `getByRole('checkbox', { name: 'Opanowane: x' })` w historii (`not.toBeChecked` przez `.checked`);
  - X6: `vi.spyOn(repos.topics, 'save').mockRejectedValue(...)` po wyrenderowaniu.
- [ ] `npx vitest run src/ui/topics` → FAIL.
- [ ] Formularz: stany `draft`, `formError`, `adding`; `onSubmit` z `preventDefault`; `topics.add(subjectId, draft)`; `ok` → `draft = ''`; komunikaty wg specyfikacji (`role="alert"` pod polem, `aria-describedby`).
- [ ] „Cofnij”: stan `lastDone: OpenTopic | null` ustawiany po udanym zaznaczeniu; czyszczony po cofnięciu, dodaniu, kolejnym zaznaczeniu i zmianie `subjectId` (reset w komponencie, bo `src/ui/timer/` zostaje bez zmian).
- [ ] `npx vitest run src/ui` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add subject topics and undo`

## Krok 7: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Formularz w jednym wierszu (pole rozciągnięte, przycisk obok) od 360 px; klasy z prefiksem `topics-`. Komunikat „Opanowane: …” małą czcionką, „Cofnij” jako `btn btn-ghost`.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain/sessionInput.ts src/domain/timer.ts src/domain/summary.ts src/app/sessions.ts src/app/timer.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/data/DataPage.tsx` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] Migracja ręcznie: `git switch main` ; `npm run build` ; `npm run preview` ; w przeglądarce dodaj przedmiot, sesję z notatką; zamknij kartę; `git switch t13-subject-topics` ; `npm run build` ; `npm run preview` ; otwórz ten sam adres → dane zostały, lista „Do powtórki” działa. Potem reszta sprawdzenia ręcznego z kryteriów akceptacji (360 px i desktop). Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style subject topics`
- [ ] Push gałęzi `t13-subject-topics` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista N1–N3, S14–S17, C1–C3, L1–L4, X1–X6 z nazwami testów.
