import { useEffect, useState } from 'react';
import type { WeekTotals } from '../../app/index.ts';
import {
  GOAL_HISTORY_WEEKS,
  goalHistory,
  goalProgress,
  type DateKey,
  type GoalHistory,
  type GoalWeek,
  type PastWeek,
  type Subject,
} from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey, formatDuration } from '../format.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const EMPTY_GOALS_MESSAGE = 'Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.';
const ACHIEVED_LABEL = 'Cel osiągnięty';
const EMPTY_HISTORY_MESSAGE = 'Brak zakończonych tygodni.';
const HISTORY_NOTE_MESSAGE = 'Historia według obecnego celu.';

type GoalsData = {
  week: WeekTotals;
  pastWeeks: PastWeek[];
};

function formatShortDate(date: DateKey): string {
  const [, month, day] = date.split('-');
  return `${day}.${month}`;
}

function formatGoalWeekLabel(week: GoalWeek, goalMs: number): string {
  const status = week.met ? 'osiągnięty' : 'nieosiągnięty';
  return `${formatShortDate(week.from)}–${formatDateKey(week.to)}: ${formatDuration(week.doneMs)} / ${formatDuration(goalMs)}, ${status}`;
}

export function WeeklyGoalsPage() {
  const { goals } = useAppServices();
  const { subjects, error: subjectsLoadError } = useSubjectList();

  const [data, setData] = useState<GoalsData | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void Promise.all([goals.getWeek(), goals.getPastWeeks(GOAL_HISTORY_WEEKS)])
        .then(([nextWeek, nextPastWeeks]) => {
          if (!cancelled && seq === requestSeq) {
            setData({ week: nextWeek, pastWeeks: nextPastWeeks });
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
    const unsubscribe = goals.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [goals]);

  const subjectById = new Map<string, Subject>();
  for (const subject of subjects) {
    subjectById.set(subject.id, subject);
  }

  const hasLoadError = loadError || subjectsLoadError;
  const week = data?.week ?? null;
  const items = week ? goalProgress(subjects, week.bySubjectMs) : [];

  const historyBySubjectId = new Map<string, GoalHistory>();
  if (data) {
    for (const entry of goalHistory(subjects, data.pastWeeks)) {
      historyBySubjectId.set(entry.subjectId, entry);
    }
  }

  return (
    <section className="goals-section" aria-labelledby="goals-heading">
      <h2 className="section-heading" id="goals-heading">
        Cele tygodniowe
      </h2>

      {hasLoadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : null}

      {week ? (
        <div className="goals-card">
          <p className="goals-range">
            {`Tydzień ${formatDateKey(week.from)}–${formatDateKey(week.to)}`}
          </p>

          {items.length === 0 ? (
            <p className="goals-empty">{EMPTY_GOALS_MESSAGE}</p>
          ) : (
            <>
              <ul className="goals-list" aria-label="Postęp celów">
                {items.map((item) => {
                  const subject = subjectById.get(item.subjectId);
                  if (!subject) {
                    return null;
                  }

                  const percent = Math.round(item.ratio * 100);
                  const ariaValueNow = Math.min(100, percent);
                  const barWidth = `${Math.min(item.ratio, 1) * 100}%`;
                  const history = historyBySubjectId.get(item.subjectId);

                  return (
                    <li className="goals-item" key={item.subjectId}>
                      <div className="goals-item-row">
                        <span className="goals-subject">
                          <span
                            className="subject-color-dot"
                            aria-hidden="true"
                            style={{ backgroundColor: subject.color }}
                          />
                          <span className="goals-subject-name">{subject.name}</span>
                        </span>
                        <span className="goals-subject-values">
                          <span className="goals-subject-duration">
                            {`${formatDuration(item.doneMs)} / ${formatDuration(item.goalMs)}`}
                          </span>
                          <span className="goals-subject-percent">{`${percent}%`}</span>
                        </span>
                      </div>

                      <div
                        className="goals-bar-track"
                        role="progressbar"
                        aria-label={subject.name}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={ariaValueNow}
                      >
                        <div
                          className="goals-bar-fill"
                          style={{ width: barWidth, backgroundColor: subject.color }}
                        />
                      </div>

                      {item.ratio >= 1 ? <p className="goals-achieved">{ACHIEVED_LABEL}</p> : null}

                      {history ? (
                        history.weeks.length === 0 ? (
                          <p className="goals-history-count">{EMPTY_HISTORY_MESSAGE}</p>
                        ) : (
                          <div className="goals-history">
                            <ol
                              className="goals-history-list"
                              aria-label={`Historia: ${subject.name}`}
                            >
                              {history.weeks.map((goalWeek) => {
                                const label = formatGoalWeekLabel(goalWeek, history.goalMs);
                                return (
                                  <li
                                    className="goals-history-mark"
                                    key={goalWeek.from}
                                    title={label}
                                    style={{
                                      borderColor: subject.color,
                                      backgroundColor: goalWeek.met ? subject.color : 'transparent',
                                    }}
                                  >
                                    <span className="visually-hidden">{label}</span>
                                  </li>
                                );
                              })}
                            </ol>
                            <span className="goals-history-count">
                              {`Ostatnie tygodnie: ${history.metCount} z ${history.weeks.length}`}
                            </span>
                          </div>
                        )
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <p className="goals-history-note">{HISTORY_NOTE_MESSAGE}</p>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
