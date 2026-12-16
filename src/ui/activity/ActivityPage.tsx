import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { HEATMAP_WEEKS, type ActivityOverview } from '../../app/index.ts';
import { addDays, type DateKey, type HeatmapColumn } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey, formatDuration } from '../format.ts';
import { DayDetailCard } from './DayDetailCard.tsx';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const EMPTY_STATE_MESSAGE = 'Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.';
const LIVE_REFRESH_MS = 60_000;

const WEEKDAYS = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'] as const;
const MONTHS = [
  'sty',
  'lut',
  'mar',
  'kwi',
  'maj',
  'cze',
  'lip',
  'sie',
  'wrz',
  'paź',
  'lis',
  'gru',
] as const;

const LEGEND_LEVELS = [
  { level: 0, title: '< 1 min' },
  { level: 1, title: '1–29 min' },
  { level: 2, title: '30–59 min' },
  { level: 3, title: '1–2 h' },
  { level: 4, title: '≥ 2 h' },
] as const;

function formatDays(count: number): string {
  return count === 1 ? '1 dzień' : `${count} dni`;
}

function getColumnMonthLabel(column: HeatmapColumn): string | null {
  for (const cell of column) {
    if (cell && cell.date.endsWith('-01')) {
      const monthIndex = Number(cell.date.slice(5, 7)) - 1;
      return MONTHS[monthIndex] ?? null;
    }
  }
  return null;
}

function getColumnKey(column: HeatmapColumn, colIndex: number): string {
  for (const cell of column) {
    if (cell) {
      return cell.date;
    }
  }
  return `col-${colIndex}`;
}

function getTodayTotalMs(overview: ActivityOverview): number {
  for (let col = overview.columns.length - 1; col >= 0; col -= 1) {
    const column = overview.columns[col];
    if (!column) {
      continue;
    }
    for (const cell of column) {
      if (cell && cell.date === overview.today) {
        return cell.totalMs;
      }
    }
  }
  return 0;
}

export function ActivityPage() {
  const { activity } = useAppServices();
  const [overview, setOverview] = useState<ActivityOverview | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<DateKey | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);
  const cellButtonsRef = useRef<Map<DateKey, HTMLButtonElement>>(new Map());

  const isRunning = overview?.running ?? false;

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void activity
        .getOverview(HEATMAP_WEEKS)
        .then((nextOverview) => {
          if (!cancelled && seq === requestSeq) {
            setOverview(nextOverview);
            setLoadError(false);
            setSelected((prev) => (prev !== null && prev < nextOverview.from ? null : prev));
          }
        })
        .catch(() => {
          if (!cancelled && seq === requestSeq) {
            setLoadError(true);
          }
        });
    }

    load();
    const unsubscribe = activity.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activity, refreshKey]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const intervalId = window.setInterval(() => {
      setRefreshKey((current) => current + 1);
    }, LIVE_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isRunning]);

  useLayoutEffect(() => {
    if (!overview || didInitialScrollRef.current) {
      return;
    }
    const container = scrollRef.current;
    if (container) {
      container.scrollLeft = container.scrollWidth;
      didInitialScrollRef.current = true;
    }
  }, [overview]);

  const isEmpty = overview !== null && overview.totalMs === 0 && overview.longestStreak === 0;
  const todayTotalMs = overview ? getTodayTotalMs(overview) : 0;
  const selectedDate: DateKey | null = overview
    ? selected !== null && selected >= overview.from && selected <= overview.today
      ? selected
      : overview.today
    : null;

  function handleSelectDate(date: DateKey) {
    if (!overview || date < overview.from || date > overview.today) {
      return;
    }
    setSelected(date === overview.today ? null : date);
  }

  function handleCellKeyDown(event: KeyboardEvent<HTMLButtonElement>, date: DateKey) {
    if (!overview) {
      return;
    }

    let delta: number;
    if (event.key === 'ArrowUp') {
      delta = -1;
    } else if (event.key === 'ArrowDown') {
      delta = 1;
    } else if (event.key === 'ArrowLeft') {
      delta = -7;
    } else if (event.key === 'ArrowRight') {
      delta = 7;
    } else {
      return;
    }

    event.preventDefault();
    const nextDate = addDays(date, delta);
    if (nextDate < overview.from || nextDate > overview.today) {
      return;
    }
    setSelected(nextDate === overview.today ? null : nextDate);
    cellButtonsRef.current.get(nextDate)?.focus();
  }

  return (
    <section className="activity-section activity-hero" aria-labelledby="activity-heading">
      <h2 className="section-heading activity-hero-heading" id="activity-heading">
        Aktywność
      </h2>

      {loadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : null}

      {overview ? (
        <>
          <dl className="activity-stats">
            <div className="activity-stat activity-stat-primary">
              <dt className="activity-stat-label">Obecna seria</dt>
              <dd className="activity-stat-value">{formatDays(overview.currentStreak)}</dd>
            </div>
            <div className="activity-stat activity-stat-today">
              <dt className="activity-stat-label">Dziś</dt>
              <dd className="activity-stat-value">{formatDuration(todayTotalMs)}</dd>
            </div>
            <div className="activity-stat">
              <dt className="activity-stat-label">Najdłuższa seria</dt>
              <dd className="activity-stat-value">{formatDays(overview.longestStreak)}</dd>
            </div>
            <div className="activity-stat">
              <dt className="activity-stat-label">Aktywne dni</dt>
              <dd className="activity-stat-value">{overview.activeDays}</dd>
            </div>
            <div className="activity-stat">
              <dt className="activity-stat-label">Łącznie</dt>
              <dd className="activity-stat-value">{formatDuration(overview.totalMs)}</dd>
            </div>
          </dl>

          {isEmpty ? <p className="empty-state">{EMPTY_STATE_MESSAGE}</p> : null}

          <div className="activity-card">
            <div
              className="heatmap-scroll"
              ref={scrollRef}
              tabIndex={0}
              role="region"
              aria-label="Mapa aktywności"
            >
              <table className="heatmap-table">
                <caption className="visually-hidden">Aktywność w ostatnich 53 tygodniach</caption>
                <thead>
                  <tr>
                    <td className="heatmap-corner" />
                    {overview.columns.map((column, colIndex) => {
                      const monthLabel = getColumnMonthLabel(column);
                      const key = getColumnKey(column, colIndex);
                      return monthLabel ? (
                        <th key={key} className="heatmap-month" scope="col">
                          {monthLabel}
                        </th>
                      ) : (
                        <td key={key} className="heatmap-month-spacer" />
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {WEEKDAYS.map((weekday, row) => (
                    <tr key={weekday}>
                      <th className="heatmap-weekday" scope="row">
                        {weekday}
                      </th>
                      {overview.columns.map((column, colIndex) => {
                        const cell = column[row];
                        if (!cell) {
                          return <td key={`empty-${colIndex}`} className="heatmap-empty" />;
                        }
                        const label = `${formatDateKey(cell.date)}: ${formatDuration(cell.totalMs)}`;
                        const isSelected = cell.date === selectedDate;
                        return (
                          <td
                            key={cell.date}
                            className="heatmap-cell"
                            data-level={cell.level}
                            data-today={cell.date === overview.today ? 'true' : undefined}
                            title={label}
                          >
                            <button
                              ref={(element) => {
                                if (element) {
                                  cellButtonsRef.current.set(cell.date, element);
                                } else {
                                  cellButtonsRef.current.delete(cell.date);
                                }
                              }}
                              type="button"
                              className="heatmap-cell-btn"
                              aria-pressed={isSelected}
                              tabIndex={isSelected ? 0 : -1}
                              onClick={() => handleSelectDate(cell.date)}
                              onKeyDown={(event) => handleCellKeyDown(event, cell.date)}
                            >
                              <span className="visually-hidden">{label}</span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedDate ? (
              <DayDetailCard
                date={selectedDate}
                today={overview.today}
                from={overview.from}
                refreshKey={refreshKey}
                onSelect={handleSelectDate}
              />
            ) : null}

            <div className="heatmap-legend">
              <span className="heatmap-legend-label">Mniej</span>
              <div className="heatmap-legend-swatches">
                {LEGEND_LEVELS.map((item) => (
                  <span
                    key={item.level}
                    className="heatmap-swatch"
                    data-level={item.level}
                    title={item.title}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <span className="heatmap-legend-label">Więcej</span>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
