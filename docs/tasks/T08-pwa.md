# T08 — PWA: instalacja i działanie offline

**Status:** done (PR #27, review Architekta 2026-12-09)

## Cel

Aplikacja po `npm run build` i `npm run preview` daje się zainstalować w Chrome/Edge (ikona, nazwa, okno `standalone`) i po pierwszym wczytaniu działa bez sieci: przeładowanie strony offline pokazuje pełny widok z danymi z IndexedDB.

## Kontekst

- Pierwszy krok po MVP: `PLAN.md` → „Zakres MVP”, tabela zadań (T08).
- Kryteria instalacji Chrome: manifest z `name`/`short_name`, ikonami 192 i 512 px, `start_url`, `display: standalone`; bezpieczny kontekst (HTTPS albo `localhost`) — [web.dev: install criteria](https://web.dev/articles/install-criteria).
- Service worker i `crypto.randomUUID()` (już używany w `src/main.tsx`) wymagają tego samego bezpiecznego kontekstu, więc zapasowy generator ID dalej nie jest potrzebny.
- Biblioteka: [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) 2.x (wspiera Vite 7), tryb `generateSW` (Workbox). Sprawdzone prototypem przez Architekta: z istniejącym nadpisaniem `rollup` → `@rollup/wasm-node` instalacja nie dodaje modułów `.node`, `build` generuje `sw.js` i `manifest.webmanifest`, a przeładowanie offline w Chromium pokazuje wszystkie sekcje.
- Ikony są już w repo: `public/icons/` (dodane przez Architekta razem z tą specyfikacją).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T08.

## Kroki

Plan wdrożenia krok po kroku (komendy, commity): [`T08-pwa.plan.md`](T08-pwa.plan.md). Każdy krok kończy się sprawdzalnym warunkiem z planu.

## Kontrakty

Konfiguracja w `vite.config.ts` (wartości dokładnie takie):

```ts
VitePWA({
  registerType: 'autoUpdate',
  injectRegister: 'auto',
  includeAssets: ['icons/apple-touch-icon.png'],
  manifest: {
    name: 'LLLearnter',
    short_name: 'LLLearnter',
    description: 'Śledzenie czasu nauki: timer, mapa aktywności i podsumowania.',
    lang: 'pl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#1d4ed8',
    background_color: '#f5f7fa',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,png,webmanifest}'],
    navigateFallback: 'index.html',
  },
})
```

`index.html` w `<head>` dodatkowo:

```html
<meta name="theme-color" content="#1d4ed8" />
<meta name="description" content="Śledzenie czasu nauki: timer, mapa aktywności i podsumowania." />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
```

## Pliki

Zmień:

- `package.json`, `package-lock.json` (`vite-plugin-pwa` w `devDependencies`, przez `npm install -D vite-plugin-pwa@^2.0.0`)
- `vite.config.ts`
- `index.html`

## Ograniczenia

- Jedyna nowa zależność: `vite-plugin-pwa` (dev). Bez `@vite-pwa/assets-generator` (używa natywnego `sharp`).
- `src/` bez zmian: rejestrację wstrzykuje wtyczka (`injectRegister: 'auto'`); `virtual:pwa-register` nieużywany.
- Service worker tylko w buildzie: bez `devOptions` (w `npm run dev` brak SW, brak starych plików w cache podczas pracy).
- `public/icons/` bez zmian.

## Kryteria akceptacji

- [ ] `npm ci` przechodzi; `Get-ChildItem node_modules -Recurse -Filter *.node` — tylko pliki, które były przed zadaniem (porównanie z wynikiem na `main`, podany w raporcie).
- [ ] `npm test` zielony (liczba testów bez zmian względem `main`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów; wynik `build` zawiera sekcję `PWA v2` z `mode generateSW`.
- [ ] `Test-Path dist/sw.js` ; `Test-Path dist/manifest.webmanifest` — `True` ×2.
- [ ] `(Get-Content dist/manifest.webmanifest -Raw | ConvertFrom-Json).icons.Count` — `3`.
- [ ] `Select-String -Path dist/index.html -Pattern 'rel="manifest"','registerSW.js','apple-touch-icon','theme-color'` — 4 trafienia.
- [ ] `git diff --stat main -- src public` — brak zmian.
- [ ] Ręcznie, `npm run build` ; `npm run preview` (`http://localhost:4173/`) w Chrome lub Edge:
  - DevTools → Application → Manifest: nazwa, 3 ikony, brak błędów; Service workers: `activated and is running`.
  - Instalacja z paska adresu; aplikacja otwiera się w osobnym oknie z ikoną.
  - DevTools → Network → Offline, przeładowanie: wszystkie sekcje widoczne, dane z IndexedDB na miejscu, timer start/stop działa.
  - `npm run dev`: DevTools → Application → Service workers — brak SW dla `localhost:5173` (po wyrejestrowaniu ewentualnego starego).
  - Wynik opisany w raporcie.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

## Review Focus

- Konfiguracja zgodna co do znaku z „Kontrakty”.
- Lockfile: tylko zależności `vite-plugin-pwa`; `rollup` w drzewie wyłącznie jako `@rollup/wasm-node`.
- Aktualizacja: `autoUpdate` przeładowuje otwartą kartę po nowym buildzie — dane są w IndexedDB, więc giną najwyżej niezapisane pola formularza.
