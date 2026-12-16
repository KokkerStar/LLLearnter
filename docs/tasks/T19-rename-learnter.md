# T19 — Nazwa aplikacji „Learnter”

**Status:** done (PR #60, review Architekta 2026-12-16)

## Cel

Wszędzie, gdzie użytkownik widzi nazwę aplikacji, jest „Learnter”: tytuł karty i nagłówek strony, nazwa zainstalowanej PWA, nazwa pliku kopii i komunikaty importu. Identyfikatory techniczne (format kopii, baza IndexedDB, adres na GitHub Pages) zostają bez zmian, więc dane i stare kopie działają dalej.

## Kontekst

- Obecna nazwa: „LLLearnter” w manifeście (`vite.config.ts`, T08), w nazwie pliku i komunikatach kopii (T11); „Study Tracker” w `index.html` i nagłówku `src/ui/App.tsx` (T01).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersz T19 (zastępuje nazwę z decyzji T08 i nazwę pliku z decyzji T11).
- Skille: brak specjalnych; zmiana tekstów.

## Kroki

Jeden commit z kodem i testami; `npm test` zielony przed pushem.

## Kontrakty

Zmień na „Learnter” / `learnter`:

| Miejsce | Było | Będzie |
| ------- | ---- | ------ |
| `vite.config.ts` manifest `name`, `short_name` | `LLLearnter` | `Learnter` |
| `index.html` `<title>` | `Study Tracker` | `Learnter` |
| `index.html` (nowy) | — | `<meta name="apple-mobile-web-app-title" content="Learnter" />` (nazwa przy dodawaniu do ekranu iPhone'a) |
| `src/ui/App.tsx` nagłówek `h1` | `Study Tracker` | `Learnter` |
| `src/domain/backup.ts` `backupFileName` | `lllearnter-RRRR-MM-DD.json` | `learnter-RRRR-MM-DD.json` |
| `src/ui/data/DataPage.tsx` błędy `notJson`, `notBackup` | „To nie jest plik kopii LLLearnter.” | „To nie jest plik kopii Learnter.” |

Bez zmian (świadomie):

- `BACKUP_FORMAT = 'lllearnter-backup'` — identyfikator formatu w pliku; zmiana unieważniłaby wszystkie istniejące kopie. Pliki `lllearnter-*.json` importują się jak dotąd.
- `DEFAULT_DB_NAME = 'study-tracker'` (`src/storage/indexeddb.ts`) — zmiana nazwy bazy = utrata danych na urządzeniach.
- `package.json` `name`, `--base=/LLLearnter/` w `.github/workflows/deploy.yml`, adres `https://kokkerstar.github.io/LLLearnter/` i nazwa repozytorium — zależą od nazwy repo; zmiana to osobna decyzja Dawida (nowy adres = ponowna instalacja PWA na telefonie).
- Historyczne specyfikacje `docs/tasks/T01–T18` i wiersze „Decyzje” sprzed T19.

## Pliki

Zmień: `vite.config.ts`, `index.html`, `src/ui/App.tsx`, `src/domain/backup.ts`, `src/domain/backup.test.ts`, `src/app/backup.test.ts`, `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`.

## Ograniczenia

- Bez nowych zależności; poza tabelą „Kontrakty” kod bez zmian.
- Zmiana istniejących testów tylko w oczekiwanych tekstach: nazwa pliku `learnter-…json` (E1, E2, nazwa pliku w `domain/backup.test.ts`, U2) i komunikat „…kopii Learnter.” (U3).

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t19-rename-learnter`).
- [ ] `git grep -n "LLLearnter" -- src index.html vite.config.ts` — brak wyników; `git grep -n "Study Tracker" -- src index.html` — brak wyników.
- [ ] `git grep -n "lllearnter-backup" -- src/domain/backup.ts` — nadal jeden wynik (`BACKUP_FORMAT`).
- [ ] Test T19-1 (nowy, `src/domain/backup.test.ts`): kopia z `format: 'lllearnter-backup'` zapisana do pliku `lllearnter-2026-06-14.json` przez `createBackup` → `parseBackup` → `ok`.
- [ ] Ręcznie (`npm run build` ; `npm run preview`): tytuł karty i nagłówek „Learnter”; DevTools → Application → Manifest: `name`/`short_name` „Learnter”; eksport zapisuje `learnter-RRRR-MM-DD.json`; import starego pliku `lllearnter-….json` działa. Wynik w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

## Review Focus

- Brak zmiany `BACKUP_FORMAT`, nazwy bazy i `base`.
- Zainstalowana PWA: nowa nazwa po aktualizacji manifestu (Android/desktop); na iPhonie ikona na ekranie głównym zachowuje starą nazwę do ponownego dodania — opisać w raporcie, nie naprawiać kodem.
