# T08 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, ograniczenia, kryteria): [`T08-pwa.md`](T08-pwa.md). Zadanie konfiguracyjne: bez nowych testów jednostkowych; każdy krok kończy się komendą kontrolną. Kroki odhaczaj w raporcie.

**Cel:** manifest, ikony i service worker w buildzie — instalacja w Chrome/Edge i działanie offline po pierwszym wczytaniu.
**Stack:** Vite 7, `vite-plugin-pwa` 2.x (`generateSW`, Workbox).
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Konfiguracja dokładnie jak w „Kontrakty” specyfikacji.
- `src/` i `public/` bez zmian (ikony już są w `public/icons/`).
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź i punkt wyjścia

- [ ] `git switch main` ; `git pull` ; `git switch -c t08-pwa`
- [ ] `Test-Path public/icons/icon-192.png` → `True` (ikony z PR specyfikacji są na `main`).
- [ ] `npm ci` ; `npm test` → liczba testów zapisana w raporcie.
- [ ] `(Get-ChildItem node_modules -Recurse -Filter *.node).FullName` → lista zapisana w raporcie jako punkt odniesienia.

## Krok 1: zależność

**Pliki:** `package.json`, `package-lock.json`.

- [ ] `npm install -D vite-plugin-pwa@^2.0.0`
- [ ] `npm ls rollup` → każde wystąpienie jako `rollup@npm:@rollup/wasm-node@…`.
- [ ] `(Get-ChildItem node_modules -Recurse -Filter *.node).FullName` → ta sama lista co w kroku 0.
- [ ] `npm test` ; `npm run typecheck` ; `npm run lint` → zielone / 0 błędów.
- [ ] Commit: `build: add vite-plugin-pwa`

## Krok 2: konfiguracja wtyczki

**Pliki:** `vite.config.ts`.

- [ ] Import `import { VitePWA } from 'vite-plugin-pwa';`; `VitePWA({...})` z „Kontrakty” dopisane do `plugins` po `react()`. Sekcja `test` bez zmian.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] `npm run build` → w wyjściu `PWA v2` i `mode      generateSW`.
- [ ] `Test-Path dist/sw.js` ; `Test-Path dist/manifest.webmanifest` → `True` ×2.
- [ ] `(Get-Content dist/manifest.webmanifest -Raw | ConvertFrom-Json).icons.Count` → `3`.
- [ ] Commit: `feat(pwa): add web manifest and service worker`

## Krok 3: `index.html`

**Pliki:** `index.html`.

- [ ] Trzy znaczniki z „Kontrakty” w `<head>`, po `<meta name="viewport" …>`.
- [ ] `npm run build` ; `Select-String -Path dist/index.html -Pattern 'rel="manifest"','registerSW.js','apple-touch-icon','theme-color'` → 4 trafienia.
- [ ] Commit: `feat(pwa): add theme color and touch icon`

## Krok 4: sprawdzenie końcowe

- [ ] `npm test` → liczba testów jak w kroku 0.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `git diff --stat main -- src public` → brak wyniku.
- [ ] `git ls-files --eol vite.config.ts index.html package.json` → `i/lf`.
- [ ] Ręcznie wg kryteriów akceptacji: `npm run build` ; `npm run preview` → `http://localhost:4173/` w Chrome lub Edge (Manifest, Service workers, instalacja, offline + przeładowanie, timer offline); potem `npm run dev` bez SW na `localhost:5173` (w DevTools → Application → Service workers usuń SW z `localhost:4173`, jeśli przeglądarka pokazuje go dla tego samego hosta). Wynik w raporcie.
- [ ] Push gałęzi `t08-pwa` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**.
