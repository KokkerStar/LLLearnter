# T14 — Edycja i usuwanie własnych zagadnień

**Status:** done (PR #44, review Architekta 2026-12-10)

## Cel

W liście „Do powtórki” (panel timera) każde własne zagadnienie (`kind: 'subject'`, T13) ma przyciski „Edytuj” i „Usuń”. Edycja zmienia treść w miejscu; usunięcie znika od razu i można je cofnąć przyciskiem „Cofnij”. Notatki z sesji, sesje i statystyki się nie zmieniają.

## Kontekst

- Lista i serwis z T12/T13: `src/domain/topics.ts` (`normalizeTopicText`, `openTopics`), `src/app/topics.ts` (`TopicService`), `src/ui/topics/OpenTopics.tsx`; specyfikacja `docs/tasks/T13-subject-topics.md` (reguły UI, „Cofnij”, komunikaty błędów).
- Storage: `src/storage/types.ts` (`TopicRepository`, wzór `SessionRepository.delete`), `memory.ts`, `indexeddb.ts`, testy kontraktowe `contract.ts` (S1–S16).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T14.
- Skille: `tdd` (storage, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). `find-skills`: bez nowej biblioteki, nie dotyczy.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T14-edit-topics.plan.md`](T14-edit-topics.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run lint` przechodzi.

## Kontrakty

```ts
// src/storage/types.ts — TopicRepository dostaje
/** Deletes a topic by id. Succeeds without error if id does not exist. */
delete(id: string): Promise<void>;

// src/app/topics.ts
export type UpdateTopicResult =
  { ok: true; topic: ReviewTopic } | { ok: false; error: TopicTextError };

// TopicService dostaje
updateText(topicId: string, text: string): Promise<UpdateTopicResult>;
remove(topicId: string): Promise<ReviewTopic>; // zwraca usunięte zagadnienie
restore(topic: ReviewTopic): Promise<void>;
```

Reguły storage:

- `delete` w pamięci i IndexedDB; brak id → sukces bez zmian. `DB_VERSION` bez zmian (2).

Reguły `app/topics.ts`:

- `updateText`: brak zagadnienia → `throw Error`; tekst przez `normalizeTopicText` (błąd → wynik `ok: false`, brak zapisu); tekst równy obecnemu → `ok: true` bez zapisu i bez `emit`; inaczej zapis `{ ...current, text }` (`id`, `subjectId`, `createdAt`, `doneAt` bez zmian), `events.emit()`.
- `remove`: brak zagadnienia → `throw Error`; `repos.topics.delete(id)`, `events.emit()`, zwraca zagadnienie sprzed usunięcia.
- `restore`: `repos.topics.save(topic)` bez zmian pól, `events.emit()`.

Reguły UI (`OpenTopics`):

- Pozycja `kind: 'subject'`: obok daty przyciski „Edytuj” i „Usuń” z `aria-label` `Edytuj: {note}` i `Usuń: {note}`. Pozycja `kind: 'session'` bez tych przycisków (notatkę sesji zmienia się w historii sesji, T12).
- „Edytuj” zamienia pozycję w formularz `<form aria-label="Edycja zagadnienia">`: pole z etykietą „Treść zagadnienia” (wypełnione obecnym tekstem, `maxLength` 200, fokus), przyciski „Zapisz” (także Enter) i „Anuluj” (także Escape). Edytowana jest najwyżej jedna pozycja; „Edytuj” innej pozycji i zmiana przedmiotu porzucają bieżącą edycję bez zapisu.
- „Zapisz”: sukces → pozycja wraca do widoku z nowym tekstem. `textEmpty` → „Wpisz zagadnienie.”; `textTooLong` → „Zagadnienie może mieć najwyżej 200 znaków.”; wyjątek → „Nie udało się zapisać zmian.”; przy błędzie formularz zostaje z wpisanym tekstem (`role="alert"` w formularzu).
- „Usuń” bez okna potwierdzenia: pozycja znika; `role="status"` „Usunięto: {note}” i przycisk „Cofnij” → `restore(topic)`. Wyjątek przy usuwaniu lub przywracaniu → „Nie udało się zapisać zmian.”.
- Komunikat „Usunięto” i „Opanowane” (T13) to jedno miejsce: widoczny jest ostatni. Komunikat znika po cofnięciu, kolejnym zaznaczeniu, usunięciu, dodaniu lub zmianie przedmiotu.
- Na 360 px bez poziomego przewijania; przyciski mieszczą się w pozycji (zawijanie wiersza dozwolone).

## Pliki

Zmień:

- `src/storage/types.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`, `src/storage/contract.ts`
- `src/app/topics.ts`, `src/app/topics.test.ts`
- `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności. Typy domeny, `src/domain/`, kopia (`backup`) i schemat IndexedDB bez zmian.
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/domain/`, `src/app/sessions.ts`, `src/app/timer.ts`, `src/app/backup.ts`, `src/ui/timer/`, `src/ui/sessions/`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/goals/`, `src/ui/data/`.
- Istniejące testy zielone bez zmian.
- Testy `app/` i UI: `timeZone` jawnie (`() => 'Europe/Warsaw'`), `clock = Date.UTC(2026, 5, 14, 12, 0)`, `createMemoryRepositories()`, `newId` z licznika.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID; S18 przechodzi dla pamięci i IndexedDB.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain src/app/sessions.ts src/app/timer.ts src/app/backup.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/data` — brak zmian.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop): edycja zagadnienia → nowy tekst po przeładowaniu; usunięcie → „Cofnij” → wraca z tą samą datą; usunięcie bez cofnięcia → brak po przeładowaniu; notatka z sesji bez przycisków; brak poziomego przewijania. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane: przedmioty A „Matematyka”, B „Fizyka”; zagadnienie A „całki” (`createdAt` 2026-06-11 08:00 UTC); sesja A z notatką „x” jak w T13.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| S18 | storage | `topics.save` dwóch zagadnień; `delete` jednego; `delete('missing')` | `listAll` = [drugie]; `get` usuniętego → `undefined`; `delete('missing')` bez błędu |
| I1 | app | `updateText(id, '  pochodne ')` | `ok`, `topic.text` „pochodne”; `id`, `subjectId`, `createdAt` bez zmian; `listOpen('A')` pokazuje „pochodne”; listener wywołany |
| I2 | app | `updateText(id, '')`; 201 znaków; `'całki'` (bez zmiany); brakujące id | `textEmpty`; `textTooLong`; `ok` bez zapisu i bez listenera; odrzuca |
| I3 | app | `updateText` zagadnienia z `doneAt` | `doneAt` zachowane |
| I4 | app | `remove(id)` → `restore(wynik)`; `remove('missing')` | po `remove` brak w `listOpen` i `get` → `undefined`, listener; po `restore` pozycja identyczna jak przed usunięciem; `remove('missing')` odrzuca |
| Y1 | ui | „Edytuj: całki” | formularz „Edycja zagadnienia”, pole „Treść zagadnienia” = „całki” z fokusem |
| Y2 | ui | Y1, wpisanie „pochodne” + Enter | pozycja „pochodne”, bez formularza; w repozytorium tekst „pochodne” |
| Y3 | ui | Y1, wyczyszczenie pola + „Zapisz”; potem Escape | „Wpisz zagadnienie.”, formularz zostaje; po Escape pozycja „całki”, brak zapisu |
| Y4 | ui | „Usuń: całki”, potem „Cofnij” | pozycja znika, „Usunięto: całki” i „Cofnij”; po „Cofnij” pozycja wraca z datą „11.06.2026”, komunikat znika |
| Y5 | ui | pozycja z sesji „x” | brak przycisków „Edytuj: x” i „Usuń: x” |
| Y6 | ui | `repos.topics.save` rzuca przy „Zapisz”; `repos.topics.delete` rzuca przy „Usuń” | „Nie udało się zapisać zmian.”; tekst zostaje w polu; pozycja zostaje na liście |

Zapytania w testach UI: `within(screen.getByRole('region', { name: 'Do powtórki' }))`; przyciski przez `getByRole('button', { name: 'Edytuj: całki' })`; formularz przez `getByRole('form', { name: 'Edycja zagadnienia' })`; pole przez `getByLabelText('Treść zagadnienia')`.

## Review Focus

- `restore` przywraca identyczny obiekt (to samo `id`, `createdAt`, brak klucza `doneAt` gdy go nie było).
- Jeden stan komunikatu „Cofnij” dla „Opanowane” i „Usunięto”: brak wyścigu przy szybkim usunięciu dwóch pozycji.
- Edycja nie gubi wpisanego tekstu przy błędzie; przełączenie przedmiotu zamyka edycję.
- Układ pozycji na 360 px z trzema elementami (data, „Edytuj”, „Usuń”).
