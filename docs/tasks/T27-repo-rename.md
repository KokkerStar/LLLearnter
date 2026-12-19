# T27 — Adres strony po zmianie nazwy repo na `Learnter`

**Status:** done (PR #78, deploy na /Learnter/ 2026-12-19)

## Cel

Po zmianie nazwy repozytorium na `Learnter` aplikacja działa pod `https://kokkerstar.github.io/Learnter/` (PWA, offline, nawigacja). Ścieżka bazowa buildu na Pages pochodzi z nazwy repozytorium, więc kolejna zmiana nazwy nie wymaga zmian w kodzie.

## Kontekst

- Decyzje: `PLAN.md` → „Decyzje”, wiersze T09 (baza `/LLLearnter/` w buildzie na Pages), T19 (zmiana repo/adresu = osobna decyzja) i T27.
- Build na Pages: `.github/workflows/deploy.yml`, krok „Build” (`npm run build -- --base=/LLLearnter/`). Manifest PWA ma `start_url`/`scope` `./` (T09), więc nie zależy od nazwy.
- Dane: origin `kokkerstar.github.io` bez zmian; ikona na ekranie początkowym iPhone'a ma własny magazyn → przeniesienie danych przez eksport i import kopii (instrukcja dla Dawida w PR, poza kodem).

## Kontrakty

- Krok „Build” w `deploy.yml`: `npm run build -- --base=/${{ github.event.repository.name }}/`.
- Nic poza tym krokiem w `deploy.yml` się nie zmienia.

## Pliki

Zmień: `.github/workflows/deploy.yml`.

## Ograniczenia

- Bez zmian w `src/`, `vite.config.ts`, `index.html`, `package.json`, testach i CI (`ci.yml`). `BACKUP_FORMAT` (`lllearnter-backup`) i nazwa bazy IndexedDB bez zmian (zgodność kopii i danych).
- Historyczne wzmianki `LLLearnter` w `PLAN.md` i starych specyfikacjach zostają.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t27-repo-rename`).
- [ ] Diff zawiera wyłącznie zmianę kroku „Build” z „Kontrakty”.
- [ ] Lokalnie: `npm run build -- --base=/Learnter/` ; `npx vite preview --base=/Learnter/` → `http://localhost:4173/Learnter/` ładuje aplikację, `manifest.webmanifest` i `sw.js` pod `/Learnter/` odpowiadają 200, po przeładowaniu offline (DevTools → Network → Offline) aplikacja się otwiera.
- [ ] Po merge'u (sprawdza Architekt): run „Deploy to GitHub Pages” zielony, w logu kroku „Build” baza `/Learnter/`; `https://kokkerstar.github.io/Learnter/` ładuje aplikację.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

## Review Focus

- Wyrażenie `github.event.repository.name` działa dla zdarzeń `push` i `workflow_dispatch` (oba wyzwalacze workflow).
