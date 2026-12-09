# T11 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki K/S/E/U, ograniczenia, kryteria): [`T11-export-import.md`](T11-export-import.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–3 skillem `tdd`; kroki 4–5 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** sekcja „Dane” z eksportem i importem pliku JSON — od formatu kopii w `src/domain/` przez atomowe `replaceAll` w `src/storage/` i serwis w `src/app/` do widoku w `src/ui/`.
**Stack:** TypeScript, React 19, Vitest, React Testing Library, `user-event`, `jsdom`, `idb`, `fake-indexeddb`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od ID przypadku, np. `it('K4: rejects invalid records with invalidData', ...)`.
- Stałe testów `app/` i UI: `MIN`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`. Fabryka `setup()` jak w `src/app/goals.test.ts`.
- Dane E1: przedmioty przez `repos.subjects.save` (B z `archivedAt`), sesje przez `repos.sessions.save`; aktywna sesja bez `endedAt`, `startedAt = clock − 30 * MIN`.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t11-export-import`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — format kopii

**Pliki:** utwórz `src/domain/backup.ts`, `src/domain/backup.test.ts`; zmień `src/domain/index.ts`.
**Konsumuje:** `SUBJECT_NAME_MAX`, `WEEKLY_GOAL_MAX_MINUTES` (`./subject.ts`), `toDateKey` (`./time.ts`), typy `Subject`, `StudySession`.
**Produkuje:** `BACKUP_FORMAT`, `BACKUP_VERSION`, `Backup`, `BackupError`, `createBackup`, `parseBackup`, `backupFileName`.

- [ ] Testy K1–K7. K2 i K4: `it.each` z jednym przypadkiem na wiersz; K4 buduje plik z poprawnej kopii i psuje jedno pole.
- [ ] `npx vitest run src/domain/backup.test.ts` → FAIL.
- [ ] `backup.ts`:
  - `parseBackup` wg „Reguły `parseBackup`” w podanej kolejności; parsery rekordów `parseSubject(value: unknown): Subject | undefined` i `parseSession(value: unknown): StudySession | undefined` (prywatne) budują nowy obiekt tylko z polami modelu.
  - Kolor: wyrażenie `/^#[0-9a-f]{6}$/` jako stała modułu (`subject.ts` bez zmian).
- [ ] `index.ts`: dopisz `export * from './backup.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add backup format`

## Krok 2: storage — `replaceAll`

**Pliki:** zmień `src/storage/types.ts`, `src/storage/contract.ts`, `src/storage/memory.ts`, `src/storage/indexeddb.ts`.

- [ ] `types.ts`: dopisz `replaceAll` do `Repositories` (z komentarzem JSDoc: „Removes all subjects and sessions and saves the given ones atomically. On error, rejects and keeps previous data.”).
- [ ] `contract.ts`: testy S11–S13 w `runRepositoryContract` (obie implementacje). S13: sesja `{ ...session(), id: undefined as unknown as string }`; `await expect(repos.replaceAll(...)).rejects.toThrow()`; potem stan sprzed wywołania przez `list`/`listAll`.
- [ ] `npx vitest run src/storage` → FAIL (typecheck też czerwony, dopóki implementacje nie mają metody).
- [ ] `memory.ts` wg „Reguły `storage/`”.
- [ ] `indexeddb.ts`: `db.transaction(['subjects', 'sessions'], 'readwrite')`; w `try`: `clear` obu magazynów i `put` każdego rekordu (bez `await` między żądaniami), `await tx.done`; w `catch`: `try { tx.abort(); } catch { /* transakcja już zakończona */ }`, `await tx.done.catch(() => undefined)`, ponowne rzucenie błędu.
- [ ] `npx vitest run src/storage` → PASS (S1–S13 dla obu implementacji); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(storage): add atomic replaceAll`

## Krok 3: app — serwis kopii

**Pliki:** utwórz `src/app/backup.ts`, `src/app/backup.test.ts`; zmień `src/app/index.ts`.
**Konsumuje:** `createBackup`, `backupFileName`, `Backup`, `resolveTimeZone`.
**Produkuje:** `BackupService`, `createBackupService`, `AppServices.backup`.

- [ ] Testy E1–E4. E3: dwa zestawy `createMemoryRepositories()`; R2 z innym przedmiotem i sesją przed importem. E4: `vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('x'))`.
- [ ] `npx vitest run src/app/backup.test.ts` → FAIL.
- [ ] `backup.ts` wg „Reguły `app/`”.
- [ ] `index.ts`: `backup: createBackupService(deps)`; `AppServices.backup`; `export * from './backup.ts'`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add backup service`

## Krok 4: UI — `DataPage`

**Pliki:** utwórz `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`; zmień `src/ui/App.tsx`.

- [ ] `DataPage.test.tsx`: linia 1 `// @vitest-environment jsdom`; `afterEach(cleanup)` i `vi.restoreAllMocks()`.
  - U1: render całego `App` (helper `renderApp` jak w `src/ui/goals/WeeklyGoalsPage.test.tsx`).
  - U2–U7: helper `renderDataPage(seed?)` renderuje `<AppServicesContext value={services}><DataPage onImported={onImported} /></AppServicesContext>` z `onImported = vi.fn()`; zwraca `repos`, `services`, `onImported`, `user`.
  - U2: `vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')`, `vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})`, `vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.download); })`; sprawdź `createObjectURL.mock.calls[0][0]` (`instanceof Blob`, `type`), `clicked`, `revokeObjectURL` wywołane z `'blob:test'`, tekst statusu.
  - U3–U7: `await user.upload(within(region).getByLabelText('Importuj z pliku'), new File([text], 'kopia.json', { type: 'application/json' }))`; plik poprawny z `JSON.stringify(createBackup(...))`.
  - U7: `vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('x'))`.
- [ ] `npx vitest run src/ui/data` → FAIL.
- [ ] `DataPage.tsx`:
  - Stany: `busy`, `exportStatus`, `error` (tekst komunikatu albo `null`), `pending` (`Backup` albo `null`). `ref` do pola pliku; czyszczenie przez `input.value = ''` po „Anuluj”, po błędzie i po imporcie.
  - Komunikaty jako stałe modułu; mapa `BackupError → tekst` wg specyfikacji.
  - `onImported` domyślnie `() => window.location.reload()` (wartość domyślna parametru).
- [ ] `App.tsx`: `<DataPage />` po `<SubjectsPage />`.
- [ ] `npx vitest run src/ui` → PASS (dotychczasowe + U1–U7); `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add data export and import view`

## Krok 5: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] Sekcja i karta jak `.summary-section` / `.summary-card`; nowe klasy z prefiksem `data-`. Pole pliku jako widoczny przycisk-etykieta albo natywne pole na pełną szerokość na telefonie; panel potwierdzenia wyróżniony obramowaniem (istniejące zmienne), „Zastąp dane” jako przycisk ostrzegawczy jak usuwanie sesji.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/domain/types.ts src/domain/subject.ts src/domain/summary.ts src/app/summary.ts src/app/goals.ts src/ui/format.ts src/ui/subjects src/ui/summary src/ui/goals` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] `npm run build` ; `npm run preview` (desktop): sprawdzenie ręczne z kryteriów akceptacji (eksport → Clear site data → import → dane wróciły; plik tekstowy → błąd). Opisz wynik w raporcie.
- [ ] Commit: `feat(ui): style data view`
- [ ] Push gałęzi `t11-export-import` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista K1–K7, S11–S13, E1–E4, U1–U7 z nazwami testów.
