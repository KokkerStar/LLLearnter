# T01 — Środowisko Node i szkielet projektu

**Status:** approved (wiąże po merge PR z tą specyfikacją)

## Cel

Na maszynie Budowniczego działa Node.js 26 LTS, a repo zawiera działający szkielet responsywnej aplikacji web (Vite + React + TypeScript strict) z Vitest i ESLint oraz pustymi warstwami `domain/ storage/ app/ ui/`.

## Kontekst

- Stack, wersja Node, struktura katalogów: `PLAN.md` → „Stack”, „Architektura”.
- Zasady: `AGENTS.md` → „Zasady jakości”, „Skille”.
- Stan wyjściowy: na maszynie Budowniczego brak `node` i `npx` w `PATH`.

## Kroki

### Krok 0 — Node.js przez fnm

1. Zainstaluj `fnm` (menedżer wersji Node, czyta `.nvmrc`):
   - macOS: `brew install fnm`
   - Windows: `winget install Schniz.fnm`
   - Linux: `curl -fsSL https://fnm.vercel.app/install | bash`
2. Dodaj inicjalizację do profilu powłoki według `fnm --help` / README fnm (sekcja „Shell setup”, z `--use-on-cd`) i otwórz nowy terminal.
3. W katalogu repo: `fnm install 26 && fnm use 26`.

Krok 0 skończony, gdy w **nowym** terminalu w katalogu repo: `node -v` → `v26.x.x`, `npm -v` i `npx -v` zwracają numer wersji. Wynik tych trzech komend wklej do raportu.

### Krok 1 — szkielet

Punkt wyjścia: `npm create vite@latest` z szablonem `react-ts` (wygeneruj do katalogu tymczasowego i przenieś pliki do repo, zachowując istniejące pliki repo bez zmian).

## Pliki

Utwórz:

- `.nvmrc` — zawartość `26`
- `package.json` (z `"engines": { "node": ">=26" }`), `package-lock.json`
- `tsconfig.json` (+ pliki `tsconfig.*.json`, które generuje szablon)
- `vite.config.ts` (konfiguracja Vitest w tym pliku)
- `eslint.config.js`, `.prettierrc`
- `.gitignore`
- `index.html` (z `<meta name="viewport" content="width=device-width, initial-scale=1">`)
- `src/main.tsx`, `src/ui/App.tsx`
- `src/domain/index.ts`, `src/storage/index.ts`, `src/app/index.ts` — puste moduły (`export {};`)
- `src/domain/smoke.test.ts` — jeden test sprawdzający, że Vitest działa

Pozostałe pliki repo (`AGENTS.md`, `PLAN.md`, `CLAUDE.md`, `.claude/`, `docs/`) pozostają bez zmian.

## Ograniczenia

- Aktualne stabilne wersje pakietów.
- `tsconfig`: `"strict": true`, `"noUncheckedIndexedAccess": true`.
- Zależności runtime: tylko `react`, `react-dom`. Biblioteki storage i dat dochodzą w T02/T03.
- `App.tsx` renderuje sam nagłówek „Study Tracker”; demo licznika, assety i style szablonu usunięte.
- Skrypty w `package.json`: `dev`, `build`, `test` (`vitest run`), `lint`, `typecheck` (`tsc -b` albo `tsc --noEmit`).

## Kryteria akceptacji

- [ ] Krok 0: `node -v` → `v26.x.x`; `npm -v`, `npx -v` działają (wynik w raporcie).
- [ ] `.nvmrc` zawiera `26`.
- [ ] `npm ci` kończy się bez błędów.
- [ ] `npm run typecheck` — 0 błędów.
- [ ] `npm run lint` — 0 błędów i 0 ostrzeżeń.
- [ ] `npm test` — 1 test, zielony.
- [ ] `npm run build` tworzy `dist/` bez błędów.
- [ ] `npm run dev` → strona pokazuje nagłówek „Study Tracker”; przy szerokości 375 px brak poziomego przewijania.
- [ ] Istnieją katalogi `src/domain`, `src/storage`, `src/app`, `src/ui`.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.
