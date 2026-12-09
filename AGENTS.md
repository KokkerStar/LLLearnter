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
2. Dawid akceptuje → status `approved`. Budowniczy bierze tylko zadania `approved`.
3. Budowniczy realizuje zadanie na osobnej gałęzi, otwiera PR i dołącza raport.
4. Architekt robi review względem kryteriów akceptacji → poprawki albo rekomendacja merge. Merge robi Dawid.
5. Decyzja, która zmienia architekturę, model danych lub zakres → wpis w `PLAN.md` (sekcja „Decyzje”) w tym samym PR.

Zmiana zakresu w trakcie zadania: Budowniczy zatrzymuje się i opisuje potrzebę w raporcie (sekcja „Pytania”); Architekt aktualizuje specyfikację.

### Format specyfikacji zadania

Plik `docs/tasks/TNN-<slug>.md`, sekcje w tej kolejności:

- **Status** — `proposed` | `approved` | `done`.
- **Cel** — jedno–dwa zdania: jaki efekt istnieje po zadaniu.
- **Kontekst** — wskaźniki do `PLAN.md` / innych plików; bez kopiowania ich treści.
- **Pliki** — pełna lista plików do utworzenia/zmiany. Wszystko poza listą pozostaje nietknięte.
- **Ograniczenia** — twarde granice (biblioteki, API, czego nie ruszać).
- **Kryteria akceptacji** — lista sprawdzalnych warunków (komenda + oczekiwany wynik albo obserwowalne zachowanie). Zadanie jest skończone, gdy każdy punkt jest spełniony.

### Format raportu Budowniczego

W opisie PR:

- **Zrobione** — co powstało, lista zmienionych plików.
- **Kryteria akceptacji** — każdy punkt ze specyfikacji: ✅/❌ + dowód (wynik komendy, test).
- **Odstępstwa** — każde odejście od specyfikacji z powodem (albo „brak”).
- **Pytania / ryzyka** — rzeczy do decyzji Architekta lub Dawida (albo „brak”).

### Format odpowiedzi Architekta na zadanie

Cel i kontekst / Proponowane decyzje / Zadanie dla Budowniczego / Ryzyka i otwarte pytania.

## Skille

Skille projektu leżą w `.claude/skills/`.

- **writing-for-agents** — stosuj do każdego dokumentu czytanego przez agenta: `AGENTS.md`, `PLAN.md`, specyfikacje zadań, prompty dla Budowniczego. Zwięźle, pozytywnie sformułowane zachowanie docelowe, każdy krok kończy sprawdzalne kryterium, jedno źródło prawdy (wskaźnik zamiast kopii).
- **find-skills** — uruchom przed wyborem biblioteki, wzorca lub architektury oraz przy nietypowym problemie: `npx skills find <zapytanie>` i ranking [skills.sh](https://skills.sh/). Rekomenduj skille z 1K+ instalacji i z zaufanych źródeł; znaleziony skill wpisz do zadania w sekcji „Kontekst”. Instalacja nowego skilla do repo wymaga akceptacji Dawida.

Kandydaci do dodania (czekają na decyzję o stacku): lista w [`PLAN.md`](PLAN.md#skille-kandydaci).

## Zasady jakości

- **Domena oddzielona od UI.** Modele, reguły i agregacje (heatmapa, podsumowania, streak) to czyste funkcje w warstwie domenowej, testowane jednostkowo, bez importów UI i storage.
- **Storage za repozytorium.** UI i domena korzystają z interfejsów repozytoriów; konkretna baza jest wymienialną implementacją.
- **Jeden model danych.** `Subject`, `StudySession`, `DailySummary` zgodnie z `PLAN.md`; nowe pole albo typ → najpierw wpis w `PLAN.md`.
- **Przypadki brzegowe obsłużone jawnie i pokryte testami:** pusty stan (brak przedmiotów/sesji), dzień z 0 minut, granica dnia i strefa czasowa (sesja przez północ, zmiana czasu DST), usunięcie przedmiotu z sesjami, bardzo długa sesja. Reguły dla każdego: `PLAN.md`, sekcja „Przypadki brzegowe”.
- **Małe zmiany.** Jedno zadanie = jeden PR, który przechodzi lint, typecheck i testy.
