# T20 — Przyciski „Dodaj” i „Historia” z oknami zamiast stałych sekcji

**Status:** done (PR #58, review Architekta 2026-12-16)

## Cel

Główny ekran nie pokazuje na stałe formularza ręcznej sesji ani historii sesji. W nagłówku są dwa przyciski: „Dodaj” otwiera okno dodawania sesji, „Historia” otwiera okno z historią sesji (edycja, usuwanie, „Opanowane” jak dziś). Wszystkie funkcje T05b, T05c i T12 działają jak dotąd, tylko w oknach.

## Kontekst

- Obecny układ: `src/ui/App.tsx` renderuje wszystkie sekcje jedna pod drugą; `src/ui/sessions/SessionsPage.tsx` to sekcja „Historia sesji” z przyciskiem „Dodaj sesję ręcznie” i formularzem `SessionForm` (T05b).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersze T20.
- Wzorzec okna: natywny `<dialog>` + `showModal()` wg [Chrome: Dialog guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/dialog) (inert tła, Escape i gest „wstecz” natywnie, zwrot fokusu natywnie, light dismiss przez skrypt, scroll lock przez `overscroll-behavior`). `find-skills`: skille o modalach na skills.sh mają < 1K instalacji (np. `community-access/accessibility-agents/modal-specialist`, 55) — nie dodajemy; reguły wyżej wystarczają.
- jsdom 31 ma `HTMLDialogElement` i ukrywa zamknięty `dialog` (`display: none`), ale nie ma `showModal()`/`close()` → potrzebny polyfill tylko dla testów.
- Skille: `vercel-react-best-practices`, `frontend-design` (jeden spójny motyw, bez bibliotek UI), `tdd` nie dotyczy (zmiany tylko w `src/ui/`).
- Zależność: T18. Niezależne od T19 (oba zmieniają `src/ui/App.tsx`; drugi w kolejności merge'u robi rebase).

## Kroki

Plan wdrożenia: [`T20-add-history-dialogs.plan.md`](T20-add-history-dialogs.plan.md).

## Kontrakty

### `src/ui/common/Dialog.tsx` (nowy)

```ts
type DialogProps = {
  open: boolean;
  onClose: () => void;       // jedyne źródło zamknięcia dla rodzica
  labelledBy: string;        // id nagłówka okna (dostępna nazwa dialogu)
  initialFocus?: string;     // selektor CSS elementu, który dostaje fokus po każdym otwarciu
  children: React.ReactNode;
};
export function Dialog(props: DialogProps): React.JSX.Element;
```

Reguły:

- Renderuje `<dialog className="app-dialog" aria-labelledby={labelledBy}>` zawsze (także zamknięty). `open: true` → `showModal()`; `open: false` → `close()`. Bez `role="dialog"`, `aria-modal`, własnego focus trapu i własnej obsługi klawisza Escape.
- `initialFocus` podany → po `showModal()` fokus na `dialog.querySelector(initialFocus)`; brak → fokus natywny (React `autoFocus` nie renderuje atrybutu `autofocus`, więc przeglądarka go nie widzi).
- Zdarzenie `close` (Escape, gest „wstecz”, `close()`) → `onClose()`, gdy `open` jest `true`. Stan rodzica zawsze nadąża za natywnym zamknięciem.
- Klik w tło: `onClose()` tylko gdy `pointerdown` i `pointerup` były poza prostokątem `getBoundingClientRect()` okna (przeciągnięcie zaznaczenia z wnętrza nie zamyka). Bez atrybutu `closedby`.
- W nagłówku każdego okna przycisk „Zamknij” (ikona ✕ + `aria-label="Zamknij"`) → `onClose()`. Nagłówek zostaje widoczny przy przewijaniu treści (`position: sticky`).
- Dzieci zostają zamontowane po zamknięciu: stan formularzy i historii przeżywa zamknięcie okna.
- Zwrot fokusu do przycisku otwierającego: natywny (bez własnego kodu).

### `src/ui/App.tsx`

- Nagłówek: tytuł + pasek akcji z przyciskami „Dodaj” (`btn-primary`, `aria-label="Dodaj sesję"`) i „Historia” (`btn-secondary`), oba `aria-haspopup="dialog"`. Widoczny tekst „Dodaj”, dostępna nazwa „Dodaj sesję”: na ekranie są też „Dodaj” przedmiotu (`SubjectsPage`) i „Dodaj” zagadnienia (`OpenTopics`), a nazwa zaczyna się od widocznego tekstu (WCAG 2.5.3). W testach: `getByRole('button', { name: 'Dodaj sesję' })`.
- Stan `openPanel: 'add' | 'history' | null`; najwyżej jedno okno otwarte.
- Kolejność sekcji na głównym ekranie: `TimerPanel`, `WeeklyGoalsPage`, `ActivityPage`, `SummaryPage`, `SubjectsPage`, `DataPage` (bez `SessionsPage`).
- Pod paskiem akcji `<p role="status">` z tekstem „Dodano sesję.” po udanym dodaniu; czyszczony przy kolejnym otwarciu „Dodaj”.

### Okno „Dodaj” — `src/ui/sessions/AddSessionPanel.tsx` (nowy)

```ts
type AddSessionPanelProps = { onAdded: () => void; onCancel: () => void };
export function AddSessionPanel(props: AddSessionPanelProps): React.JSX.Element;
```

- Nagłówek okna „Dodaj sesję”; treść = `SessionForm` z obecnymi wartościami początkowymi (pierwszy aktywny przedmiot, teraz − 1 h … teraz) i `handleAdd` przeniesionym z `SessionsPage`. Fokus po otwarciu: pole „Przedmiot” (`initialFocus` okna „Dodaj”).
- Formularz montuje się przy pierwszym otwarciu okna. Po udanym zapisie i po „Anuluj” montuje się od nowa (nowy `key`, świeże wartości „teraz”); „Anuluj” → `onCancel()` (App zamyka okno). `ariaLabel` formularza zostaje „Dodaj sesję ręcznie”. Escape / tło / „Zamknij” zostawiają szkic bez zmian.
- Sukces → `onAdded()` (App zamyka okno i pokazuje status). Błędy walidacji → pod polami jak dziś, okno otwarte. Wyjątek zapisu → alert „Nie udało się zapisać zmian. Spróbuj ponownie.” w oknie, szkic zachowany. Błąd wczytania przedmiotów → alert wczytania w oknie.

### Okno „Historia” — `src/ui/sessions/SessionsPage.tsx`

- Zawartość jak dziś (lista 20 ostatnich, edycja inline, potwierdzenie usunięcia, „Opanowane”, alerty) bez przycisku „Dodaj sesję ręcznie” i formularza dodawania.
- `<section aria-labelledby="sessions-heading">` z nagłówkiem „Historia sesji” zostaje; ten sam nagłówek nazywa dialog (`labelledBy="sessions-heading"`). Fokus po otwarciu: natywny (bez `initialFocus`).
- Subskrypcja zdarzeń sesji działa także przy zamkniętym oknie (komponent stale zamontowany), więc zatrzymanie timera widać po otwarciu bez przeładowania.

### Testowy polyfill — `src/ui/testing/dialogPolyfill.ts` (nowy)

- Dla `HTMLDialogElement` bez `showModal` dodaje: `showModal()` (zapamiętuje `document.activeElement`, ustawia `open`), `close()` (zdejmuje `open`, przywraca fokus, wysyła zdarzenie `close`). Bez efektu, gdy `HTMLDialogElement` nie istnieje (testy w środowisku node).
- Rejestracja: `test.setupFiles` w `vite.config.ts`.
- W testach natywne zamknięcie (Escape / „wstecz”) symuluje `act(() => dialog.close())`; zdarzenie `close` wysłane poza `act` nie odświeża stanu Reacta synchronicznie (sprawdzone prototypem na jsdom 31).

### CSS — `src/ui/styles.css`

- `.app-dialog`: `width: min(40rem, 100% - 1rem)`, `max-height: calc(100dvh - 1rem)`, treść przewijana w oknie, `overscroll-behavior: contain` na `dialog:modal` i `::backdrop` (+ `overflow: hidden` na `::backdrop`); bez blokowania `overflow` na `html`/`body`.
- Pasek akcji zawija się na wąskim ekranie; żaden element nie wychodzi poza szerokość widoku przy 360 px i 1280 px (zamknięte i otwarte okna).

## Przypadki brzegowe

| Przypadek | Zachowanie |
| --------- | ---------- |
| Escape / gest „wstecz” (Android) | okno zamknięte, `openPanel = null`, fokus na przycisku otwierającym |
| Klik w tło | zamyka; przeciągnięcie zaznaczenia z wnętrza na tło nie zamyka |
| Niezapisane dane w „Dodaj” | Escape / tło / „Zamknij” zachowują szkic do ponownego otwarcia; „Anuluj” i udany zapis czyszczą |
| Niezapisana edycja lub otwarte potwierdzenie usunięcia w „Historii” | zostają po zamknięciu i ponownym otwarciu |
| Zamknięcie w trakcie zapisu | zapis biegnie dalej; sukces → status „Dodano sesję.” i czysty formularz; błąd → alert i szkic w oknie przy ponownym otwarciu |
| Timer działa w tle | `TimerPanel` liczy dalej (poza oknem, tło inert); Stop dostępny po zamknięciu okna; historia odświeża się przez subskrypcję |
| Brak aktywnych przedmiotów | formularz jak dziś (błąd „Wybierz aktywny przedmiot.” przy zapisie) |
| Pusta historia | „Brak zakończonych sesji.” w oknie |
| Długa historia / klawiatura ekranowa iPhone | treść przewija się w oknie, nagłówek z „Zamknij” widoczny, tło nie przewija się |
| Sesja > 12 h w „Dodaj” | potwierdzenie z T05b w oknie bez zmian |

## Pliki

Utwórz: `src/ui/common/Dialog.tsx`, `src/ui/common/Dialog.test.tsx`, `src/ui/sessions/AddSessionPanel.tsx`, `src/ui/testing/dialogPolyfill.ts`, `src/ui/App.test.tsx`.

Zmień: `src/ui/App.tsx`, `src/ui/sessions/SessionsPage.tsx`, `src/ui/sessions/SessionsPage.test.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/ui/timer/TimerPanel.test.tsx`, `src/ui/styles.css`, `vite.config.ts`.

## Ograniczenia

- Bez nowych zależności i bibliotek UI. Domena, `src/app/`, storage, model danych i `SessionForm` bez zmian.
- Zmiany istniejących testów tylko w krokach dochodzenia do widoku: kliknięcie „Historia” przed zapytaniem o region „Historia sesji”, przycisk „Dodaj sesję” zamiast „Dodaj sesję ręcznie”, zapytania o formularz dodawania i jego alerty w oknie „Dodaj sesję” zamiast w regionie historii, ponowne otwarcie „Historii” po dodaniu. Oczekiwane wartości i asercje o danych bez zmian.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika. Test ID: prefiks `T20-`.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t20-add-history-dialogs`).
- [ ] Istniejące testy R1–R10, X4, Z5 zielone po zmianach dozwolonych w „Ograniczeniach”.
- [ ] Każdy przypadek z tabeli (T20-D1–D6, T20-A1–A7) ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`) w Chrome/Edge: Escape, klik w tło, „Zamknij”, zwrot fokusu, brak przewijania tła; przy 360 px i 1280 px `document.documentElement.scrollWidth <= document.documentElement.clientWidth` z zamkniętymi i z każdym otwartym oknem. Wynik w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Plik testu | Przypadek | Oczekiwany wynik |
| -- | ---------- | --------- | ---------------- |
| T20-D1 | `Dialog.test.tsx` | `open` false → true → false | `dialog.open` false → true → false; przy true dostępny jako `getByRole('dialog', { name })` |
| T20-D2 | `Dialog.test.tsx` | otwarte; `dialog.close()` (jak Escape / „wstecz”) | `onClose` wywołane raz |
| T20-D3 | `Dialog.test.tsx` | `pointerdown` + `pointerup` poza prostokątem (mock `getBoundingClientRect`) | `onClose` raz |
| T20-D4 | `Dialog.test.tsx` | `pointerdown` wewnątrz, `pointerup` poza | `onClose` niewywołane |
| T20-D5 | `Dialog.test.tsx` | klik „Zamknij” | `onClose` raz |
| T20-D6 | `Dialog.test.tsx` | `initialFocus="input"`; otwarcie | `document.activeElement` = to pole |
| T20-A1 | `App.test.tsx` | start aplikacji | przyciski o nazwach „Dodaj sesję” (tekst „Dodaj”) i „Historia” widoczne; `getByRole('button', { name: 'Dodaj' })` w `SubjectsPage` (U1) nadal znajduje jeden przycisk; brak regionu „Historia sesji” i formularza „Dodaj sesję ręcznie” w drzewie dostępności |
| T20-A2 | `App.test.tsx` | „Dodaj” → zapis poprawnej sesji | okno zamknięte, status „Dodano sesję.”, sesja w repo; „Historia” → sesja na liście z „ręczna” |
| T20-A3 | `App.test.tsx` | „Dodaj” → zmiana notatki → `dialog.close()` → „Dodaj” | notatka zachowana; „Anuluj” → „Dodaj” → pusta notatka |
| T20-A4 | `App.test.tsx` | `sessions.add` rzuca | alert zapisu w oknie, okno otwarte, wartości pól zachowane |
| T20-A5 | `App.test.tsx` | „Historia” → `dialog.close()` | fokus na przycisku „Historia” |
| T20-A6 | `App.test.tsx` | trwa sesja z timera; „Historia” otwarta | region „Sesja” nadal w DOM z biegnącym zegarem; po Stop i ponownym otwarciu „Historii” sesja na liście |
| T20-A7 | `App.test.tsx` | „Historia” → „Edytuj” → zmiana notatki → zamknij → „Historia” | formularz edycji otwarty ze zmienioną notatką |

## Review Focus

- Natywne zachowanie bez duplikatów: brak własnego Escape, focus trapu, `role="dialog"`; stan rodzica synchronizowany przez `close`.
- iPhone Safari (PWA na ekranie głównym): klawiatura w „Dodaj”, przewijanie długiej historii, brak przewijania tła; Architekt sprawdza w review na 360 px (Playwright) i prosi Dawida o test na telefonie.
- Brak regresji T15: karta dnia nadal tylko podgląd, edycja w „Historii”.
