import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HEATMAP_WEEKS, type ActivityOverview } from '../../app/index.ts';
import type { HeatmapColumn } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey, formatDuration } from '../format.ts';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const EMPTY_STATE_MESSAGE = 'Brak aktywności. Uruchom timer albo dodaj sesję ręcznie.';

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

export function ActivityPage() {
  const { activity } = useAppServices();
  const [overview, setOverview] = useState<ActivityOverview | null>(null);
  const [loadError, setLoadError] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);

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
  }, [activity]);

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

  return (
    <section className="activity-section" aria-labelledby="activity-heading">
      <h2 className="section-heading" id="activity-heading">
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
            <div className="activity-stat">
              <dt className="activity-stat-label">Obecna seria</dt>
              <dd className="activity-stat-value">{formatDays(overview.currentStreak)}</dd>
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
                        return (
                          <td
                            key={cell.date}
                            className="heatmap-cell"
                            data-level={cell.level}
                            data-today={cell.date === overview.today ? 'true' : undefined}
                            title={label}
                          >
                            <span className="visually-hidden">{label}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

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
