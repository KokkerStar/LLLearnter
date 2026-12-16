# T20 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, przypadki brzegowe, testy `T20-*`, ograniczenia, kryteria): [`T20-add-history-dialogs.md`](T20-add-history-dialogs.md). Skille: `vercel-react-best-practices` (komponenty), `frontend-design` (wygląd okien i paska akcji). Raport i pakiet przekazania: [`docs/process/handoff.md`](../process/handoff.md).

**Cel:** przyciski „Dodaj” i „Historia” w nagłówku; ręczna sesja i historia sesji w natywnych oknach `<dialog>` zamiast stałych sekcji.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury, nazwy, teksty i etykiety dokładnie jak w „Kontrakty” specyfikacji.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T20-D4: does not close when pointer goes down inside and up outside', ...)`.
- W testach natywne zamknięcie (Escape / „wstecz”) = `act(() => dialog.close())`; tło inert nie istnieje w jsdom, więc testy mogą klikać poza otwartym oknem.
- Przed każdym commitem: `npm run format:check` ; `npm run check:boundaries` ; `npm run check:scope`.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t20-add-history-dialogs`
- [ ] `npm test` → zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: polyfill testowy i `Dialog`

**Pliki:** utwórz `src/ui/testing/dialogPolyfill.ts`, `src/ui/common/Dialog.tsx`, `src/ui/common/Dialog.test.tsx`; zmień `vite.config.ts`, `src/ui/styles.css`.

- [ ] `dialogPolyfill.ts`: gdy `typeof HTMLDialogElement !== 'undefined'` i `typeof HTMLDialogElement.prototype.showModal !== 'function'` (sprawdzenie w czasie wykonania; typy DOM zakładają, że metoda istnieje) → `showModal()` zapamiętuje `document.activeElement` i ustawia `this.open = true`; `close()` przy `open` ustawia `false`, przywraca fokus, wysyła `new Event('close')`.
- [ ] `vite.config.ts`: `test.setupFiles: ['src/ui/testing/dialogPolyfill.ts']` (reszta pliku bez zmian).
- [ ] Testy T20-D1–D6 (`// @vitest-environment jsdom`, `afterEach(cleanup)`). Komponent testowy: `useState(open)` + `<Dialog labelledBy="t">` z `<h2 id="t">Okno</h2>` i polem `<input>`. D3/D4: `vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 100, 100))`, potem `fireEvent.pointerDown(dialog, { clientX: 1, clientY: 1 })` i `fireEvent.pointerUp(...)`.
- [ ] `npx vitest run src/ui/common` → FAIL.
- [ ] `Dialog.tsx`:
  - `useRef<HTMLDialogElement>(null)`; `useEffect` na `[open]`: `open && !el.open` → `el.showModal()`, potem `initialFocus` → `el.querySelector<HTMLElement>(initialFocus)?.focus()`; `!open && el.open` → `el.close()`.
  - `onClose` na `<dialog>`: wywołaj props `onClose`, gdy `open` jest `true`.
  - `onPointerDown` zapisuje w `useRef`, czy punkt jest poza `getBoundingClientRect()`; `onPointerUp`: oba poza → `onClose()`.
  - Struktura: `<dialog className="app-dialog" aria-labelledby>` → `<div className="app-dialog-bar">` z przyciskiem „Zamknij” (`aria-label="Zamknij"`, treść `✕`, `type="button"`) → `<div className="app-dialog-body">{children}</div>`.
- [ ] `styles.css`: `.app-dialog` (szerokość i wysokość jak w specyfikacji, `padding: 0`, przewijanie w oknie, `overscroll-behavior: contain`), `.app-dialog::backdrop` (półprzezroczyste tło, `overflow: hidden`, `overscroll-behavior: contain`), `.app-dialog-bar` (`position: sticky; top: 0`, tło okna, przycisk przy prawej krawędzi), `.app-dialog-body` (odstępy jak w kartach). Kolory i promienie z istniejących zmiennych motywu.
- [ ] `npx vitest run src/ui/common` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): add native modal dialog component`

## Krok 2: pasek akcji, okno „Dodaj”, okno „Historia”

**Pliki:** utwórz `src/ui/sessions/AddSessionPanel.tsx`, `src/ui/App.test.tsx`; zmień `src/ui/App.tsx`, `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionsPage.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/styles.css`.

- [ ] Testy T20-A1–A7 w `App.test.tsx` (helper `renderApp` jak w `SessionsPage.test.tsx`). A4: `vi.spyOn(services.sessions, 'add').mockRejectedValue(new Error('x'))`. A6: fake timers `toFake: ['setInterval', 'clearInterval']` + `act` jak w `TimerPanel.test.tsx`.
- [ ] `npx vitest run src/ui/App.test.tsx` → FAIL.
- [ ] `AddSessionPanel.tsx`: `<h2 id="add-session-heading" className="section-heading">Dodaj sesję</h2>`; `useSubjectList()` (aktywne = bez `archivedAt`); `handleAdd` przeniesiony z `SessionsPage` (sukces → `setSaveError(null)`, `setFormKey(k => k + 1)`, `onAdded()`; wyjątek → `SAVE_ERROR_MESSAGE`); `SessionForm` z `key={formKey}`, `ariaLabel="Dodaj sesję ręcznie"`, wartościami jak dziś; `onCancel` → `setFormKey(k => k + 1)`, `setSaveError(null)`, `onCancel()`. Alert błędu wczytania przedmiotów jak w `SessionsPage`.
- [ ] `SessionsPage.tsx`: usuń stan `adding`, `handleAdd`, `HOUR_MS`, przycisk „Dodaj sesję ręcznie” i formularz dodawania; w „Edytuj” usuń `setAdding(false)`. Reszta bez zmian (nagłówek `id="sessions-heading"`).
- [ ] `App.tsx`: stan `openPanel`, `addMounted` (ustawiany przy pierwszym otwarciu „Dodaj”), `status`. Nagłówek: tytuł + `<div className="app-actions">` z „Dodaj” (`aria-label="Dodaj sesję"`; czyści `status`, `setAddMounted(true)`, `setOpenPanel('add')`) i „Historia”; pod nimi `<p className="app-status" role="status">{status}</p>`. Okna: `<Dialog open={openPanel === 'add'} labelledBy="add-session-heading" initialFocus="select" onClose={close}>` z `{addMounted ? <AddSessionPanel onAdded={() => { setStatus('Dodano sesję.'); close(); }} onCancel={close} /> : null}` oraz `<Dialog open={openPanel === 'history'} labelledBy="sessions-heading" onClose={close}><SessionsPage /></Dialog>`. `SessionsPage` usunięty z `app-content`.
- [ ] `npx vitest run src/ui/App.test.tsx` → PASS.
- [ ] Istniejące testy: w `SessionsPage.test.tsx`, `OpenTopics.test.tsx` (X4), `TimerPanel.test.tsx` (Z5) helper `openHistory(user)` (klik „Historia”, zwraca region „Historia sesji”) przed pierwszym zapytaniem o historię; dodawanie (R2, R3, R4, R8) przez `getByRole('button', { name: 'Dodaj sesję' })` i `within(screen.getByRole('dialog', { name: 'Dodaj sesję' }))`, potem `openHistory` do sprawdzenia listy. Tylko zmiany dozwolone w „Ograniczeniach” specyfikacji.
- [ ] `styles.css`: `.app-header` z tytułem i `.app-actions` w jednym wierszu, zawijanie na wąskim ekranie (`flex-wrap: wrap`, `gap`); `.app-status` (mały tekst, pusty nie zajmuje miejsca); w oknie sekcja historii bez własnej ramki i cienia karty (`.app-dialog .sessions-section`).
- [ ] `npm test` → PASS; `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] Commit: `feat(ui): open manual session and history in dialogs`

## Krok 3: sprawdzenie końcowe i przekazanie

- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, Chrome/Edge, DevTools 360 px i 1280 px) wg kryteriów akceptacji: Escape, klik w tło, „Zamknij”, przeciągnięcie zaznaczenia z pola na tło (okno zostaje), zwrot fokusu, brak przewijania tła przy długiej historii, `document.documentElement.scrollWidth <= document.documentElement.clientWidth` w konsoli dla zamkniętych i każdego otwartego okna. Wynik w raporcie.
- [ ] Push gałęzi `t20-add-history-dialogs`, PR do `main` z szablonu (raport + pakiet przekazania); w „Kryteria akceptacji” T20-D1–D6, T20-A1–A7 z nazwami testów i lista zmienionych istniejących testów.
- [ ] Gotowe, gdy CI na PR jest zielone, a pakiet wskazuje ten SHA i ma „Następny krok” do Architekta.
