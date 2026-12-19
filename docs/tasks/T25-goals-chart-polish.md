# T25 — Kolory słupków celów i poprawki z review T24

**Status:** done (PR #70, review Architekta 2026-12-19)

## Cel

Słupki „Celów tygodniowych” mają kolor swojego przedmiotu (bez zielonego), nazwa słupka jest rozpoznawalna na telefonie, przyciski okna „Start sesji” są widoczne bez przewijania listy, a pasek trwającej sesji w widoku innego przedmiotu ma test.

## Kontekst

- Decyzje: `PLAN.md` → „Decyzje”, wiersze T25.
- Stan po T24: wykres w `src/ui/goals/WeeklyGoalsPage.tsx` (słupek `.goals-chart-bar`, kolor `--goal-bar` = akcent, cel osiągnięty `--goal-met` zielony + ✓); okno „Start sesji” w `src/ui/home/StartSessionCard.tsx` (akcje `.start-session-actions` pod listą radiów); `ActiveSessionBar` w `src/ui/App.tsx` (widoczny w widoku przedmiotu innego niż trwająca sesja).
- Uwagi nieblokujące z review PR #68 (punkty 1–3) + prośba Dawida o kolor słupków (2026-12-19).
- Skille: `frontend-design`, `vercel-react-best-practices`.

## Kroki

Plan wdrożenia: [`T25-goals-chart-polish.plan.md`](T25-goals-chart-polish.plan.md).

## Kontrakty

### Wykres — `src/ui/goals/WeeklyGoalsPage.tsx`

- Każdy słupek dostaje kolor przedmiotu przez zmienną CSS na elemencie `.goals-chart-bar`: `style={{ '--bar-height': …, '--bar-color': subject.color }}`.
- Cel osiągnięty: słupek nadal w kolorze przedmiotu; wyróżnienie tylko ✓ w etykiecie procentu (jak T24). Klasa `is-met` na linku zostaje (bez zmiany koloru słupka).
- Link słupka dostaje `title` z pełną nazwą przedmiotu (`title={subject.name}`); `aria-label` bez zmian.
- Pod nazwą bez zmian: jedna linia, wielokropek.

### CSS — `src/ui/styles.css`

- `.goals-chart-bar { background-color: var(--bar-color, var(--goal-bar)); }`; usunięta reguła `.goals-chart-link.is-met .goals-chart-bar` i zmienna `--goal-met`.
- `.goals-chart-check`: kolor `var(--text)` (ikonka ✓ bez zieleni).
- Słupek: wewnętrzny obrys `box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12)` (jasne kolory przedmiotu, np. żółty, odcinają się od tła karty; obrys nie dodaje wysokości, więc słupek 0 pozostaje niewidoczny).
- Okno „Start sesji”: `.start-session-actions` przyklejone do dołu okna: `position: sticky; bottom: 0;` tło `var(--surface)`, `border-top: 1px solid var(--border)`, pionowy padding 0.75rem; zawartość nad nim nie jest zasłonięta na końcu listy (ostatnie radio w pełni widoczne po przewinięciu do końca). `.start-session-option { scroll-margin-bottom: 5rem; }`, żeby radio z fokusem (Tab/strzałki) przewijało się ponad pasek akcji.

### Bez zmian

`src/domain/`, `src/app/`, storage, model, `Dialog`, `StartSessionCard.tsx` (zmiana okna wyłącznie w CSS), teksty i etykiety.

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Dwa przedmioty o tym samym kolorze | słupki w tym samym kolorze; rozróżnienie po nazwie, `title` i `aria-label` |
| Jasny kolor przedmiotu (np. `#facc15`) | słupek widoczny dzięki obrysowi |
| Słupek o wysokości 0 | brak widocznego słupka ani kreski obrysu (jak T24) |
| 12 przedmiotów w oknie „Start sesji”, 360×740 | „Start”, „Otwórz przedmiot”, „Anuluj” widoczne od razu po otwarciu okna |
| Mało przedmiotów (1–3) | akcje pod listą jak dotąd (sticky nie zmienia układu, gdy okno się nie przewija) |

## Pliki

Zmień: `src/ui/goals/WeeklyGoalsPage.tsx`, `src/ui/goals/WeeklyGoalsPage.test.tsx`, `src/ui/styles.css`, `src/ui/App.navigation.test.tsx`.

## Ograniczenia

- Bez nowych zależności. Istniejące testy bez zmian; dochodzą tylko testy `T25-*`.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika; reset `window.location.hash` w `afterEach`. Test ID: prefiks `T25-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t25-goals-chart-polish`).
- [ ] Wszystkie istniejące testy zielone bez zmian.
- [ ] Każdy przypadek z tabeli niżej ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, 360×740 i 1280×800, 12 przedmiotów z celami w różnych kolorach, część przekroczonych): słupki w kolorach przedmiotów, brak zieleni, ✓ przy osiągniętych; najechanie na słupek pokazuje pełną nazwę; w oknie „Start sesji” przy 360×740 przyciski widoczne bez przewijania, ostatni przedmiot osiągalny po przewinięciu; `document.documentElement.scrollWidth <= document.documentElement.clientWidth`. Zrzuty w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T25-C1 | `WeeklyGoalsPage.test.tsx` | Matematyka `#3b82f6` (60/60 min), Fizyka `#10b981` (30/120 min) | słupek w linku „Matematyka: …” ma `style` z `--bar-color: #3b82f6`, „Fizyka: …” z `--bar-color: #10b981` (osiągnięty cel nie zmienia koloru) |
| T25-C2 | `WeeklyGoalsPage.test.tsx` | jak C1 | link „Matematyka: …” ma `title="Matematyka"`, link „Fizyka: …” ma `title="Fizyka"` |
| T25-N1 | `App.navigation.test.tsx` | sesja trwa dla „Matematyka”; hash widoku „Fizyka” przed `render` | `complementary` „Trwająca sesja” widoczny z „Matematyka” i linkiem do `#/przedmiot/<id Matematyki>` |
| T25-N2 | `App.navigation.test.tsx` | sesja trwa dla „Matematyka”; hash widoku „Matematyka” przed `render` | brak `complementary` „Trwająca sesja” |

## Review Focus

- Brak zieleni na wykresie; cel osiągnięty czytelny bez koloru (✓ + procent).
- Sticky akcje: nie zasłaniają ostatniego radia, fokus klawiaturą na radiu przewija je ponad pasek akcji.
- Brak regresji T24 (C1–C4, S1–S6) i T16.
