# T01 — Szkielet projektu

**Status:** proposed (czeka na akceptację stacku przez Dawida)

## Cel

Repo zawiera działający szkielet aplikacji web (Vite + React + TypeScript strict) z Vitest i ESLint oraz pustymi warstwami `domain/ storage/ app/ ui/`.

## Kontekst

- Stack i struktura katalogów: `PLAN.md` → „Stack”, „Architektura”.
- Zasady: `AGENTS.md` → „Zasady jakości”.

## Pliki

Utwórz:

- `package.json`, `package-lock.json`
- `tsconfig.json` (+ `tsconfig.node.json`, jeśli generuje go szablon Vite)
- `vite.config.ts` (konfiguracja Vitest w tym pliku)
- `eslint.config.js`, `.prettierrc`
- `.gitignore`
- `index.html`
- `src/main.tsx`, `src/ui/App.tsx`
- `src/domain/index.ts`, `src/storage/index.ts`, `src/app/index.ts` — puste moduły (`export {};`)
- `src/domain/smoke.test.ts` — jeden test sprawdzający, że Vitest działa

Pozostałe pliki repo (`AGENTS.md`, `PLAN.md`, `CLAUDE.md`, `.claude/`, `docs/`) pozostają bez zmian.

## Ograniczenia

- Punkt wyjścia: oficjalny szablon `npm create vite@latest -- --template react-ts`; aktualne stabilne wersje pakietów.
- `tsconfig`: `"strict": true`, `"noUncheckedIndexedAccess": true`.
- Zależności runtime: tylko `react`, `react-dom`. Biblioteki storage i dat dochodzą w T02/T03.
- `App.tsx` renderuje sam nagłówek „Study Tracker” — bez logiki i stylów z szablonu (usuń demo licznika i assety).
- Skrypty w `package.json`: `dev`, `build`, `test` (`vitest run`), `lint`, `typecheck` (`tsc -b` albo `tsc --noEmit`).

## Kryteria akceptacji

- [ ] `npm ci` kończy się bez błędów.
- [ ] `npm run typecheck` — 0 błędów.
- [ ] `npm run lint` — 0 błędów i 0 ostrzeżeń.
- [ ] `npm test` — 1 test, zielony.
- [ ] `npm run build` tworzy `dist/` bez błędów.
- [ ] `npm run dev` → strona pod adresem z konsoli pokazuje nagłówek „Study Tracker”.
- [ ] Istnieją katalogi `src/domain`, `src/storage`, `src/app`, `src/ui`.
- [ ] PR zawiera raport w formacie z `AGENTS.md`.
