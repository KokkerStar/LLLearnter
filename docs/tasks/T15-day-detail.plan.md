# T15 — plan wdrożenia

> Dla Budowniczego. Specyfikacja (cel, kontrakty, reguły, przypadki `T15-*`, ograniczenia, kryteria): [`T15-day-detail.md`](T15-day-detail.md). Plan mówi, w jakiej kolejności i jak sprawdzić każdy krok. Kroki 1–3 skillem `tdd`; kroki 4–6 skillami `vercel-react-best-practices` i `frontend-design`. Kroki odhaczaj w raporcie.

**Cel:** karta „Szczegóły dnia” — od `toLocalTime` i `dayDetail` w `src/domain/` przez `ActivityService.getDay` do wyboru komórki, klawiatury i odświeżania w `ActivityPage`.
**Stack:** TypeScript, React 19, `date-fns` + `@date-fns/tz`, Vitest, React Testing Library, `user-event`, `jsdom`.
**Środowisko:** PowerShell 5.1 — jedna komenda na linię (`AGENTS.md` → „Środowisko”).

## Zasady globalne

- Sygnatury i nazwy dokładnie jak w „Kontrakty” specyfikacji. Importy przez `./plik.ts` / `../warstwa/index.ts`.
- Nazwa testu zaczyna się od pełnego ID, np. `it('T15-D3: splits a session across midnight', ...)`.
- Stałe testów: `MIN`, `HOUR`, `clock = Date.UTC(2026, 5, 14, 12, 0)`, `newId` z licznika, `timeZone: () => 'Europe/Warsaw'`.
- Godziny i dni zawsze z `opts.timeZone` / `resolveTimeZone(deps)`; w UI bez `new Date(...).getHours()`.
- Raport w **opisie PR** (kryterium akceptacji). Otwórz PR na GitHubie, nie tylko gałąź.

## Krok 0: gałąź

- [ ] `git switch main` ; `git pull` ; `git switch -c t15-day-detail`
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie jako punkt wyjścia.

## Krok 1: domena — `toLocalTime`

**Pliki:** zmień `src/domain/time.ts`, `src/domain/time.test.ts`.

- [ ] Test T15-D1 → `npx vitest run src/domain/time.test.ts` → FAIL.
- [ ] `toLocalTime`: `format(new TZDate(instant, timeZone), 'HH:mm')` (wzór `toDateKey`).
- [ ] `npx vitest run src/domain` → PASS; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add local time formatting in user time zone`

## Krok 2: domena — `dayDetail`

**Pliki:** utwórz `src/domain/dayDetail.ts`, `src/domain/dayDetail.test.ts`; zmień `src/domain/index.ts`.

- [ ] Testy T15-D2–D7 (D7: porównanie z `dailySummaries(sessions, date, date, opts)[0].totalMs`).
- [ ] `npx vitest run src/domain/dayDetail.test.ts` → FAIL.
- [ ] `dayDetail`: dla każdej sesji `splitByDay(session, opts)` → część z `date === date` i `ms > 0`; `bySubjectMs` sumowane po `subjectId` → `subjectBreakdown`; `status` wg reguł; `start`/`end` przez `toDateKey` + `toLocalTime`; `note` tylko gdy jest (bez klucza `note: undefined`); sortowanie `startedAt`, potem `id`.
- [ ] `index.ts`: `export * from './dayDetail.ts';`
- [ ] `npx vitest run src/domain` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(domain): add day detail aggregation`

## Krok 3: app — `getDay`, `from`, `running`

**Pliki:** zmień `src/app/activity.ts`, `src/app/activity.test.ts`.

- [ ] Testy T15-A1, T15-A2; w A1 (T06) dopisz oczekiwane `from` i `running`, jeśli porównuje cały obiekt.
- [ ] `npx vitest run src/app/activity.test.ts` → FAIL.
- [ ] `getOverview`: `from` z `heatmapRange`; `running = sessions.some((s) => s.endedAt === undefined && s.pausedAt === undefined)`. `getDay` wg reguł.
- [ ] `npx vitest run src/app` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(app): add day detail to activity service`

## Krok 4: UI — karta dnia

**Pliki:** utwórz `src/ui/activity/DayDetailCard.tsx`, `src/ui/activity/DayDetailCard.test.tsx`.

- [ ] Komponent `DayDetailCard({ date, today, from, onSelect })` — props: wybrany dzień, `today`, `from` (granice „‹ ›”), `onSelect(date)`. Sam wczytuje `activity.getDay(date)` w `useEffect` z sekwencją żądań (wzór `ActivityPage`) i subskrybuje `activity.subscribe`; dodatkowo przyjmuje `refreshKey: number` (zmieniany przez rodzica co 60 s) jako zależność efektu.
- [ ] Nazwy dni tygodnia: tablica `['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']` indeksowana `weekdayIndex(date)` z domeny.
- [ ] Przedmioty przez `useSubjectList` (nazwa, kolor, „(archiwum)”, „Nieznany przedmiot” — jak `SummaryPage`).
- [ ] Testy T15-U2, U4, U7, U8 w `DayDetailCard.test.tsx` przez całe `App` (helper `renderApp` jak w `ActivityPage.test.tsx`); zapytania w `within(screen.getByRole('region', { name: /Szczegóły dnia/ }))` albo po nagłówku karty — wybierz jedno i opisz w raporcie.
- [ ] Karta jeszcze niepodpięta → testy FAIL; podpięcie i wspólny commit w kroku 5.

## Krok 5: UI — wybór dnia, klawiatura, odświeżanie

**Pliki:** zmień `src/ui/activity/ActivityPage.tsx`, `src/ui/activity/ActivityPage.test.tsx`.

- [ ] Testy T15-U1, U3, U5, U6 w `ActivityPage.test.tsx`; U5 z `vi.useFakeTimers({ shouldAdvanceTime: true })` i `vi.advanceTimersByTime(60_000)`, przywrócenie `vi.useRealTimers()` w `afterEach`.
- [ ] Stan `selected: DateKey | null`; `selectedDate = selected ?? overview.today`; reset do `null`, gdy `selected < overview.from`.
- [ ] Komórka: `<td data-level data-today>` + `<button type="button" className="heatmap-cell-btn" aria-pressed tabIndex onClick onKeyDown>` z tekstem „{data}: {czas}” w `visually-hidden`; `title` zostaje. Mapa `Map<DateKey, HTMLButtonElement>` w `useRef` (callback ref) do przenoszenia fokusu po strzałkach (`addDays` z domeny, granice `[from, today]`).
- [ ] Interwał: `useEffect` zależny od `overview?.running`; przy `true` `setInterval(60_000)` zwiększa `refreshKey` i wywołuje `load()` mapy; `clearInterval` w cleanup.
- [ ] Przewijanie do bieżącego tygodnia z T06 bez zmian (pierwsze wczytanie).
- [ ] `npx vitest run src/ui/activity` → PASS (T06 V1–V6 i nowe); `npm test` → PASS; `npm run typecheck` ; `npm run lint` → 0 błędów.
- [ ] Commit: `feat(ui): select heatmap day and show day detail card`

## Krok 6: style i sprawdzenie końcowe

**Pliki:** zmień `src/ui/styles.css`.

- [ ] `.heatmap-cell-btn`: wypełnia komórkę 12×12 px (`width/height: 100%`, `padding: 0`, `border: 0`, tło przezroczyste, `border-radius` jak komórka); `:focus-visible` z obrysem `--accent`; wybrana komórka (`[aria-pressed='true']`) z ramką 2 px odróżnialną od `data-today`. Rozmiar tabeli i przewijanie bez zmian.
- [ ] Karta: nagłówek z „‹ ›” w jednym wierszu (przyciski ≥ 44×44 px), listy z zawijaniem tekstu (`overflow-wrap: anywhere`); klasy z prefiksem `day-detail-`.
- [ ] `npm test` → wszystkie zielone; liczba testów w raporcie.
- [ ] `$env:TZ='America/Los_Angeles'` ; `npm test` ; `$env:TZ='Pacific/Kiritimati'` ; `npm test` ; `Remove-Item Env:TZ` → zielone.
- [ ] `npm run typecheck` ; `npm run lint` ; `npm run build` → 0 błędów.
- [ ] `Select-String -Path src/ui/*.ts*,src/ui/*/*.ts* -Exclude *.test.* -Pattern "storage/"` → brak wyników.
- [ ] `git diff --stat main -- src/main.tsx vite.config.ts src/storage src/domain/summary.ts src/domain/session.ts src/domain/activity.ts src/domain/calendar.ts src/app/sessions.ts src/app/timer.ts src/ui/timer src/ui/sessions src/ui/subjects src/ui/summary src/ui/goals src/ui/topics src/ui/data` → brak wyniku.
- [ ] `git ls-files --eol src` → same `i/lf`.
- [ ] Ręcznie (`npm run build` ; `npm run preview`, 360 px i desktop) wg kryteriów akceptacji; wynik w raporcie.
- [ ] Commit: `feat(ui): style day detail card`
- [ ] Push gałęzi `t15-day-detail` i **PR do `main` z raportem w formacie `AGENTS.md` w opisie PR**; w „Kryteria akceptacji” lista T15-D1–D7, T15-A1–A2, T15-U1–U8 z nazwami testów.
