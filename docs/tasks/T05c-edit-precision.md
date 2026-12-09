# T05c — Edycja sesji zachowuje sekundy

**Status:** done (PR #21, review Architekta 2026-12-09)

## Cel

Zapis formularza sesji bez zmiany pola „Początek” lub „Koniec” zachowuje dokładny czas tego pola (z sekundami i ms). Edycja samej notatki sesji z timera zawsze się udaje.

## Kontekst

- Błąd z review T05b: `datetime-local` ma dokładność minuty, a `SessionForm` przelicza oba pola przy każdym zapisie. Sesja z timera traci sekundy: 10:41:10–10:41:50 → `rangeInvalid`; sesja zaczęta 10 s po końcu poprzedniej tego samego przedmiotu → `overlap`.
- Formularz i konwersje: `src/ui/sessions/SessionForm.tsx`, `src/ui/format.ts` (`toDateTimeLocalValue`, `fromDateTimeLocalValue`).
- Decyzja: `PLAN.md` → „Decyzje”, wiersz T05c.
- Skill: `vercel-react-best-practices`.

## Kontrakty

Bez zmian w API. Reguła w `SessionForm` przy „Zapisz”, osobno dla każdego pola czasu:

- wartość pola `=== toDateTimeLocalValue(initialValues.<pole>)` → wysyłany jest `initialValues.<pole>`;
- inaczej → `fromDateTimeLocalValue(wartość)` (nieczytelna → `rangeInvalid`, jak dotąd).

## Pliki

Zmień:

- `src/ui/sessions/SessionForm.tsx`
- `src/ui/sessions/SessionsPage.test.tsx`

## Ograniczenia

- Bez nowych zależności; `src/domain/`, `src/app/`, `src/storage/`, `src/ui/format.ts` bez zmian.
- Istniejące testy R1–R8 zielone bez zmian.

## Kryteria akceptacji

- [ ] `npm test` zielony; przypadki z tabeli mają własne testy z ID w nazwie.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` — 0 błędów.
- [ ] `git diff --stat main -- src/domain src/app src/storage src/ui/format.ts` — brak zmian.
- [ ] PR zawiera raport w formacie z `AGENTS.md` w opisie PR.

Dane testów: sesje z timera zapisane przez `repos.sessions.save` z `source: 'timer'`, czasy względem `clock` z sekundami.

| ID | Przypadek | Oczekiwany wynik |
| -- | --------- | ---------------- |
| R9 | sesja `clock − 2 h + 10 s` → `clock − 2 h + 50 s`; „Edytuj”, zmiana tylko notatki, „Zapisz” | rekord ma notatkę; `startedAt`, `endedAt` bez zmian (co do ms) |
| R10 | dwie sesje tego samego przedmiotu: `clock − 3 h + 10 s` → `clock − 2 h + 30 s` i `clock − 2 h + 40 s` → `clock − 1 h + 50 s`; edycja notatki drugiej | zapis bez błędu `overlap`; czasy obu sesji bez zmian |
| R11 | sesja jak w R9; zmiana pola „Koniec” na `toDateTimeLocalValue(clock − 1 h)`, „Zapisz” | `endedAt = fromDateTimeLocalValue(...)` (pełna minuta); `startedAt` bez zmian (z sekundami) |

## Review Focus

- Porównanie z wartością początkową pola, nie z bieżącą chwilą.
- Formularz dodawania: domyślne pola bez zmian wysyłają `now − 1 h` i `now` z ms (`endedAt ≤ now` nadal spełnione).
