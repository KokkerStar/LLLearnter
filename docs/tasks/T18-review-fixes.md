# T18 — Poprawki z review T12–T17

**Status:** done (PR #53, review Architekta 2026-12-11)

## Cel

Cztery drobne, nieblokujące uwagi z review T12–T17 są usunięte: ostrzeżenie o zastąpieniu danych stoi tylko przy „Zastąp dane”, błąd karty dnia nie przechodzi na inny dzień, „Usuń” zagadnienia czeka na koniec zapisu edycji, a autozapis niezmienionej notatki w timerze nie odświeża wszystkich widoków.

## Kontekst

- Uwagi z review: T17 (PR #51, komentarz review), T15 (PR #46), T14 (PR #44), T12 (`PLAN.md` → decyzje T12; autozapis notatki).
- Pliki źródłowe: `src/ui/data/DataPage.tsx` (T11/T17), `src/ui/activity/DayDetailCard.tsx` (T15), `src/ui/topics/OpenTopics.tsx` (T13/T14), `src/app/timer.ts` (`setNote`, T12).
- Decyzje tego zadania: `PLAN.md` → „Decyzje”, wiersz T18.
- Skille: `tdd` (`app/`), `vercel-react-best-practices` (widoki). `find-skills`: nie dotyczy.

## Kroki

Każdy punkt A–D to osobny commit: najpierw test czerwony, potem poprawka, `npm test` zielony. Kolejność dowolna.

## Kontrakty

Bez zmian sygnatur. Zmienione zachowanie:

- **A. `DataPage`, panel potwierdzenia.** Kolejność elementów: podsumowanie kopii → linie podglądu scalenia → „Scal z danymi” → ostrzeżenie „Import zastąpi wszystkie dane na tym urządzeniu.” → „Zastąp dane” → „Anuluj”. Ostrzeżenie leży w jednym kontenerze z „Zastąp dane” (`<div className="data-replace">`), linie podglądu w jednym kontenerze z „Scal z danymi” (`<div className="data-merge">`). Kolejność przycisków bez zmian (T17-U1).
- **B. `DayDetailCard`, błąd wczytania.** Błąd jest przypisany do daty, dla której `getDay` się nie udał; komunikat „Nie udało się wczytać szczegółów dnia.” widać tylko dla tej daty. Zmiana daty ukrywa go od razu; udane wczytanie nowej daty pokazuje jej zawartość.
- **C. `OpenTopics`, zapis edycji w toku.** Gdy trwa zapis edycji (`savingEdit`), przyciski „Usuń” i pola wyboru wszystkich pozycji są wyłączone (jak „Edytuj” dziś).
- **D. `timer.setNote`.** Gdy przycięta notatka jest równa obecnej (brak notatki = `''`), wynik `{ ok: true, session: active }` bez `repos.sessions.save` i bez `events.emit()`. Reszta reguł T12 bez zmian.

Test ID: prefiks `T18-`.

## Pliki

Zmień: `src/ui/data/DataPage.tsx`, `src/ui/data/DataPage.test.tsx`, `src/ui/activity/DayDetailCard.tsx`, `src/ui/activity/DayDetailCard.test.tsx`, `src/ui/topics/OpenTopics.tsx`, `src/ui/topics/OpenTopics.test.tsx`, `src/app/timer.ts`, `src/app/timer.test.ts`, `src/ui/styles.css`.

## Ograniczenia

- Bez nowych zależności; model, storage, domena i kontrakty serwisów bez zmian.
- Istniejące testy zielone bez zmian.
- Testy: `clock = Date.UTC(2026, 5, 14, 12, 0)`, `timeZone: () => 'Europe/Warsaw'`, `createMemoryRepositories()`, `newId` z licznika.

## Kryteria akceptacji

- [ ] CI zielone na PR (w tym `check:scope` dla gałęzi `t18-review-fixes`).
- [ ] Każdy przypadek z tabeli ma własny test, nazwa testu zawiera jego ID.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px): panel importu z ostrzeżeniem tuż nad „Zastąp dane”; brak poziomego przewijania. Wynik w raporcie.
- [ ] PR z raportem i pakietem przekazania (`docs/process/handoff.md`).

| ID | Warstwa | Przypadek | Oczekiwany wynik |
| -- | ------- | --------- | ---------------- |
| T18-A1 | ui | wybór poprawnego pliku (podgląd gotowy) | ostrzeżenie w DOM po „Scal z danymi” i przed „Zastąp dane” (`compareDocumentPosition`); ostrzeżenie i „Zastąp dane” mają wspólnego rodzica `.data-replace` |
| T18-A2 | ui | `previewMerge` rzuca | brak „Scal z danymi” i linii podglądu; ostrzeżenie i „Zastąp dane” widoczne |
| T18-B1 | ui | `getDay` rzuca tylko dla `'2026-06-14'`; potem „Poprzedni dzień” | najpierw komunikat błędu; po zmianie dnia brak komunikatu, nagłówek „sobota, 13.06.2026” i jego zawartość |
| T18-C1 | ui | dwa własne zagadnienia „całki” i „pochodne”; `topics.updateText` zwraca nierozwiązaną obietnicę; edycja „całki” + „Zapisz” | „Usuń: pochodne” i pole wyboru „pochodne” wyłączone; po rozwiązaniu obietnicy włączone |
| T18-D1 | app | aktywna sesja z notatką „x”; `setNote('  x ')`; potem `setNote('y')` | pierwsze: `ok`, `save` niewywołane, listener `sessions.subscribe` niewywołany; drugie: zapis i listener raz |
| T18-D2 | app | aktywna sesja bez notatki; `setNote('   ')` | `ok`, brak zapisu i listenera |

## Review Focus

- A: czytnik ekranu czyta ostrzeżenie przy właściwym przycisku; układ na 360 px.
- B: brak migania starego błędu przy szybkiej zmianie dnia (sekwencja żądań z T15 bez zmian).
- D: `TimerPanel` nadal pokazuje „zapisano” / błędy jak w T12 (wynik `ok` bez zapisu).
