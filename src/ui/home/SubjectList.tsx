import type React from 'react';
import { useEffect, useState } from 'react';
import type { SummaryOverview, WeekTotals } from '../../app/index.ts';
import type { StudySession } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDuration } from '../format.ts';
import { routeHref } from '../navigation.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const EMPTY_SUBJECTS_MESSAGE = 'Dodaj przedmiot, aby zacząć.';

type SubjectListData = {
  overview: SummaryOverview;
  week: WeekTotals;
  activeSession: StudySession | undefined;
};

type SubjectListProps = {
  onAddSubject: () => void;
};

export function SubjectList({ onAddSubject }: SubjectListProps): React.JSX.Element {
  const { summary, goals, timer, sessions } = useAppServices();
  const { subjects, loaded: subjectsLoaded, error: subjectsLoadError } = useSubjectList();

  const [data, setData] = useState<SubjectListData | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void Promise.all([summary.getOverview(), goals.getWeek(), timer.getActive()])
        .then(([overview, week, activeSession]) => {
          if (!cancelled && seq === requestSeq) {
            setData({ overview, week, activeSession });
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
    const unsubscribe = sessions.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [summary, goals, timer, sessions]);

  const activeSubjects = subjects.filter((item) => item.archivedAt === undefined);
  const hasLoadError = subjectsLoadError || loadError;

  return (
    <section className="home-subjects-section" aria-labelledby="home-subjects-heading">
      <h2 className="section-heading" id="home-subjects-heading">
        Twoje przedmioty
      </h2>

      {hasLoadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : null}

      {subjectsLoaded && !hasLoadError && activeSubjects.length === 0 ? (
        <div className="empty-state home-subjects-empty">
          <p className="home-subjects-empty-text">{EMPTY_SUBJECTS_MESSAGE}</p>
          <button className="btn btn-primary" type="button" onClick={onAddSubject}>
            Dodaj przedmiot
          </button>
        </div>
      ) : null}

      {activeSubjects.length > 0 ? (
        <ul className="home-subject-list">
          {activeSubjects.map((subject) => {
            const todayMs = data?.overview.today.bySubjectMs[subject.id] ?? 0;
            const weekMs = data?.week.bySubjectMs[subject.id] ?? 0;
            const isRunning = data?.activeSession?.subjectId === subject.id;
            const weekText =
              subject.weeklyGoalMinutes !== undefined
                ? `Tydzień: ${formatDuration(weekMs)} / cel ${formatDuration(subject.weeklyGoalMinutes * 60_000)}`
                : `Tydzień: ${formatDuration(weekMs)}`;

            return (
              <li className="home-subject-item" key={subject.id}>
                <a
                  className="subject-link"
                  href={routeHref({ view: 'subject', subjectId: subject.id })}
                >
                  <span className="subject-link-main">
                    <span
                      className="subject-color-dot"
                      aria-hidden="true"
                      style={{ backgroundColor: subject.color }}
                    />
                    <span className="subject-link-name">{subject.name}</span>
                    {isRunning ? <span className="subject-link-running">trwa</span> : null}
                  </span>
                  {data ? (
                    <span className="subject-link-stats">
                      <span className="subject-link-stat">{`Dziś: ${formatDuration(todayMs)}`}</span>
                      <span className="subject-link-stat">{weekText}</span>
                    </span>
                  ) : null}
                </a>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
