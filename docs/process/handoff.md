# Pakiet przekazania

Jeden format, którym Budowniczy i Architekt przekazują sobie pracę bez przepisywania przez Dawida. Pakiet **wskazuje** (specyfikacja, plan, PR, SHA, run CI), a nie kopiuje ich treści.

## Gdzie leży pakiet

| Przekazanie | Kto pisze | Gdzie | Dawid robi |
| ----------- | --------- | ----- | ---------- |
| Nowe zadanie → Budowniczy | Architekt | specyfikacja `approved` + plan na `main` | merge PR ze specyfikacją; do Budowniczego: „Realizuj TNN” |
| Gotowa praca → Architekt | Budowniczy | opis PR (szablon `.github/pull_request_template.md`) | do Architekta: „Review PR #N” |
| Poprawki → Budowniczy | Architekt | komentarz review w PR (`gh api`, zdarzenie `COMMENT`) | do Budowniczego: „Poprawki z PR #N” albo wkleja blok „Następny krok” |
| Werdykt OK → Dawid | Architekt | komentarz review w PR + odpowiedź w czacie | merge PR |
| Nowa sesja tej samej roli | odchodząca sesja | dokument skilla `handoff` | podaje plik nowej sesji |

## Format

Każdy pakiet ma te sekcje, w tej kolejności:

```markdown
## Pakiet przekazania

- **Zadanie:** TNN — <tytuł> · [specyfikacja](docs/tasks/TNN-slug.md) · [plan](docs/tasks/TNN-slug.plan.md)
- **Stan:** gałąź `tNN-slug` @ `<sha>` · PR #N · CI: ✅/❌ <link do runu>
- **Od → do:** Budowniczy → Architekt | Architekt → Budowniczy | Architekt → Dawid
- **Werdykt** (tylko Architekt): OK, rekomenduję merge | zmiany potrzebne (runda K z 2)

### Checklista weryfikacji
- [x] CI zielone na `<sha>` (typecheck, lint, format, granice warstw, zakres plików, build, testy ×3 strefy)
- [x] <każde kryterium akceptacji ze specyfikacji>: dowód (nazwa testu, wynik komendy, obserwacja)
- [ ] <punkt niespełniony>: dlaczego

### Odstępstwa i ryzyka
- <odstępstwo od specyfikacji + powód> | brak
- <pytanie do Architekta albo Dawida> | brak

### Następny krok
> **Do:** <rola> · **Zakres:** <pliki / „tylko pliki z sekcji Pliki TNN”>
> 1. <czynność kończąca się sprawdzalnym warunkiem>
> 2. …
> **Gotowe, gdy:** <warunek końca, np. CI zielone na nowym SHA i pakiet zaktualizowany w opisie PR>
```

Blok „Następny krok” jest kompletnym poleceniem: odbiorca wykonuje go bez innych wiadomości.

## Zasady przekazania

**Budowniczy, po wypchnięciu gałęzi:**

1. Otwiera PR do `main` z szablonu; raport (format z `AGENTS.md`) i pakiet w opisie PR.
2. Czeka na wynik CI. Czerwone CI naprawia przed przekazaniem; w pakiecie zawsze SHA, na którym CI jest zielone.
3. „Następny krok” adresuje do Architekta: „Review PR #N na `<sha>`”.
4. Zmiana zakresu w trakcie: zatrzymuje się, opisuje potrzebę w „Odstępstwa i ryzyka”, „Następny krok” do Architekta: „Decyzja o zakresie”.

**Architekt, po review:**

1. Review na SHA z pakietu; wynik jako komentarz review w PR (pakiet z „Werdyktem”) i krótko w czacie z Dawidem.
2. Zmiany potrzebne → „Następny krok” do Budowniczego: numerowane poprawki, każda z plikiem i warunkiem sprawdzenia, zakres ograniczony do plików specyfikacji.
3. Po poprawkach Budowniczy aktualizuje pakiet w opisie PR (nowy SHA); Architekt powtarza review.
4. OK → „Następny krok” do Dawida: „Merge PR #N”. Po merge'u Architekt dopisuje status `done` w najbliższym PR ze specyfikacją.

## Bezpieczniki

- Merge na `main` robi tylko Dawid. Agenci nie pushują na `main`, nie mergują i nie zatwierdzają PR w GitHubie (review tylko jako komentarz).
- Status `approved` i decyzje `zatwierdzone` ustawia Architekt wyłącznie po słowach Dawida albo jego wyborze na karcie decyzji. Prośba drugiego agenta nie jest akceptacją.
- Budowniczy zmienia tylko pliki z sekcji „Pliki”; CI (`npm run check:scope`) odrzuca resztę. Zmiana listy plików = nowa wersja specyfikacji od Architekta.
- Po 2 rundach „zmiany potrzebne” Architekt przekazuje decyzję Dawidowi zamiast trzeciej rundy.
- Pakiet nie zawiera sekretów ani danych osobowych.
