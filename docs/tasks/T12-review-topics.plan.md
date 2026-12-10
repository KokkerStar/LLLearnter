# T12 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki O/Q/T/J/Z, ograniczenia, kryteria): [`T12-review-topics.md`](T12-review-topics.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–4 skillem `tdd`; kroki 5–7 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** zagadnienia do powtórki z notatek sesji — od pola `noteDoneAt` i funkcji `openTopics` w `src/domain/` przez serwis `topics` i `timer.setNote` w `src/app/` do listy w panelu timera i pola „Opanowane” w historii.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('Q1: marks topic done with current time and emits', ...)`.
- Stałe testów: `MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'` (wyjątek: O4).
- Sesje testowe: `repos.sessions.save` z `source: 'manual'`, `pausedMs: 0`, start 10:00 UTC, koniec +30 min; w domenie literały `StudySession`.
- Usuwanie pola: obiekt budowany bez klucza (`const { noteDoneAt, ...rest } = s`), nigdy `noteDoneAt: undefined`. Sprawdzenie w testach: `expect('noteDoneAt' in saved).toBe(false)`.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t12-review-topics`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — pole i otwarte zagadnienia

**Pliki:** zmień `src/domain/types.ts`, `src/domain/index.ts`; utwórz `src/domain/topics.ts`, `src/domain/topics.test.ts`.
**Konsumuje:** `toDateKey` (`./time.ts`), typy `StudySession`, `DateKey`.
**Produkuje:** `StudySession.noteDoneAt`, `OpenTopic`, `openTopics`.

- [ ] `types.ts`: w `StudySession` po `note?: string;` dopisz `noteDoneAt?: number;`.
- [ ] Testy O1–O4 (`toEqual` na całej tablicy).
- [ ] `npx vitest run src/domain/topics.test.ts` → FAIL.
- [ ] `openTopics`: `filter` wg reguły z „Kontrakty” → `sort` po `startedAt` malejąco (na kopii) → `map` do `{ sessionId, note, date }`.
- [ ] `index.ts`: `export * from './topics.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add open review topics`

## Krok 2: domena — kopia zapasowa

**Pliki:** zmień `src/domain/backup.ts`, `src/domain/backup.test.ts`.

- [ ] Testy J1–J2 w `backup.test.ts` (wzorzec istniejących testów parsera; J2 oczekuje `invalidData`).
- [ ] `npx vitest run src/domain/backup.test.ts` → FAIL.
- [ ] `parseSession`: odczytaj `noteDoneAt`; obecne i (`!isFiniteNumber` lub `note === undefined`) → `undefined`; do wyniku dopisz tylko, gdy obecne.
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): keep topic state in backup`

## Krok 3: app — serwis zagadnień i edycja sesji

**Pliki:** utwórz `src/app/topics.ts`, `src/app/topics.test.ts`; zmień `src/app/sessions.ts`, `src/app/sessions.test.ts`, `src/app/index.ts`.
**Konsumuje:** `openTopics`, `resolveTimeZone`, `ChangeEmitter`.
**Produkuje:** `TopicService`, `createTopicService`, `AppServices.topics`.

- [ ] Testy Q1–Q4 w `topics.test.ts` przez `createAppServices` (import z `./index.ts`); listener `vi.fn()` przez `topics.subscribe`.
  - Q2: sesja zapisana z `noteDoneAt: clock − HOUR`; po `setDone` wartość bez zmian.
  - Q4: trzy `await expect(...).rejects.toThrow()`; aktywna sesja zapisana bez `endedAt`.
- [ ] Test Q5 w `sessions.test.ts`: sesja z `note: 'x'`, `noteDoneAt` zapisana przez `repos`; trzy kolejne `sessions.update` z tymi samymi czasami i notatką `'x '`, `'x2'`, `''`; po każdym `repos.sessions.get`.
- [ ] `npx vitest run src/app/topics.test.ts src/app/sessions.test.ts` → FAIL.
- [ ] `topics.ts` wg „Reguły `app/`”; `subscribe` = `events.subscribe`.
- [ ] `sessions.ts` → `update`: po zbudowaniu rekordu dopisz `noteDoneAt = current.noteDoneAt`, gdy `current.noteDoneAt !== undefined` i `normalized.note === current.note`. `add` bez zmian.
- [ ] `index.ts`: `createAppServices` przekazuje `sessionEvents` do `createTopicService`; `AppServices.topics`; `export * from './topics.ts'`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add review topics service`

## Krok 4: app — notatka w timerze

**Pliki:** zmień `src/app/timer.ts`, `src/app/timer.test.ts`.
**Konsumuje:** `SESSION_NOTE_MAX` (`../domain/index.ts`).

- [ ] Testy T1–T2 w `timer.test.ts` (fabryka `setup()` z pliku); T1 sprawdza `repos.sessions.get(id)` po `setNote` i po `stop`.
- [ ] `npx vitest run src/app/timer.test.ts` → FAIL.
- [ ] `TimerError` += `'noteTooLong'`; `setNote` wg „Reguły `app/`”; zapis przez `repos.sessions.save`, potem `events?.emit()`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add timer session note`

## Krok 5: UI — `OpenTopics`

**Pliki:** utwórz `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`; zmień `src/ui/timer/TimerPanel.tsx` (tylko stan bezczynny).

- [ ] `OpenTopics.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)`; helper `renderApp(seed?)` jak w `src/ui/timer/TimerPanel.test.tsx` (renderuje `App`); zapytania w `within(screen.getByRole('region', { name: 'Do powtórki' }))`. Testy Z1–Z4, Z6:
  - Z1: kolejność przez `getAllByRole('checkbox')` i ich `labels`/nazwy; daty przez `getByText('12.06.2026')`;
  - Z2: `user.click(getByRole('checkbox', { name: 'y' }))`, potem `waitFor` → brak „y”, jest „x”;
  - Z3: `user.selectOptions` na polu „Przedmiot” w regionie „Sesja”;
  - Z6: `vi.spyOn(repos.sessions, 'listAll').mockRejectedValue(...)` w `seed`; komunikat w regionie „Do powtórki” (inne widoki mogą pokazać własny błąd).
- [ ] `npx vitest run src/ui/topics` → FAIL.
- [ ] `OpenTopics.tsx`:
  - `useId` dla nagłówka; `useEffect` zależny od `subjectId` i `topics`: flaga anulowania, licznik żądań, `topics.listOpen(subjectId)`, ponowne wczytanie po `topics.subscribe`, wypisanie w cleanup (wzorzec `WeeklyGoalsPage`).
  - Stany: `items`, `loadError`, `saveError`, `pendingId`. Klucz pozycji `sessionId`; `<label>` obejmuje `<input type="checkbox">` i tekst notatki; data w osobnym elemencie poza etykietą.
  - `onChange` → `pendingId = sessionId`; `topics.setDone(sessionId, true)`; błąd → `saveError`; lista odświeża się przez `subscribe`.
- [ ] `TimerPanel.tsx`: w karcie stanu bezczynnego, po przycisku „Start”, `effectiveSelectedId ? <OpenTopics subjectId={effectiveSelectedId} /> : null`.
- [ ] `npx vitest run src/ui` → PASS (dotychczasowe + Z1–Z4, Z6); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): show open review topics in timer`

## Krok 6: UI — notatka w trakcie sesji i „Opanowane” w historii

**Pliki:** zmień `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionsPage.test.tsx`.

- [ ] Test Z5 w `TimerPanel.test.tsx`: start, `user.type(getByLabelText('Notatka do powtórki'), 'nowe')`, `advance(30 * MIN)`, klik „Stop” **bez** wcześniejszego `blur`; potem „nowe” w regionie „Do powtórki” i w regionie historii sesji.
- [ ] Test Z7 w `SessionsPage.test.tsx` (renderuje `App`): sesja „x” z `noteDoneAt`; `getByRole('checkbox', { name: 'Opanowane: x' })` zaznaczone; klik → odznaczone, a w regionie „Do powtórki” jest „x”.
- [ ] `npx vitest run src/ui/timer src/ui/sessions` → FAIL.
- [ ] `TimerPanel.tsx`: komponent lokalny `SessionNoteField` w tym samym pliku, renderowany z `key={session.id}` pod przyciskami sesji, a pod nim `<OpenTopics subjectId={session.subjectId} />`.
  - Stany: `draft` (start `session.note ?? ''`), `saved` (ostatnia zapisana wartość), `error`.
  - `save()`: gdy `draft.trim() !== (saved ?? '')` → `timer.setNote(draft)`; wynik `ok` → `saved = result.session.note`; `noteTooLong` → komunikat ze specyfikacji. Bieżące zapisywanie trzymaj w `useRef<Promise<void>>`, żeby kolejne wywołanie czekało na poprzednie.
  - `onBlur` → `save()`. `TimerPanel` przed `timer.stop` w `handleStop` i `handleConfirmStop` woła `save()` przez ref przekazany do pola (`useImperativeHandle` albo callback ref ustawiany przez pole) i czeka na wynik.
  - Zapis notatki nie przechodzi przez `runAction` (blokada `busyRef` odrzuciłaby kliknięcie „Stop” w trakcie zapisu z `blur`).
- [ ] `SessionsPage.tsx`: `topics` z `useAppServices()`; przy `item.note` pod `.session-note` `<label>` z `<input type="checkbox" aria-label={`Opanowane: ${item.note}`} checked={item.noteDoneAt !== undefined}>` i tekstem „Opanowane”; `onChange` → `topics.setDone(item.id, event.target.checked)`; błąd → istniejący `saveError`. Lista odświeża się przez istniejące `sessions.subscribe` (ten sam emitter).
- [ ] `npx vitest run src/ui` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add timer note and mastered toggle`

## Krok 7: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Nowe klasy z prefiksem `topics-`. Sekcja „Do powtórki” w karcie timera: nagłówek jak mniejszy `.section-heading`, lista bez punktorów, pozycja = pole wyboru (min. 24 × 24 px obszaru dotyku) + notatka (zawijanie `overflow-wrap: anywhere`) + data małą czcionką w kolorze tekstu pomocniczego. Pusty stan jak `.summary-empty`.
- [ ] `textarea` notatki jak `.form-input`, `resize: vertical`, pełna szerokość karty. Pole „Opanowane” w historii w jednym wierszu pod notatką.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/sessionInput.ts src/domain/timer.ts src/domain/summary.ts src/ui/sessions/SessionForm.tsx src/ui/subjects src/ui/summary src/ui/goals src/ui/data` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run dev` (360 px i desktop): sprawdzenie ręczne z kryteriów akceptacji. Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style review topics`
- [ ] Push gałęzi `t12-review-topics` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista O1–O4, Q1–Q5, T1–T2, J1–J2, Z1–Z7 z nazwami testów.
