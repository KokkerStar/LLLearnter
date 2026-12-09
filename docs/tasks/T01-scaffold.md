# T01 — Środowisko Node i szkielet projektu

**Status:** done (gałąź `t01-scaffold`, review Architekta 2026-12-09)

## Cel

Na maszynie Budowniczego działa Node.js 26 LTS, a repo zawiera działający szkielet responsywnej aplikacji web (Vite + React + TypeScript strict) z Vitest i ESLint oraz pustymi warstwami `domain/ storage/ app/ ui/`.

## Kontekst

- Stack, wersja Node, struktura katalogów: `PLAN.md` → „Stack”, „Architektura”.
- Zasady: `AGENTS.md` → „Zasady jakości”, „Skille”.
- Środowisko Budowniczego: Windows, PowerShell 5.1. Komendy poniżej są w składni PowerShell 5.1 (separator `;`, jedna komenda na linię).

## Kroki

### Krok 0 — Node.js przez fnm (Windows, PowerShell 5.1)

1. `winget install Schniz.fnm`, potem otwórz nowe okno PowerShell.
2. Zezwól na skrypty użytkownika (profil i shim `npm.ps1`): `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
3. Utwórz profil, jeśli go brak: `if (!(Test-Path $PROFILE)) { New-Item -ItemType File -Path $PROFILE -Force }`.
4. Dopisz do profilu: `Add-Content $PROFILE 'fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression'`. Otwórz nowe okno PowerShell.
5. W katalogu repo: `fnm install 26`, potem `fnm use 26`.

Krok 0 skończony, gdy w **nowym** oknie PowerShell w katalogu repo: `node -v` → `v26.x.x`, `npm -v` i `npx -v` zwracają numer wersji. Wynik tych trzech komend wklej do raportu.

### Krok 1 — szkielet

1. Ustaw końce linii przed utworzeniem plików: `git config core.autocrlf false` (w repo) i dodaj `.gitattributes` (niżej).
2. Wygeneruj szablon do katalogu tymczasowego poza repo: `npm create vite@latest st-tmp -- --template react-ts`, przenieś pliki do repo; istniejące pliki repo zostają bez zmian.
3. Pliki tekstowe twórz edytorem albo `Set-Content -Encoding ascii` (np. `Set-Content -Encoding ascii .nvmrc '26'`). Przekierowanie `>` w PowerShell 5.1 zapisuje UTF-16, którego narzędzia Node nie czytają poprawnie.

## Pliki

Utwórz:

- `.nvmrc` — zawartość `26` (ASCII)
- `.gitattributes` — `* text=auto eol=lf`
- `package.json` (z `"engines": { "node": ">=26" }`), `package-lock.json`
- `tsconfig.json` (+ pliki `tsconfig.*.json`, które generuje szablon)
- `vite.config.ts` (konfiguracja Vitest w tym pliku)
- `eslint.config.js`, `.prettierrc` (z `"endOfLine": "lf"`)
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
- [ ] `.nvmrc` zawiera `26`; `Get-Content .nvmrc -Encoding Byte` → `50 54` (+ ewentualnie `13 10`).
- [ ] `git ls-files --eol` → wszystkie pliki tekstowe `i/lf`.
- [ ] `npm ci` kończy się bez błędów.
- [ ] `npm run typecheck` — 0 błędów.
- [ ] `npm run lint` — 0 błędów i 0 ostrzeżeń.
- [ ] `npm test` — 1 test, zielony.
- [ ] `npm run build` tworzy `dist/` bez błędów.
- [ ] `npm run dev` → strona pokazuje nagłówek „Study Tracker”; przy szerokości 375 px brak poziomego przewijania.
- [ ] Istnieją katalogi `src/domain`, `src/storage`, `src/app`, `src/ui`.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.
