# T12 — Zagadnienia do powtórki z notatek sesji

**Status:** done (PR #37, review Architekta 2026-12-10)

## Cel

Notatka sesji jest zagadnieniem do powtórki. Notatki z zakończonych sesji przedmiotu, jeszcze nieopanowane, widać w panelu timera jako listę z polami wyboru; zaznaczenie oznacza zagadnienie jako opanowane i usuwa je z listy. Notatkę można wpisać także w trakcie sesji z timera. Stan „opanowane” jest polem sesji, więc historia sesji i eksport/import JSON pozostają spójne.

## Kontekst

- Pole `StudySession.note` istnieje (`PLAN.md` → „Model danych”); walidacja i limit 200 znaków: `normalizeSessionInput`, `SESSION_NOTE_MAX` (`src/domain/sessionInput.ts`); formularz ręcznej sesji ma już pole notatki (`src/ui/sessions/SessionForm.tsx`).
- Timer: `src/app/timer.ts`, `src/ui/timer/TimerPanel.tsx`; przejścia `src/domain/timer.ts` przenoszą `note`.
- Wzorce: serwis z `ChangeEmitter` i `resolveTimeZone` (`docs/tasks/T10-weekly-goal.md`), błąd zapisu `role="alert"` (decyzja T05), parser kopii `src/domain/backup.ts` (T11).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T12.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widoki). `find-skills`: bez nowej biblioteki, nie dotyczy.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T12-review-topics.plan.md`](T12-review-topics.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/types.ts — StudySession dostaje jedno pole
noteDoneAt?: number; // epoch ms; obecne = zagadnienie z `note` opanowane; tylko gdy `note` jest obecne

// src/domain/topics.ts — czysta funkcja
export type OpenTopic = { sessionId: string; note: string; date: DateKey };
export function openTopics(sessions: StudySession[], subjectId: string, timeZone: string): OpenTopic[];
// sesje z danym `subjectId`, `endedAt !== undefined`, `note !== undefined`, `noteDoneAt === undefined`
// date = toDateKey(startedAt, timeZone); kolejność: startedAt malejąco (najnowsze pierwsze)

// src/app/topics.ts
export type TopicService = {
  listOpen(subjectId: string): Promise<OpenTopic[]>;
  setDone(sessionId: string, done: boolean): Promise<void>;
  subscribe(listener: () => void): () => void;
};
export function createTopicService(deps: AppDeps, events: ChangeEmitter): TopicService;

// src/app/timer.ts — nowa metoda i błąd
export type TimerError = /* dotychczasowe */ | 'noteTooLong';
export type TimerService = { /* dotychczasowe */ setNote(note: string): Promise<TimerResult> };

// src/app/index.ts
export type AppServices = { /* dotychczasowe */ topics: TopicService };
// createAppServices przekazuje do createTopicService ten sam ChangeEmitter sesji
```

Reguły `app/`:

- `listOpen`: jedno `repos.sessions.listAll()`; `openTopics(sessions, subjectId, resolveTimeZone(deps))`.
- `setDone(id, true)`: sesja istnieje, jest zakończona i ma `note`, inaczej `throw Error`. Brak `noteDoneAt` → zapis z `noteDoneAt = now()` i `events.emit()`; już obecne → bez zapisu.
- `setDone(id, false)`: te same warunki; zapis bez pola `noteDoneAt` (pole usunięte, nie `undefined`) i `events.emit()`.
- `timer.setNote(note)`: brak aktywnej sesji → `noActive`; `note.trim()`; dłuższe niż `SESSION_NOTE_MAX` → `noteTooLong`; puste → zapis bez pola `note`; inaczej zapis z przyciętą notatką; potem `events.emit()`.
- `sessions.update`: `noteDoneAt` zostaje, gdy znormalizowana notatka = `current.note`; zmieniona lub pusta notatka → zapis bez `noteDoneAt`. `sessions.add` nigdy nie ustawia `noteDoneAt`.

Reguły `domain/backup.ts` (`Backup` v1 bez zmiany wersji):

- `noteDoneAt` opcjonalne: liczba skończona i obecne `note`; inaczej `invalidData`. Przepisywane do wyniku tylko, gdy obecne.

Reguły UI:

- Komponent `src/ui/topics/OpenTopics.tsx`, props `{ subjectId: string }`. Sekcja `aria-labelledby` z nagłówkiem `h3` „Do powtórki”. Dane z `topics.listOpen(subjectId)` w `useEffect` (flaga anulowania, ponowne wczytanie po `topics.subscribe` i po zmianie `subjectId`, wypisanie w cleanup).
- Lista `<ul aria-label="Zagadnienia do powtórki">`. Pozycja: `<input type="checkbox">` z `<label>` = tekst notatki, pod nim `formatDateKey(date)`. Zaznaczenie → `topics.setDone(sessionId, true)`; w trakcie zapisu pole `disabled`.
- Pusta lista: „Brak zagadnień do powtórki.” Błąd wczytania: „Nie udało się wczytać zagadnień.” (`role="alert"`). Błąd zapisu: „Nie udało się zapisać zmian.” (`role="alert"`).
- `TimerPanel`, stan bezczynny: pod wyborem przedmiotu `<OpenTopics subjectId={effectiveSelectedId} />` (gdy jest wybrany przedmiot).
- `TimerPanel`, sesja aktywna lub w pauzie: pole `<textarea>` z etykietą „Notatka do powtórki”, wartość początkowa `session.note ?? ''`, `maxLength` 200. Zapis przez `timer.setNote` przy `blur` i przed `stop` (także przed potwierdzeniem > 12 h), tylko gdy wartość różni się od zapisanej. `noteTooLong` → „Notatka może mieć najwyżej 200 znaków.” Pod polem `<OpenTopics subjectId={session.subjectId} />`.
- `SessionsPage`: przy sesji z notatką pole wyboru „Opanowane” (`aria-label` = `Opanowane: ${note}`), zaznaczone, gdy `noteDoneAt` obecne; zmiana → `topics.setDone(id, checked)`.

## Pliki

Utwórz:

- `src/domain/topics.ts`, `src/domain/topics.test.ts`
- `src/app/topics.ts`, `src/app/topics.test.ts`
- `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`

Zmień:

- `src/domain/types.ts`, `src/domain/index.ts`, `src/domain/backup.ts`, `src/domain/backup.test.ts`
- `src/app/timer.ts`, `src/app/timer.test.ts`, `src/app/sessions.ts`, `src/app/sessions.test.ts`, `src/app/index.ts`
- `src/ui/timer/TimerPanel.tsx`, `src/ui/timer/TimerPanel.test.tsx`
- `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionsPage.test.tsx`
- `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności, bez zmian w `src/storage/` i bez zmiany `DB_VERSION`.
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/domain/sessionInput.ts`, `src/domain/timer.ts`, `src/domain/summary.ts`, `src/ui/sessions/SessionForm.tsx`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/goals/`, `src/ui/data/`.
- `BACKUP_VERSION` zostaje `1`; plik bez `noteDoneAt` importuje się jak dotąd.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`), `clock = Date.UTC(2026, 5, 14, 12, 0)`, `createMemoryRepositories()`, `newId` z licznika.
- Istniejące testy zielone bez zmian; zawężenie zapytań przez `within(region)` dozwolone.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/storage src/main.tsx vite.config.ts src/domain/sessionInput.ts src/domain/timer.ts src/domain/summary.ts src/ui/sessions/SessionForm.tsx src/ui/subjects src/ui/summary src/ui/goals src/ui/data` — brak zmian.
- [ ] Ręcznie (`npm run dev`, 360 px i desktop): notatka wpisana w timerze → po stopie zagadnienie przy przedmiocie; zaznaczenie → znika z timera, w historii „Opanowane” zaznaczone; odznaczenie w historii → wraca; eksport → import → stan zagadnień bez zmian; brak poziomego przewijania strony. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane: przedmioty A „Matematyka”, B „Fizyka”; sesje zakończone po 30 min od 10:00 UTC.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| O1 | domain | `openTopics([], 'A', tz)` | `[]` |
| O2 | domain | A: notatka „x” 2026-06-10, „y” 2026-06-12, bez notatki 2026-06-13; B: „z” | `[y (2026-06-12), x (2026-06-10)]` |
| O3 | domain | A: „x” z `noteDoneAt`; aktywna sesja A z notatką „w” | `[]` |
| O4 | domain | A: „x” od `Date.UTC(2026, 5, 9, 22, 30)`; strefa `Europe/Warsaw`, potem `America/Los_Angeles` | `date` `2026-06-10`; `2026-06-09` |
| Q1 | app | `setDone(id, true)` dla „x” | sesja ma `noteDoneAt = clock`; `listOpen('A')` = `[]`; listener wywołany |
| Q2 | app | `setDone(id, true)` drugi raz (`noteDoneAt` = `clock − 1 h`) | `noteDoneAt` bez zmian |
| Q3 | app | `setDone(id, false)` po Q1 | brak klucza `noteDoneAt` (`'noteDoneAt' in s` = `false`); „x” znów w `listOpen` |
| Q4 | app | `setDone` dla nieistniejącego id, sesji bez notatki, sesji aktywnej | każde odrzuca (`rejects.toThrow`) |
| Q5 | app | `sessions.update` „x” z `noteDoneAt`: ta sama notatka z dodaną spacją; potem notatka „x2”; potem pusta | `noteDoneAt` zostaje; brak; brak i brak `note` |
| T1 | app | `timer.setNote('  y  ')` przy aktywnej sesji; potem `stop()` | aktywna ma `note` „y”; zakończona ma `note` „y” |
| T2 | app | `setNote('')` po T1; `setNote` 201 znaków; `setNote` bez aktywnej sesji | brak `note`; `noteTooLong`; `noActive` |
| J1 | domain | parse kopii z sesją z `note` i `noteDoneAt`; bez `noteDoneAt` | `noteDoneAt` zachowane; brak klucza |
| J2 | domain | `noteDoneAt: 'x'`; `noteDoneAt` bez `note` | `invalidData`; `invalidData` |
| Z1 | ui | timer bezczynny, wybrany A z O2 | lista „Zagadnienia do powtórki”: „y”, „x” z datami „12.06.2026”, „10.06.2026” |
| Z2 | ui | zaznaczenie „y” w Z1 | „y” znika bez przeładowania, zostaje „x” |
| Z3 | ui | zmiana przedmiotu na B | lista: „z” |
| Z4 | ui | A bez notatek | „Brak zagadnień do powtórki.” |
| Z5 | ui | start A, wpisanie „nowe” w „Notatka do powtórki”, stop (całe `App`) | po stopie „nowe” na liście A, w historii notatka „nowe” |
| Z6 | ui | `repos.sessions.listAll` rzuca w `OpenTopics` | „Nie udało się wczytać zagadnień.” |
| Z7 | ui | historia: „Opanowane: x” zaznaczone po Q1; odznaczenie | pole odznaczone; „x” wraca do listy w timerze |

Zapytania w testach UI: `within(screen.getByRole('region', { name: 'Do powtórki' }))`; pozycje przez `getByRole('checkbox', { name: 'y' })`; pole notatki przez `getByLabelText('Notatka do powtórki')`.

## Review Focus

- `noteDoneAt` usuwane jako klucz, nie zapisywane jako `undefined` (IndexedDB i JSON).
- Notatka w timerze nie ginie: zapis przed stopem także przy potwierdzeniu > 12 h i na iOS, gdzie dotknięcie przycisku nie wywołuje `blur`.
- Jedno `listAll` na wczytanie listy; data zagadnienia z dnia lokalnego.
- Zarchiwizowany przedmiot: zagadnienia niewidoczne w timerze, ale stan zachowany w historii i kopii.
