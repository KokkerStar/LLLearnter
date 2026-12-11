<!-- Budowniczy: raport (AGENTS.md) + pakiet przekazania (docs/process/handoff.md). Wskazuj pliki i SHA, nie kopiuj specyfikacji. -->

## Zrobione

-

## Kryteria akceptacji

- ✅/❌ <kryterium ze specyfikacji>: <dowód>

## Odstępstwa

brak

## Pytania / ryzyka

brak

## Pakiet przekazania

- **Zadanie:** TNN — <tytuł> · [specyfikacja](docs/tasks/TNN-slug.md) · [plan](docs/tasks/TNN-slug.plan.md)
- **Stan:** gałąź `tNN-slug` @ `<sha>` · CI: ✅/❌ <link do runu>
- **Od → do:** Budowniczy → Architekt

### Checklista weryfikacji

- [ ] CI zielone na `<sha>` (typecheck, lint, format, granice warstw, zakres plików, build, testy ×3 strefy)
- [ ] Ręczne sprawdzenie z kryteriów akceptacji (360 px i desktop) opisane wyżej

### Następny krok

> **Do:** Architekt · **Zakres:** review PR na `<sha>`
> 1. Sprawdź zgodność ze specyfikacją i planem TNN oraz „Review Focus”.
> **Gotowe, gdy:** w PR jest komentarz review z werdyktem i blokiem „Następny krok”.
