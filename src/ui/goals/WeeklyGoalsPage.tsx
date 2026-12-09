import { useEffect, useState } from 'react';
import type { WeekTotals } from '../../app/index.ts';
import { goalProgress, type Subject } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey, formatDuration } from '../format.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const EMPTY_GOALS_MESSAGE = 'Ustaw cel tygodniowy przy przedmiocie, aby śledzić postęp.';
const ACHIEVED_LABEL = 'Cel osiągnięty';

export function WeeklyGoalsPage() {
  const { goals } = useAppServices();
  const { subjects, error: subjectsLoadError } = useSubjectList();

  const [week, setWeek] = useState<WeekTotals | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void goals
        .getWeek()
        .then((nextWeek) => {
          if (!cancelled && seq === requestSeq) {
            setWeek(nextWeek);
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
  const items = week ? goalProgress(subjects, week.bySubjectMs) : [];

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
            <ul className="goals-list" aria-label="Postęp celów">
              {items.map((item) => {
                const subject = subjectById.get(item.subjectId);
                if (!subject) {
                  return null;
                }

                const percent = Math.round(item.ratio * 100);
                const ariaValueNow = Math.min(100, percent);
                const barWidth = `${Math.min(item.ratio, 1) * 100}%`;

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
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
