# AGENTS.md — Study Tracker (LLLearnter)

Wspólne reguły dla wszystkich agentów w repo. Język pracy: polski (kod, identyfikatory i commity po angielsku).

## Produkt

Aplikacja wspierająca regularną naukę: timer sesji nauki per przedmiot, heatmapa aktywności (jak w GitHubie), zarządzanie przedmiotami, podsumowania czasu. Zakres MVP, model danych, stack i decyzje: [`PLAN.md`](PLAN.md) — czytaj przed każdym zadaniem.

## Role

- **Człowiek (Dawid)** — akceptuje decyzje architektoniczne, kierunek produktu i start kolejnych etapów. Decyzja jest wiążąca dopiero po jego akceptacji.
- **Architekt** — projektuje architekturę, modele danych i kontrakty; dzieli pracę na małe zadania; pisze specyfikacje w `docs/tasks/`; robi review raportów i diffów Budowniczego (zgodność ze specyfikacją, przypadki brzegowe). Kod produkcyjny pisze Budowniczy; Architekt dostarcza specyfikacje i review.
- **Budowniczy** — realizuje jedno zadanie naraz, dokładnie w zakresie specyfikacji i tylko w wskazanych plikach; kończy raportem.

## Przepływ pracy

1. Architekt pisze zadanie `docs/tasks/TNN-<slug>.md` w formacie specyfikacji (niżej). Status `proposed`.
2. Dawid akceptuje: merge PR ze specyfikacją o statusie `approved` albo zmiana statusu na jego prośbę. Budowniczy bierze tylko zadania `approved`, które są na `main`.
3. Budowniczy realizuje zadanie na osobnej gałęzi, otwiera PR i dołącza raport.
4. Architekt robi review względem kryteriów akceptacji → poprawki albo rekomendacja merge. Merge robi Dawid.
5. Decyzja, która zmienia architekturę, model danych lub zakres → wpis w `PLAN.md` (sekcja „Decyzje”) w tym samym PR.

Zmiana zakresu w trakcie zadania: Budowniczy zatrzymuje się i opisuje potrzebę w raporcie (sekcja „Pytania”); Architekt aktualizuje specyfikację.

### Format specyfikacji zadania

Plik `docs/tasks/TNN-<slug>.md`, sekcje w tej kolejności:

- **Status** — `proposed` | `approved` | `done`.
- **Cel** — jedno–dwa zdania: jaki efekt istnieje po zadaniu.
- **Kontekst** — wskaźniki do `PLAN.md` / innych plików; bez kopiowania ich treści.
- **Kroki** (opcjonalnie) — kolejne kroki, każdy kończy sprawdzalny warunek.
- **Kontrakty** (opcjonalnie) — sygnatury i reguły publicznego API; Budowniczy implementuje je bez zmian.
- **Pliki** — pełna lista plików do utworzenia/zmiany. Wszystko poza listą pozostaje nietknięte.
- **Ograniczenia** — twarde granice (biblioteki, API, czego nie ruszać).
- **Kryteria akceptacji** — lista sprawdzalnych warunków (komenda + oczekiwany wynik albo obserwowalne zachowanie). Zadanie jest skończone, gdy każdy punkt jest spełniony.
- **Review Focus** (opcjonalnie) — ryzyka, które Architekt sprawdza w review.

### Format raportu Budowniczego

W opisie PR:

- **Zrobione** — co powstało, lista zmienionych plików.
- **Kryteria akceptacji** — każdy punkt ze specyfikacji: ✅/❌ + dowód (wynik komendy, test).
- **Odstępstwa** — każde odejście od specyfikacji z powodem (albo „brak”).
- **Pytania / ryzyka** — rzeczy do decyzji Architekta lub Dawida (albo „brak”).

### Format odpowiedzi Architekta na zadanie

Cel i kontekst / Proponowane decyzje / Zadanie dla Budowniczego / Ryzyka i otwarte pytania.

## Skille

Skille projektu leżą w `.claude/skills/`. Kto, kiedy i po co:

| Skill | Kto | Kiedy |
| ----- | --- | ----- |
| `writing-for-agents` | Architekt | każdy dokument czytany przez agenta: `AGENTS.md`, `PLAN.md`, specyfikacje, prompty dla Budowniczego |
| `writing-plans` | Architekt | rozbicie etapu na zadania: mapa plików, rozmiar zadania, „Review Focus” |
| `find-skills` | obaj | przed wyborem biblioteki, wzorca lub architektury i przy nietypowym problemie |
| `tdd` | Budowniczy | każda zmiana w `src/domain/` i `src/storage/`: najpierw test czerwony, potem zielony |
| `vercel-react-best-practices` | Budowniczy, Architekt w review | komponenty i hooki w `src/ui/` |
| `frontend-design` | Budowniczy | nowy widok lub zmiana wyglądu w `src/ui/` |
| `handoff` | Architekt | przekazanie pracy nowej sesji: dokument z datą, wskaźniki zamiast kopii, sugerowane skille; wywołanie tylko ręczne |

Dopasowanie do naszego workflow:

- **writing-plans** — specyfikacja w `docs/tasks/TNN-<slug>.md` (format niżej); plan wdrożenia krok po kroku, gdy zadanie go potrzebuje, w `docs/tasks/TNN-<slug>.plan.md` (wskaźnik w sekcji „Kroki” specyfikacji). Kod w specyfikacji: sygnatury, typy i przypadki testowe; implementację pisze Budowniczy. Odwołania skilla do `superpowers:*` i `docs/superpowers/plans/` pomijamy.
- **vercel-react-best-practices** — stosuj reguły dla React SPA; reguły Next.js / server (`server-*`, RSC) pomijamy.
- **frontend-design** — MVP: prosty, czytelny, responsywny UI (telefon + desktop); jeden spójny motyw, bez dodatkowych bibliotek UI bez decyzji w `PLAN.md`.
- **find-skills** — `npx skills find <zapytanie>` i [skills.sh](https://skills.sh/). Rekomenduj skille z 1K+ instalacji z zaufanych źródeł; znaleziony skill wpisz w sekcji „Kontekst” zadania. Dodanie skilla do repo wymaga akceptacji Dawida i wpisu w tabeli powyżej.

Kandydaci na później: [`PLAN.md`](PLAN.md#skille-kandydaci).

## Środowisko

- Budowniczy: Windows + PowerShell 5.1. Komendy w specyfikacjach piszemy w składni PowerShell 5.1: jedna komenda na linię albo separator `;`, pliki tekstowe przez edytor lub `Set-Content -Encoding ascii`/`utf8`.
- Końce linii: LF, wymuszone przez `.gitattributes`.
- Node.js w wersji z `.nvmrc`, zarządzany przez `fnm` (instalacja: `docs/tasks/T01-scaffold.md`, krok 0). Komendy projektu: skrypty w `package.json`; skrypty npm piszemy przenośnie (npm na Windows uruchamia je w `cmd.exe`: bez `rm -rf`, `export`, `cp`).

## Zasady jakości

- **Domena oddzielona od UI.** Modele, reguły i agregacje (heatmapa, podsumowania, streak) to czyste funkcje w warstwie domenowej, testowane jednostkowo, bez importów UI i storage.
- **Storage za repozytorium.** UI i domena korzystają z interfejsów repozytoriów; konkretna baza jest wymienialną implementacją.
- **Jeden model danych.** `Subject`, `StudySession`, `DailySummary` zgodnie z `PLAN.md`; nowe pole albo typ → najpierw wpis w `PLAN.md`.
- **Przypadki brzegowe obsłużone jawnie i pokryte testami:** pusty stan (brak przedmiotów/sesji), dzień z 0 minut, granica dnia i strefa czasowa (sesja przez północ, zmiana czasu DST), usunięcie przedmiotu z sesjami, bardzo długa sesja. Reguły dla każdego: `PLAN.md`, sekcja „Przypadki brzegowe”.
- **Małe zmiany.** Jedno zadanie = jeden PR, który przechodzi lint, typecheck i testy.
