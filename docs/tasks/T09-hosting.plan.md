# T09 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, ograniczenia, kryteria): [`T09-hosting.md`](T09-hosting.md). Zadanie konfiguracyjne: bez nowych testów jednostkowych; każdy krok kończy się komendą kontrolną. Kroki odhaczaj w raporcie.

**Cel:** workflow GitHub Actions publikujący aplikację na GitHub Pages pod `/LLLearnter/` oraz manifest działający pod dowolną bazą.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Treść plików dokładnie jak w „Kontrakty” specyfikacji (YAML: wcięcia 2 spacje, LF).
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t09-hosting`
- [ ] `npm ci` ; `npm test` → liczba testów zapisana w raporcie.

## Krok 1: manifest z względnym `start_url` i `scope`

**Pliki:** `vite.config.ts`.

- [ ] `start_url: './'`, `scope: './'`; reszta konfiguracji bez zmian.
- [ ] `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] `npm run build -- --base=/LLLearnter/` ; `(Get-Content dist/manifest.webmanifest -Raw | ConvertFrom-Json) | Select-Object start_url, scope` → `./`, `./`.
- [ ] `Select-String -Path dist/index.html -Pattern '/LLLearnter/icons/apple-touch-icon.png','/LLLearnter/manifest.webmanifest','/LLLearnter/registerSW.js'` → 3 trafienia.
- [ ] `Select-String -Path dist/registerSW.js -Pattern "scope: '/LLLearnter/'"` → 1 trafienie.
- [ ] Commit: `fix(pwa): use relative manifest start_url and scope`

## Krok 2: workflow

**Pliki:** `.github/workflows/deploy.yml` (nowy).

- [ ] `New-Item -ItemType Directory -Force .github/workflows`; plik z „Kontrakty” zapisany edytorem jako UTF-8 z LF.
- [ ] `git add .github/workflows/deploy.yml` ; `git ls-files --eol .github/workflows/deploy.yml` → `i/lf`.
- [ ] `npx --yes prettier --check .github/workflows/deploy.yml` → bez uwag.
- [ ] Commit: `ci: deploy to GitHub Pages`

## Krok 3: sprawdzenie końcowe

- [ ] `npm test` ; `npm run typecheck` ; `npm run lint` ; `npm run build` → zielone / 0 błędów.
- [ ] `npm run preview` → `http://localhost:4173/`: instalacja i offline jak w T08 (bez regresji).
- [ ] `git diff --stat main -- src public index.html package.json package-lock.json` → brak wyniku.
- [ ] Push gałęzi `t09-hosting` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**. Workflow nie uruchamia się na PR (tylko `push` do `main`) — to oczekiwane.
