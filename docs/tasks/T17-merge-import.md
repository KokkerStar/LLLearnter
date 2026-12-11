# T17 — Scalanie kopii z drugiego urządzenia

**Status:** done (PR #51, review Architekta 2026-12-11)

## Cel

Po wybraniu pliku kopii w sekcji „Dane” użytkownik może, obok „Zastąp dane” (T11), wybrać „Scal z danymi”: dane z pliku są dodawane do danych urządzenia, nic lokalnego nie jest zmieniane ani usuwane. Przed potwierdzeniem panel pokazuje, co scalenie doda, połączy i pominie. Ten sam plik scalony drugi raz nic nie dodaje.

## Kontekst

- Kopia i import z T11/T13: `src/domain/backup.ts` (`Backup`, `parseBackup`), `src/app/backup.ts` (`BackupService`), `src/ui/data/DataPage.tsx`; specyfikacje `docs/tasks/T11-export-import.md`, `docs/tasks/T13-subject-topics.md`.
- Reguły, których scalenie nie może złamać: `PLAN.md` → „Model danych” i „Przypadki brzegowe” (nazwa przedmiotu unikalna wśród aktywnych bez względu na wielkość liter — `isNameTaken` w `src/domain/subject.ts`; jedna aktywna sesja; brak nakładania sesji tego samego przedmiotu).
- Zapis atomowy: `Repositories.replaceAll` (T11/T13) — bez zmian w storage.
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T17.
- Skille: `tdd` (domena, `app/`), `vercel-react-best-practices` i `frontend-design` (widok). `find-skills`: bez nowej biblioteki, nie dotyczy.

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T17-merge-import.plan.md`](T17-merge-import.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run lint` przechodzi.

## Kontrakty

```ts
// src/domain/merge.ts
export type DataSet = { subjects: Subject[]; sessions: StudySession[]; topics: ReviewTopic[] };
export type MergeSummary = {
  added: { subjects: number; sessions: number; topics: number };
  joinedSubjects: number; // przedmioty z pliku połączone z lokalnym o tej samej nazwie
  skipped: { existing: number; overlapping: number; active: number };
};
export function mergeData(local: DataSet, incoming: DataSet): { data: DataSet; summary: MergeSummary };

// src/app/backup.ts — BackupService dostaje
previewMerge(backup: Backup): Promise<MergeSummary>; // bez zapisu
mergeData(backup: Backup): Promise<MergeSummary>;    // replaceAll(wynik.data)
```

Reguły `mergeData` (czysta funkcja; `data` = lokalne rekordy bez zmian + dodane):

1. **Przedmioty**, w kolejności z pliku:
   - `id` jest lokalnie → `skipped.existing`; `id` mapuje się na siebie.
   - aktywny w pliku i nazwa zajęta przez aktywny lokalny (`isNameTaken`) → nie dodajemy; `id` z pliku mapuje się na `id` lokalnego; `joinedSubjects`.
   - inaczej → dodany bez zmian (także zarchiwizowany).
2. **Sesje**, rosnąco po `startedAt`, z `subjectId` przemapowanym wg kroku 1:
   - `id` jest lokalnie → `skipped.existing`.
   - brak `endedAt` (aktywna) → `skipped.active`.
   - nakłada się (`[startedAt, endedAt)` ma część wspólną) z sesją tego samego przedmiotu: lokalną albo już dodaną → `skipped.overlapping`.
   - inaczej → dodana (z przemapowanym `subjectId`, pozostałe pola bez zmian).
3. **Zagadnienia**: `id` jest lokalnie → `skipped.existing`; inaczej dodane z przemapowanym `subjectId`.
4. Rekord lokalny zawsze wygrywa: pola lokalnych przedmiotów, sesji i zagadnień są niezmienione, także gdy w pliku ten sam `id` ma inne wartości.

Reguły `app/`:

- `previewMerge`: odczyt `subjects.list({ includeArchived: true })`, `sessions.listAll()`, `topics.listAll()` → `mergeData(...).summary`.
- `mergeData`: ten sam odczyt → `mergeData` → `repos.replaceAll(data)` → `summary`. Wynik liczony od nowa (nie z podglądu).

Reguły UI (`DataPage`):

- Po wybraniu poprawnego pliku panel potwierdzenia wywołuje `previewMerge` i pokazuje (obok dotychczasowego podsumowania kopii):
  - „Scalenie doda: przedmioty {a}, sesje {b}, zagadnienia {c}.”
  - gdy `joinedSubjects > 0`: „Połączy przedmioty o tej samej nazwie: {n}.”
  - gdy suma `skipped` > 0: „Pominie: już na urządzeniu {e}, nakładające się sesje {o}, trwające sesje {t}.” (tylko niezerowe pozycje).
  - dotychczasowe ostrzeżenie „Import zastąpi wszystkie dane na tym urządzeniu.” zostaje przy „Zastąp dane”.
- Przyciski w kolejności: „Scal z danymi” (`btn btn-primary`), „Zastąp dane” (`btn btn-danger`), „Anuluj”. „Scal z danymi” → `mergeData` → `onImported()` (przeładowanie jak w T11).
- Błąd `previewMerge` → panel bez linii podglądu i bez „Scal z danymi”, komunikat „Nie udało się przygotować scalenia.” (`role="alert"`); „Zastąp dane” działa dalej. Błąd `mergeData` → „Nie udało się scalić danych.” (`role="alert"`), bez `onImported`.
- Podgląd z 0 do dodania: „Scalenie doda: przedmioty 0, sesje 0, zagadnienia 0.”, przycisk dalej aktywny (wynik bez zmian danych).

Test ID: prefiks `T17-`.

## Pliki

Utwórz: `src/domain/merge.ts`, `src/domain/merge.test.ts`.

Zmień: `src/domain/index.ts`, `src/app/backup.ts`, `src/app/backup.test.ts`, `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności. Model danych, format `Backup` (v2), storage i `DB_VERSION` bez zmian.
- Istniejące testy T11/T13 (E1–E4, L4, U1–U7) zielone bez zmian.
- Testy `app/` i UI: `createMemoryRepositories()`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`.

## Kryteria akceptacji

- [ ] CI zielone na PR (`.github/workflows/ci.yml`, w tym `check:scope` dla gałęzi `t17-merge-import`).
- [ ] Każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop), dwie przeglądarki (dwa „urządzenia”) z przedmiotem „Matematyka” utworzonym osobno w każdej i różnymi sesjami: eksport z A → scalenie w B → w B jeden przedmiot „Matematyka” z sesjami z obu; ponowne scalenie tego samego pliku → podgląd „doda … 0” i dane bez zmian; „Zastąp dane” działa jak w T11. Wynik w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

Dane: lokalnie przedmiot L1 „Matematyka” (aktywny), sesja Ls1 L1 2026-06-10 10:00–11:00 UTC, zagadnienie Lt1 L1; w pliku przedmiot P1 „ matematyka ” (aktywny, inne `id`), P2 „Fizyka”, P3 „Chemia” (zarchiwizowany).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| T17-M1 | domain | `mergeData(local, pusty)`; `mergeData(pusty, plik)` | pierwszy: `data` = local, wszystkie liczniki 0; drugi: wszystko dodane, `subjectId` bez zmian |
| T17-M2 | domain | P1 vs L1 (nazwa po `trim`/wielkości liter równa); sesja P1 2026-06-11 10:00–11:00; zagadnienie P1 | P1 niedodany, `joinedSubjects` 1; sesja i zagadnienie dodane z `subjectId` = L1 |
| T17-M3 | domain | P3 zarchiwizowany „Matematyka” | dodany jako osobny przedmiot (zarchiwizowany) |
| T17-M4 | domain | w pliku przedmiot, sesja i zagadnienie z `id` lokalnych, ale innymi polami | `skipped.existing` 3; lokalne rekordy niezmienione |
| T17-M5 | domain | sesja P1 2026-06-10 10:30–11:30 (nakłada się na Ls1 po połączeniu); sesja P2 w tym samym czasie | pierwsza `skipped.overlapping`; druga dodana (inny przedmiot) |
| T17-M6 | domain | dwie sesje P2 w pliku nakładające się na siebie | pierwsza (wcześniejszy `startedAt`) dodana, druga `skipped.overlapping` |
| T17-M7 | domain | sesja P2 bez `endedAt`; lokalnie aktywna sesja L1 | `skipped.active` 1; lokalna aktywna bez zmian |
| T17-M8 | domain | sesja P2 kończy się dokładnie w chwili startu innej sesji P2 | obie dodane (przedziały półotwarte) |
| T17-M9 | domain | `mergeData(wynik.data, plik)` po pierwszym scaleniu (idempotencja) | `added` same 0; `data` równe wejściu |
| T17-B1 | app | `previewMerge(plik)` | podsumowanie jak M2; repozytoria bez zmian |
| T17-B2 | app | `mergeData(plik)`; potem `exportData` | podsumowanie jak `previewMerge`; eksport zawiera lokalne + dodane rekordy |
| T17-B3 | app | `repos.replaceAll` rzuca | `mergeData` odrzuca; dane bez zmian |
| T17-U1 | ui | wybór pliku z danymi M2 | „Scalenie doda: przedmioty 1, sesje 1, zagadnienia 1.”, „Połączy przedmioty o tej samej nazwie: 1.”; przyciski „Scal z danymi”, „Zastąp dane”, „Anuluj”; dane bez zmian |
| T17-U2 | ui | U1 → „Scal z danymi” | `onImported` raz; w repozytorium jeden przedmiot „Matematyka” i obie sesje |
| T17-U3 | ui | plik z M4 i M7 | „Pominie: już na urządzeniu 3, trwające sesje 1.” (bez pozycji 0) |
| T17-U4 | ui | `previewMerge` rzuca | „Nie udało się przygotować scalenia.”; brak „Scal z danymi”; „Zastąp dane” widoczny |
| T17-U5 | ui | `repos.replaceAll` rzuca przy „Scal z danymi” | „Nie udało się scalić danych.”; `onImported` niewywołane |

## Review Focus

- Po scaleniu niezmienniki modelu: jedna aktywna sesja, brak nakładania w przedmiocie, unikalne nazwy aktywnych przedmiotów.
- Rekordy lokalne nietknięte (M4); idempotencja (M9).
- Remapowanie `subjectId` dla sesji i zagadnień połączonego przedmiotu; brak „sierot” z `subjectId` spoza `data.subjects`.
- Jeden zapis `replaceAll` (atomowo); podgląd bez zapisu.
