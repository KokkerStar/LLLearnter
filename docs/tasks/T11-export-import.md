# T11 — Eksport i import danych (plik JSON)

**Status:** done (PR #34, review Architekta 2026-12-09; test na iPhonie Dawid 2026-12-10)

## Cel

Użytkownik zapisuje wszystkie dane (przedmioty i sesje) do pliku JSON i wczytuje taki plik na tym samym albo innym urządzeniu. Import, po potwierdzeniu, zastępuje wszystkie dane na urządzeniu; przy błędzie dane zostają bez zmian.

## Kontekst

- Model `Backup` i decyzje tego zadania: `PLAN.md` → „Model danych” i „Decyzje”, wiersze T11.
- Repozytoria i kontrakt S1–S10: `src/storage/types.ts`, `src/storage/contract.ts` (T03). Walidacja przedmiotu: `src/domain/subject.ts` (`SUBJECT_NAME_MAX`, `WEEKLY_GOAL_MAX_MINUTES`, format koloru).
- Wzorce UI: potwierdzenie w miejscu (bez `window.confirm`) jak usuwanie sesji w `src/ui/sessions/SessionsPage.tsx`; komunikaty `role="alert"` / `role="status"`.
- Biblioteki: żadnej; natywne `Blob`, `URL.createObjectURL`, `<a download>`, `<input type="file">`, `File.text()`. `find-skills`: skills.sh blokuje automatyczne wyszukiwanie z kontenera; zadanie nie wybiera biblioteki.
- Skille: `tdd` (domena, `storage/`, `app/`), `vercel-react-best-practices` i `frontend-design` (widok).

## Kroki

Plan wdrożenia krok po kroku (cykle TDD, komendy, commity): [`T11-export-import.plan.md`](T11-export-import.plan.md). Każdy krok kończy się, gdy jego testy są zielone, a `npm run typecheck` i `npm run lint` przechodzą.

## Kontrakty

```ts
// src/domain/backup.ts — czyste funkcje
export const BACKUP_FORMAT = 'lllearnter-backup';
export const BACKUP_VERSION = 1;
export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  subjects: Subject[];
  sessions: StudySession[];
};
export type BackupError = 'notJson' | 'notBackup' | 'unsupportedVersion' | 'invalidData';
export function createBackup(subjects: Subject[], sessions: StudySession[], exportedAt: number): Backup;
export function parseBackup(text: string): { ok: true; backup: Backup } | { ok: false; error: BackupError };
export function backupFileName(exportedAt: number, timeZone: string): string; // `lllearnter-${toDateKey(exportedAt, timeZone)}.json`

// src/storage/types.ts — dopisz do Repositories
replaceAll(data: { subjects: Subject[]; sessions: StudySession[] }): Promise<void>;
// usuwa wszystkie przedmioty i sesje, zapisuje podane; wszystko albo nic

// src/app/backup.ts
export type BackupService = {
  exportData(): Promise<{ fileName: string; json: string }>;
  importData(backup: Backup): Promise<void>;
};
export function createBackupService(deps: AppDeps): BackupService;

// src/app/index.ts
export type AppServices = { subjects; timer; sessions; activity; summary; goals; backup: BackupService; now };
```

Reguły `parseBackup` (kolejność sprawdzeń):

1. `JSON.parse` rzuca → `notJson`.
2. Wynik nie jest obiektem albo `format !== BACKUP_FORMAT` albo `version` nie jest liczbą całkowitą ≥ 1 → `notBackup`.
3. `version > BACKUP_VERSION` → `unsupportedVersion`.
4. Którakolwiek reguła danych niespełniona → `invalidData` (cały plik odrzucony):
   - `exportedAt` skończona liczba; `subjects` i `sessions` to tablice;
   - przedmiot: `id` niepusty string; `name` string, po `trim()` długość 1…`SUBJECT_NAME_MAX`; `color` pasuje do `/^#[0-9a-f]{6}$/`; `weeklyGoalMinutes` brak albo liczba całkowita 1…`WEEKLY_GOAL_MAX_MINUTES`; `createdAt` skończona liczba; `archivedAt` brak albo skończona liczba;
   - sesja: `id` niepusty string; `subjectId` niepusty string (może wskazywać nieistniejący przedmiot); `startedAt` skończona liczba; `endedAt` brak albo skończona liczba ≥ `startedAt`; `pausedMs` skończona liczba ≥ 0; `pausedAt` brak albo skończona liczba; `source` `'timer'` albo `'manual'`; `note` brak albo string;
   - `id` unikalne w obrębie przedmiotów i w obrębie sesji; najwyżej jedna sesja bez `endedAt`.
5. Wynik zawiera tylko pola z modelu (nieznane pola pominięte; pole opcjonalne obecne tylko, gdy jest w pliku).

Reguły `storage/`:

- IndexedDB: jedna transakcja `readwrite` na `subjects` i `sessions`: `clear` obu, `put` każdego rekordu, `await tx.done`. Przy błędzie (także synchronicznym wyjątku `put`) `tx.abort()` i odrzucenie obietnicy; dane sprzed wywołania zostają. Prototyp: wyjątek `put` bez `abort` zostawia częściowy zapis.
- Pamięć: najpierw kopie rekordów (`structuredClone`) i sprawdzenie, że każdy ma niepusty `id` typu string (inaczej wyjątek przed zmianą stanu); potem `clear()` obu map i wpisanie kopii.

Reguły `app/`:

- `exportData`: `repos.subjects.list({ includeArchived: true })`, `repos.sessions.listAll()` (także aktywna sesja); `exportedAt = deps.now()`; `json = JSON.stringify(createBackup(...), null, 2)`; `fileName = backupFileName(exportedAt, resolveTimeZone(deps))`.
- `importData`: `repos.replaceAll({ subjects: backup.subjects, sessions: backup.sessions })`; błąd przekazany dalej.

Reguły UI (`src/ui/data/DataPage.tsx`):

- `App` renderuje `<DataPage />` jako ostatnią sekcję, po `<SubjectsPage />`. Prop `onImported?: () => void`, domyślnie `() => window.location.reload()` (wszystkie widoki i timer wczytują dane od nowa).
- Sekcja `aria-labelledby` z nagłówkiem „Dane”. Tekst: „Dane są zapisane tylko na tym urządzeniu. Eksport tworzy plik kopii, który możesz wczytać tutaj albo na innym urządzeniu.”
- Przycisk „Eksportuj dane”: `backup.exportData()` → `Blob([json], { type: 'application/json' })` → `URL.createObjectURL` → tymczasowy `<a>` z `download = fileName`, `click()`, `URL.revokeObjectURL`. Potem `role="status"`: „Zapisano plik {fileName}.” Błąd → `role="alert"`: „Nie udało się wyeksportować danych.”
- Pole pliku z etykietą „Importuj z pliku”, `accept=".json,application/json"`. Po wyborze: `file.text()` → `parseBackup`. Błędy (`role="alert"`):
  - `notJson`, `notBackup` → „To nie jest plik kopii LLLearnter.”
  - `unsupportedVersion` → „Plik pochodzi z nowszej wersji aplikacji.”
  - `invalidData` → „Plik kopii jest uszkodzony.”
- Poprawny plik → panel potwierdzenia: „Kopia z {formatDateTime(exportedAt)}. Przedmioty: {n}, sesje: {m}.”, „Import zastąpi wszystkie dane na tym urządzeniu.” oraz przyciski „Zastąp dane” i „Anuluj”. Do potwierdzenia dane bez zmian.
- „Anuluj” → panel znika, pole pliku wyczyszczone. „Zastąp dane” → `backup.importData(backup)` → `onImported()`. Błąd → `role="alert"`: „Nie udało się zaimportować danych. Dane na urządzeniu są bez zmian.”
- W trakcie eksportu i importu przyciski `disabled`.

## Pliki

Utwórz:

- `src/domain/backup.ts`, `src/domain/backup.test.ts`
- `src/app/backup.ts`, `src/app/backup.test.ts`
- `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`

Zmień:

- `src/storage/types.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`, `src/storage/contract.ts`
- `src/domain/index.ts`, `src/app/index.ts`
- `src/ui/App.tsx`, `src/ui/styles.css`

## Ograniczenia

- Bez nowych zależności.
- `DB_VERSION` bez zmian (nowa metoda, nie nowy schemat).
- Bez zmian: `src/main.tsx`, `vite.config.ts`, `src/domain/types.ts`, `src/domain/subject.ts`, `src/domain/summary.ts`, `src/app/summary.ts`, `src/app/goals.ts`, `src/ui/format.ts`, `src/ui/subjects/`, `src/ui/summary/`, `src/ui/goals/`.
- Testy `app/` i UI: `timeZone: () => 'Europe/Warsaw'`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `createMemoryRepositories()`, `newId` z licznika. UI: `URL.createObjectURL` / `revokeObjectURL` i `HTMLAnchorElement.prototype.click` przez `vi.spyOn`/`vi.stubGlobal`; plik przez `user.upload` z `new File([...], 'kopia.json', { type: 'application/json' })`.
- Istniejące testy zielone bez zmian.

## Kryteria akceptacji

- [ ] `npm test` zielony; każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] `npm test` zielony także z `$env:TZ='America/Los_Angeles'` i `$env:TZ='Pacific/Kiritimati'` (po teście `Remove-Item Env:TZ`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` — brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain/types.ts src/domain/subject.ts src/domain/summary.ts src/app/summary.ts src/app/goals.ts src/ui/format.ts src/ui/subjects src/ui/summary src/ui/goals` — brak zmian.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, desktop): eksport zapisuje plik `lllearnter-RRRR-MM-DD.json`; wyczyszczenie danych strony (DevTools → Application → Clear site data), import tego pliku → po przeładowaniu te same przedmioty, sesje, heatmapa i podsumowania; import pliku tekstowego → komunikat błędu, dane bez zmian. Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.
- [ ] Po merge (Dawid, iPhone + Safari, aplikacja z ekranu głównego): na telefonie z `https://kokkerstar.github.io/LLLearnter/` eksport zapisuje plik, import pliku z komputera zastępuje dane.

Dane E1/U2: przedmioty A „Matematyka” (cel 120) i B „Fizyka” zarchiwizowany; sesje: zakończona A (`note: 'rozdział 3'`), zakończona B, aktywna A od `clock − 30 min`.

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| K1 | domain | `parseBackup(JSON.stringify(createBackup(dane E1, clock)))` | `ok`, `backup` równy wejściu (pola opcjonalne zachowane) |
| K2 | domain | `'nie json'`; `'null'`, `'[]'`, `{ format: 'x', version: 1 }`, `{ format, version: '1' }` | `notJson`; każdy `notBackup` |
| K3 | domain | poprawny plik z `version: 2` | `unsupportedVersion` |
| K4 | domain | po jednym błędzie: kolor `'#GGGGGG'`; `weeklyGoalMinutes: 0`; pusta nazwa; `endedAt < startedAt`; `source: 'x'`; `pausedMs: -1`; powtórzone `id` sesji; dwie sesje bez `endedAt`; `subjects: {}` | każdy `invalidData` |
| K5 | domain | przedmiot i sesja z dodatkowym polem `foo` | `ok`, wynik bez `foo` |
| K6 | domain | `subjects: []`, `sessions: []` | `ok` |
| K7 | domain | `backupFileName(Date.UTC(2026, 5, 14, 22, 30), 'Europe/Warsaw')`; to samo z `'America/Los_Angeles'` | `'lllearnter-2026-06-15.json'`; `'lllearnter-2026-06-14.json'` |
| S11 | storage | dane: przedmiot X i sesja aktywna; `replaceAll({ subjects: [Y], sessions: [s2 zakończona] })` | `list({ includeArchived: true })` = `[Y]`; `listAll()` = `[s2]`; `getActive()` = `undefined` |
| S12 | storage | `replaceAll({ subjects: [], sessions: [] })` na niepustej bazie | wszystkie listy puste |
| S13 | storage | `replaceAll` z sesją bez `id` | obietnica odrzucona; dane sprzed wywołania bez zmian |
| E1 | app | dane E1; `exportData()` | `fileName` `'lllearnter-2026-06-14.json'`; `JSON.parse(json)` równe `createBackup(subjects z archiwum, sessions z aktywną, clock)` |
| E2 | app | pusta baza; `exportData()` | `subjects: []`, `sessions: []` |
| E3 | app | eksport z repozytoriów R1 → `parseBackup` → `importData` w R2 (z innymi danymi) | R2 zawiera dokładnie dane R1 |
| E4 | app | `repos.replaceAll` rzuca (`mockRejectedValue`) | `importData` odrzuca obietnicę |
| U1 | ui | render `App` | region „Dane”: przycisk „Eksportuj dane”, pole „Importuj z pliku” |
| U2 | ui | dane E1, klik „Eksportuj dane” | `createObjectURL` z `Blob` typu `application/json`; kliknięty link z `download` `'lllearnter-2026-06-14.json'`; „Zapisano plik lllearnter-2026-06-14.json.” |
| U3 | ui | plik `'abc'`; poprawny z `version: 2`; poprawny z kolorem `'#GGGGGG'` | trzy komunikaty błędu wg reguł; dane bez zmian |
| U4 | ui | poprawny plik (2 przedmioty, 3 sesje) | „Przedmioty: 2, sesje: 3.”, „Import zastąpi wszystkie dane na tym urządzeniu.”; repozytoria bez zmian |
| U5 | ui | U4, potem „Anuluj” | panel znika; dane bez zmian; `onImported` niewywołane |
| U6 | ui | U4, potem „Zastąp dane” | repozytoria = dane z pliku; `onImported` wywołane raz |
| U7 | ui | U4 z `repos.replaceAll` odrzucającym; „Zastąp dane” | „Nie udało się zaimportować danych. Dane na urządzeniu są bez zmian.”; `onImported` niewywołane |

Testy UI: `within(screen.getByRole('region', { name: 'Dane' }))`; U4–U7 renderują `DataPage` z `onImported = vi.fn()` w `AppServicesContext`.

## Review Focus

- Wszystko albo nic: walidacja całego pliku przed zapisem; `abort` transakcji przy każdym błędzie zapisu.
- Eksport obejmuje zarchiwizowane przedmioty i aktywną sesję; round-trip bez utraty pól opcjonalnych.
- Nazwa pliku z dnia lokalnego przez `resolveTimeZone`.
- Brak trwałych `blob:` URL (`revokeObjectURL`), brak `window.confirm`.
