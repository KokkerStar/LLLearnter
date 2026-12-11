# T17 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki `T17-*`, ograniczenia, kryteria): [`T17-merge-import.md`](T17-merge-import.md). Kroki 1–2 skillem `tdd`; krok 3 skillami `vercel-react-best-practices` i `frontend-design`. Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** scalanie kopii — od czystej `mergeData` w `src/domain/merge.ts` przez `BackupService.previewMerge` / `mergeData` do przycisku „Scal z danymi” z podglądem w `DataPage`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T17-M5: skips incoming session overlapping a local one after subject join', ...)`.
- `mergeData` nie mutuje wejścia: nowe tablice, rekordy dodane jako kopie z nowym `subjectId` (`{ ...session, subjectId }`).
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t17-merge-import`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — `mergeData`

**Pliki:** utwórz `src/domain/merge.ts`, `src/domain/merge.test.ts`; zmień `src/domain/index.ts`.

- [ ] Helpery testu `subject(...)`, `session(...)`, `topic(...)` i stałe danych ze specyfikacji (L1, Ls1, Lt1, P1–P3).
- [ ] Testy T17-M1–M9 → `npx vitest run src/domain/merge.test.ts` → FAIL.
- [ ] Implementacja w kolejności reguł 1–4: mapa `incomingSubjectId → targetId`; `isNameTaken(p.name, localSubjects)` dla aktywnych z pliku; sesje z pliku posortowane kopią (`[...incoming.sessions].sort(...)`); nakładanie sprawdzane względem zakończonych sesji lokalnych i już dodanych tego samego `subjectId` (`a.startedAt < b.endedAt && b.startedAt < a.endedAt`); lokalna sesja aktywna nie blokuje dodania (pomijane są tylko sesje z pliku bez `endedAt`).
- [ ] `index.ts`: `export * from './merge.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): merge backup data into local data`

## Krok 2: app — `previewMerge`, `mergeData`

**Pliki:** zmień `src/app/backup.ts`, `src/app/backup.test.ts`.

- [ ] Testy T17-B1–B3 (B3: `vi.spyOn(repos, 'replaceAll').mockRejectedValue(...)`).
- [ ] `npx vitest run src/app/backup.test.ts` → FAIL.
- [ ] Wspólna funkcja w pliku `readAll(repos)` → `DataSet`; `previewMerge` zwraca `summary`; `mergeData` zapisuje `replaceAll({ subjects, sessions, topics })` i zwraca `summary`.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): preview and apply backup merge`

## Krok 3: UI — podgląd i „Scal z danymi”

**Pliki:** zmień `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`, `src/ui/styles.css`.

- [ ] Testy T17-U1–U5 (helper `renderDataPage` z pliku; U4: `vi.spyOn(services.backup, 'previewMerge')`, jeśli helper udostępnia `services`, inaczej `vi.spyOn(repos.topics, 'listAll').mockRejectedValue(...)` — opisz wybór w raporcie).
- [ ] `npx vitest run src/ui/data` → FAIL.
- [ ] Stan `mergePreview: { status: 'loading' } | { status: 'ready'; summary: MergeSummary } | { status: 'error' } | null`; ustawiany po poprawnym `parseBackup`, z sekwencją żądań (wynik dla poprzedniego pliku pomijany); czyszczony przy „Anuluj” i po imporcie.
- [ ] Linie podglądu wg reguł UI (pomijane pozycje 0 w „Pominie: …”); „Scal z danymi” widoczny tylko przy `ready`, `disabled` przy `busy`.
- [ ] `handleConfirmMerge` wzorem `handleConfirmImport`, komunikat błędu „Nie udało się scalić danych.”.
- [ ] Style: linie podglądu w `data-confirm` jak `data-confirm-summary`; przyciski zawijają się na 360 px bez poziomego przewijania.
- [ ] `npx vitest run src/ui` → PASS; `npm test` → PASS; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): merge backup from another device`

## Krok 4: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie wg kryteriów akceptacji (dwie przeglądarki, np. Chrome i Edge, `npm run preview`); wynik w raporcie.
- [ ] Push gałęzi `t17-merge-import`, PR do `main` z szablonu (raport + pakiet przekazania); w „Kryteria akceptacji” lista T17-M1–M9, T17-B1–B3, T17-U1–U5 z nazwami testów.
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
