# T14 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki S/I/Y, ograniczenia, kryteria): [`T14-edit-topics.md`](T14-edit-topics.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–2 skillem `tdd`; kroki 3–4 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** edycja i usuwanie własnych zagadnień — od `TopicRepository.delete` przez `TopicService.updateText/remove/restore` do przycisków „Edytuj” / „Usuń” i „Cofnij” w `OpenTopics`.
**Stack:** TypeScript, React 19, `idb`, Vitest, `fake-indexeddb`, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('I1: updates trimmed text and emits', ...)`.
- Stałe testów: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`.
- Istniejące testy zostają bez zmian.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t14-edit-topics`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: storage — `delete`

**Pliki:** zmień `src/storage/types.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`, `src/storage/contract.ts`.

- [ ] Test S18 w `runRepositoryContract` (po S16), helper `topic(...)` z pliku.
- [ ] `npx vitest run src/storage` → FAIL.
- [ ] `types.ts`: `delete` w `TopicRepository` z komentarzem z kontraktu. `memory.ts`: `topicStore.delete(id)`. `indexeddb.ts`: `db.delete('topics', id)` (jak `sessions.delete`).
- [ ] `npx vitest run src/storage` → PASS (S18 dla pamięci i IndexedDB); `npm run lint` → 0 błędów.
- [ ] Commit: `feat(storage): add topic delete`

## Krok 2: app — `updateText`, `remove`, `restore`

**Pliki:** zmień `src/app/topics.ts`, `src/app/topics.test.ts`.

- [ ] Testy I1–I4 przez `createAppServices` i `services.topics.add` (dane startowe); listener `vi.fn()` przez `topics.subscribe`; „bez zapisu” w I2 przez `vi.spyOn(repos.topics, 'save')` → `not.toHaveBeenCalled()`.
- [ ] `npx vitest run src/app/topics.test.ts` → FAIL.
- [ ] `topics.ts`: typ `UpdateTopicResult`; trzy metody wg „Reguły `app/topics.ts`”. `remove` zwraca obiekt z `repos.topics.get` sprzed `delete`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): edit, remove and restore review topics`

## Krok 3: UI — edycja i usuwanie

**Pliki:** zmień `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`.

- [ ] Testy Y1–Y6 w `OpenTopics.test.tsx` (helper `renderApp` z pliku; zagadnienie „całki” zapisane przez `repos.topics.save` z `createdAt` 2026-06-11 08:00 UTC):
  - Y1: fokus przez `expect(document.activeElement).toBe(getByLabelText('Treść zagadnienia'))`;
  - Y3: Escape przez `user.keyboard('{Escape}')` w polu;
  - Y6: `vi.spyOn(repos.topics, 'save' | 'delete').mockRejectedValue(...)` po wyrenderowaniu.
- [ ] `npx vitest run src/ui/topics` → FAIL.
- [ ] Stan komunikatu „Cofnij”: zamień `lastDone` na unię `{ subjectId; action: 'done'; topic: OpenTopic } | { subjectId; action: 'removed'; topic: ReviewTopic }`; tekst `Opanowane: …` / `Usunięto: …`; „Cofnij” rozgałęzione po `action` (bez `as` i `!`).
- [ ] Edycja: stan `editing: { topicId; draft; error } | null`; reset przy zmianie `subjectId` (jak `lastDone`); `onKeyDown` Escape → `null`; `onSubmit` z `preventDefault` → `topics.updateText`; komunikaty błędów jak w formularzu dodawania (`role="alert"`, `aria-describedby`). Pole z `autoFocus` albo `ref` + `focus()` w efekcie.
- [ ] Usuwanie: `topics.remove(topicId)` → stan `removed` z wynikiem; błąd → `saveError`. Blokada podwójnego kliku jak `pendingKey`.
- [ ] `npx vitest run src/ui` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): edit and delete review topics`

## Krok 4: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Pozycja: etykieta z polem wyboru rozciągnięta, po prawej data i przyciski „Edytuj” / „Usuń” jako `btn btn-ghost` małą czcionką; przy 360 px wiersz zawija przyciski pod tekst. Formularz edycji w jednym wierszu jak formularz dodawania. Klasy z prefiksem `topics-`.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain src/app/sessions.ts src/app/timer.ts src/app/backup.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/data` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop) wg kryteriów akceptacji; wynik w raporcie.
- [ ] Commit: `feat(ui): style topic actions`
- [ ] Push gałęzi `t14-edit-topics` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista S18, I1–I4, Y1–Y6 z nazwami testów.
