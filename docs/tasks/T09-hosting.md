# T09 — Hosting HTTPS na GitHub Pages

**Status:** done (PR #30, review Architekta 2026-12-09; deploy i test na telefonie offline 2026-12-09)

## Cel

Każdy push do `main` buduje aplikację i publikuje ją pod `https://kokkerstar.github.io/LLLearnter/`, po wcześniejszym przejściu `typecheck`, `lint` i testów. Na telefonie aplikację da się otworzyć przez HTTPS, zainstalować (Chrome na Androidzie: „Zainstaluj aplikację”; Safari na iOS: „Do ekranu początkowego”) i używać offline.

## Kontekst

- Repozytorium `KokkerStar/LLLearnter` jest **publiczne** (sprawdzone przez API 2026-12-09), więc GitHub Pages działa na planie GitHub Free; dla repo prywatnego potrzebny byłby plan płatny ([docs: What is GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)).
- Wzorzec workflow: [Vite: Static deploy → GitHub Pages](https://vite.dev/guide/static-deploy.html). SHA akcji poniżej sprawdzone `git ls-remote` względem tagów.
- Strona projektu żyje pod ścieżką `/LLLearnter/`: build na Pages dostaje `--base=/LLLearnter/`; lokalnie (`dev`, `preview`) baza zostaje `/`. Sprawdzone prototypem przez Architekta: z `--base=/LLLearnter/` Vite przepisuje ścieżki w `index.html` (w tym `apple-touch-icon`), SW rejestruje się z zakresem `/LLLearnter/`, a przeładowanie offline pod `/LLLearnter/` pokazuje wszystkie sekcje. Do poprawy: `start_url` i `scope` w manifeście są dziś `'/'` → `'./'` (względem manifestu).
- PWA i konfiguracja `vite-plugin-pwa`: `docs/tasks/T08-pwa.md`.
- Dane zostają w IndexedDB przeglądarki, osobno dla każdego urządzenia i adresu: telefon i `localhost` mają oddzielne dane (synchronizacja i eksport: `PLAN.md` → „Zakres MVP”, „Później”).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T09.

## Kroki

Plan wdrożenia krok po kroku (komendy, commity): [`T09-hosting.plan.md`](T09-hosting.plan.md).

## Kontrakty

`vite.config.ts`, w `manifest` zmienione tylko dwa pola:

```ts
start_url: './',
scope: './',
```

`.github/workflows/deploy.yml` (dokładnie):

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: ['main']
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: 'pages'
  cancel-in-progress: true

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - name: Set up Node
        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: '.nvmrc'
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Typecheck
        run: npm run typecheck
      - name: Lint
        run: npm run lint
      - name: Test
        run: npm test
      - name: Build
        run: npm run build -- --base=/LLLearnter/
      - name: Setup Pages
        uses: actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d # v6.0.0
      - name: Upload artifact
        uses: actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5.0.0
        with:
          path: './dist'
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1
```

## Pliki

Utwórz:

- `.github/workflows/deploy.yml`

Zmień:

- `vite.config.ts` (tylko `start_url`, `scope`)

## Ograniczenia

- Bez nowych zależności; `package.json`, `src/`, `public/`, `index.html` bez zmian.
- Baza `/LLLearnter/` tylko w kroku „Build” workflow; `vite.config.ts` bez pola `base`.
- Jednorazowe ustawienie repo robi Dawid (Budowniczy nie ma dostępu): Settings → Pages → Build and deployment → Source: **GitHub Actions**.

## Kryteria akceptacji

Przed merge (Budowniczy):

- [ ] `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` — zielone / 0 błędów.
- [ ] `npm run build -- --base=/LLLearnter/` ; `(Get-Content dist/manifest.webmanifest -Raw | ConvertFrom-Json) | Select-Object start_url, scope` → `./`, `./`.
- [ ] `Select-String -Path dist/index.html -Pattern '/LLLearnter/icons/apple-touch-icon.png','/LLLearnter/manifest.webmanifest','/LLLearnter/registerSW.js'` — 3 trafienia.
- [ ] `Select-String -Path dist/registerSW.js -Pattern "scope: '/LLLearnter/'"` — 1 trafienie.
- [ ] `npm run build` (bez `--base`) ; `npm run preview` → `http://localhost:4173/`: instalacja i offline jak w T08 (bez regresji).
- [ ] `git diff --stat main -- src public index.html package.json package-lock.json` — brak zmian.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Po merge (Dawid ustawia źródło Pages, Architekt sprawdza):

- [ ] Workflow „Deploy to GitHub Pages” na `main` — zielony (zakładka Actions).
- [ ] `https://kokkerstar.github.io/LLLearnter/` ładuje aplikację; manifest i `sw.js` pod `/LLLearnter/` zwracają 200.
- [ ] Telefon: instalacja na ekranie głównym, uruchomienie w trybie offline (tryb samolotowy) pokazuje aplikację.

## Review Focus

- Workflow co do znaku z „Kontrakty” (SHA, uprawnienia, kolejność: checki przed buildem).
- `start_url` / `scope` względne: działają pod `/` i pod `/LLLearnter/`.
- Deploy tylko z `main`; PR-y nie publikują.
