# T13 — Własne zagadnienia do powtórki przy przedmiocie

**Status:** done (PR #40, review Architekta 2026-12-10)

## Cel

W liście „Do powtórki” (panel timera) użytkownik wpisuje krótkie zagadnienie i dodaje je do przedmiotu bez sesji. Takie zagadnienie ma to samo pole wyboru co notatki z T12, przeżywa przeładowanie i jest w kopii JSON. Sesje, historia i statystyki się nie zmieniają. Po zaznaczeniu dowolnego zagadnienia można je cofnąć.

## Kontekst

- Lista z T12: `openTopics` (`src/domain/topics.ts`), `TopicService` (`src/app/topics.ts`), `OpenTopics` (`src/ui/topics/OpenTopics.tsx`); specyfikacja `docs/tasks/T12-review-topics.md`.
- Storage: `src/storage/types.ts`, `memory.ts`, `indexeddb.ts`, testy kontraktowe `contract.ts` (S1–S13). Pierwsza migracja schematu: `PLAN.md` → „Decyzje” (uwagi z review T03: `blocking` → `db.close()`).
- Kopia: `src/domain/backup.ts`, `src/app/backup.ts` (T11).
- Model i decyzje tego zadania: `PLAN.md` → „Model danych” (`ReviewTopic`, `Backup` v2) i „Decyzje”, wiersze T13.
- Skille: `tdd` (domena, storage, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). `find-skills`: bez nowej biblioteki, nie dotyczy.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T13-subject-topics.plan.md`](T13-subject-topics.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run lint` przechodzi (`typecheck` od kroku 5).

## Kontrakty

```ts
// src/domain/types.ts
export type ReviewTopic = {
  id: string;
  subjectId: string;
  text: string;      // przycięty, 1–200 znaków
  createdAt: number; // epoch ms
  doneAt?: number;   // obecne = opanowane
};

// src/domain/topics.ts
export const TOPIC_TEXT_MAX = 200;
export type TopicTextError = 'textEmpty' | 'textTooLong';
export function normalizeTopicText(text: string): { ok: true; text: string } | { ok: false; error: TopicTextError };

export type OpenTopic =
  | { kind: 'session'; sessionId: string; note: string; date: DateKey }
  | { kind: 'subject'; topicId: string; note: string; date: DateKey };
export function openTopics(
  sessions: StudySession[], subjectId: string, timeZone: string, topics: ReviewTopic[] = [],
): OpenTopic[];
// sesje: reguła z T12; zagadnienia: dany `subjectId`, bez `doneAt`; date z createdAt
// kolejność łączna: czas malejąco (sesja: startedAt, zagadnienie: createdAt)

// src/storage/types.ts
export interface TopicRepository {
  /** Returns all topics sorted by createdAt ascending. */
  listAll(): Promise<ReviewTopic[]>;
  get(id: string): Promise<ReviewTopic | undefined>;
  /** Upserts a topic by id. */
  save(topic: ReviewTopic): Promise<void>;
}
export type Repositories = {
  /* dotychczasowe */ topics: TopicRepository;
  replaceAll(data: { subjects: Subject[]; sessions: StudySession[]; topics?: ReviewTopic[] }): Promise<void>;
  // brak `topics` = pusta lista; czyści i zapisuje trzy magazyny w jednej transakcji
};

// src/storage/indexeddb.ts
export const DB_VERSION = 2; // upgrade: oldVersion < 2 → magazyn 'topics' (keyPath 'id')

// src/domain/backup.ts
export const BACKUP_VERSION = 2;
export type Backup = { /* dotychczasowe */ topics: ReviewTopic[] };
export function createBackup(subjects, sessions, exportedAt, topics: ReviewTopic[] = []): Backup;

// src/app/topics.ts — TopicService dostaje
add(subjectId: string, text: string): Promise<
  { ok: true; topic: ReviewTopic } | { ok: false; error: TopicTextError | 'subjectUnavailable' }
>;
setTopicDone(topicId: string, done: boolean): Promise<void>;
```

Reguły storage:

- `openIndexedDbRepositories`: `upgrade` tworzy `topics`, gdy `oldVersion < 2` (dane `subjects` i `sessions` zostają); `blocking() { db.close(); }`.
- Pamięć i IndexedDB: kopie obiektów jak w S9; `replaceAll` atomowe dla trzech magazynów (`abort` przy błędzie, jak T11).

Reguły `domain/backup.ts`:

- `version` 1 → `topics = []` (pole `topics` ignorowane). `version` 2 → `topics` musi być tablicą.
- Zagadnienie: `id` niepuste i unikalne, `subjectId` z listy `subjects` kopii, `text` = `normalizeTopicText` ok i bez zmian po przycięciu, `createdAt` liczba skończona, `doneAt` opcjonalne, liczba skończona. Inaczej `invalidData`.
- `version > 2` → `unsupportedVersion`. Eksport zawsze v2.

Reguły `app/`:

- `listOpen`: `Promise.all` z `repos.sessions.listAll()` i `repos.topics.listAll()`; `openTopics(sessions, subjectId, tz, topics)`.
- `add`: przedmiot istnieje i nie jest zarchiwizowany, inaczej `subjectUnavailable`; tekst przez `normalizeTopicText`; zapis `{ id: newId(), subjectId, text, createdAt: now() }`; `events.emit()`.
- `setTopicDone`: brak zagadnienia → `throw Error`; `true` przy obecnym `doneAt` → bez zapisu; `true` → `doneAt = now()`; `false` → zapis bez klucza `doneAt`; po zapisie `events.emit()`.
- `backup.exportData` dodaje `repos.topics.listAll()`; `importData` przekazuje `backup.topics` do `replaceAll`.

Reguły UI (`OpenTopics`):

- Pod nagłówkiem formularz `<form aria-label="Nowe zagadnienie">`: pole tekstowe z etykietą „Nowe zagadnienie”, `maxLength` 200, przycisk „Dodaj” (także Enter). Sukces → pole puste, nowa pozycja na górze listy. `textEmpty` → „Wpisz zagadnienie.”; `textTooLong` → „Zagadnienie może mieć najwyżej 200 znaków.”; `subjectUnavailable` i wyjątek → „Nie udało się zapisać zmian.” (`role="alert"`).
- Pozycja `kind: 'subject'` wygląda jak pozycja z sesji; data = dzień dodania. Zaznaczenie → `setTopicDone(topicId, true)`; pozycja z sesji bez zmian (`setDone`).
- Po zaznaczeniu dowolnej pozycji: `role="status"` „Opanowane: {note}” i przycisk „Cofnij” → `setDone(sessionId, false)` albo `setTopicDone(topicId, false)`. Komunikat znika po cofnięciu, kolejnym zaznaczeniu, dodaniu lub zmianie przedmiotu.
- Klucz pozycji: `${kind}-${id}`. Pusty stan bez zmian.

## Pliki

Zmień:

- `src/domain/types.ts`, `src/domain/topics.ts`, `src/domain/topics.test.ts`, `src/domain/backup.ts`, `src/domain/backup.test.ts`
- `src/storage/types.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`, `src/storage/contract.ts`, `src/storage/indexeddb.test.ts`
- `src/app/topics.ts`, `src/app/topics.test.ts`, `src/app/backup.ts`, `src/app/backup.test.ts`
- `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/data/DataPage.test.tsx`, `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności. `StudySession` i `Subject` bez zmian; sesje, historia, heatmapa, podsumowania i cele nie czytają `topics`.
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/domain/sessionInput.ts`, `src/domain/timer.ts`, `src/domain/summary.ts`, `src/app/sessions.ts`, `src/app/timer.ts`, `src/ui/timer/`, `src/ui/sessions/`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/goals/`, `src/ui/data/DataPage.tsx`.
- Zmiany istniejących testów tylko: `kind: 'session'` w oczekiwanych wynikach O1–O4 i Q (T12); wersja „nowsza od obsługiwanej” w `DataPage.test.tsx` U3 i `backup.test.ts` jako `BACKUP_VERSION + 1`; oczekiwane `version` i `topics: []` w wynikach `createBackup`. Pozostałe testy zielone bez zmian.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`), `clock = Date.UTC(2026, 5, 14, 12, 0)`, `createMemoryRepositories()`, `newId` z licznika.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID; S14–S16 przechodzą dla pamięci i IndexedDB.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain/sessionInput.ts src/domain/timer.ts src/domain/summary.ts src/app/sessions.ts src/app/timer.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/data/DataPage.tsx` — brak zmian.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop), na przeglądarce z danymi z wersji `main` sprzed T13: dane zostają po aktualizacji; dodanie zagadnienia → jest po przeładowaniu; zaznaczenie → znika, „Cofnij” → wraca; eksport → wyczyszczenie danych → import → te same zagadnienia; import starej kopii v1 działa; brak poziomego przewijania. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane: przedmioty A „Matematyka”, B „Fizyka”; sesje jak w T12 (zakończone, 30 min od 10:00 UTC).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| N1 | domain | `normalizeTopicText('  całki  ')`; `'   '`; 201 znaków; 200 znaków | `ok` „całki”; `textEmpty`; `textTooLong`; `ok` |
| N2 | domain | sesja A „x” 2026-06-10 10:00 UTC; zagadnienie A „t” `createdAt` 2026-06-11 08:00 UTC; zagadnienie A „u” z `doneAt`; zagadnienie B „v” | `[t (subject, 2026-06-11), x (session, 2026-06-10)]` |
| N3 | domain | `openTopics(sessions, 'A', tz)` bez czwartego argumentu (dane N2) | `[x (session)]` |
| S14 | storage | `topics.save` dwóch zagadnień (`createdAt` 20, 10), ponowny `save` tego samego id; `listAll`, `get` | 2 pozycje rosnąco po `createdAt`; drugi zapis nadpisuje; `get` brakującego → `undefined` |
| S15 | storage | `replaceAll` z `topics` [t]; potem `replaceAll` bez `topics` | `listAll` = [t]; potem `[]` |
| S16 | storage | `replaceAll` z zagadnieniem bez `id` | odrzuca; poprzednie przedmioty, sesje i zagadnienia bez zmian |
| S17 | storage | baza utworzona w wersji 1 (`openDB(name, 1)` z magazynami jak przed T13, zapisany przedmiot i sesja), potem `openIndexedDbRepositories(name)` | przedmiot i sesja zachowane; `topics.listAll()` = `[]`; `topics.save` działa |
| C1 | domain | `createBackup` z zagadnieniem (z `doneAt` i bez) → `JSON.stringify` → `parseBackup` | `ok`; `version` 2; `topics` równe wejściu |
| C2 | domain | plik v1 bez `topics`; plik v1 z `topics: 'x'` | oba `ok`, `topics` `[]` |
| C3 | domain | v2: brak `topics`; zagadnienie z nieznanym `subjectId`; tekst `'  x'`; tekst pusty; duplikat `id`; `doneAt: 'x'` | każde `invalidData` |
| L1 | app | `add('A', '  całki ')` | `ok`, `topic` `{ id, subjectId 'A', text 'całki', createdAt clock }`; `listOpen('A')` zaczyna się od niego; listener wywołany |
| L2 | app | `add('A', '')`; `add` dla zarchiwizowanego i nieistniejącego przedmiotu | `textEmpty`; `subjectUnavailable`; `subjectUnavailable`; brak zapisu |
| L3 | app | `setTopicDone(id, true)`; drugi raz; `setTopicDone(id, false)`; brakujące id | `doneAt = clock`; bez zmiany; brak klucza `doneAt` i pozycja wraca do `listOpen`; odrzuca |
| L4 | app | `exportData` → `parseBackup` → `importData` na pustych repozytoriach | zagadnienia (z `doneAt`) identyczne; sesje bez zmian |
| X1 | ui | wybrany A; wpisanie „całki” + „Dodaj” | pozycja „całki” na górze listy, data „14.06.2026”; pole puste |
| X2 | ui | „Dodaj” z pustym polem | „Wpisz zagadnienie.”; brak zapisu |
| X3 | ui | zaznaczenie „całki” po X1 | pozycja znika; „Opanowane: całki” i „Cofnij”; klik „Cofnij” → pozycja wraca, komunikat znika |
| X4 | ui | zaznaczenie notatki z sesji „x”, potem „Cofnij” | „x” wraca; w historii sesji „Opanowane: x” odznaczone |
| X5 | ui | zagadnienie A „t”; zmiana przedmiotu na B | lista B bez „t” |
| X6 | ui | `repos.topics.save` rzuca przy „Dodaj” | „Nie udało się zapisać zmian.”; tekst zostaje w polu |

Zapytania w testach UI: `within(screen.getByRole('region', { name: 'Do powtórki' }))`; formularz przez `getByRole('form', { name: 'Nowe zagadnienie' })`; pole przez `getByLabelText('Nowe zagadnienie')`.

## Review Focus

- Migracja v1 → v2 nie gubi danych (S17 + ręcznie na danych sprzed T13); `blocking` zamyka połączenie.
- `replaceAll` atomowe dla trzech magazynów; import v1 czyści zagadnienia (kopia zastępuje wszystko).
- Zagadnienia nie wpływają na sesje i statystyki; `doneAt` usuwane jako klucz.
- `OpenTopic` jako unia: brak `as` / `!` przy `sessionId` i `topicId`.
