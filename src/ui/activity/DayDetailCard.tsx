import { useEffect, useId, useState } from 'react';
import {
  addDays,
  weekdayIndex,
  type DateKey,
  type DayDetail,
  type DaySession,
  type LocalMoment,
  type Subject,
} from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey, formatDuration } from '../format.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';

const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać szczegółów dnia.';
const EMPTY_DAY_MESSAGE = 'Brak nauki tego dnia.';
const UNKNOWN_SUBJECT_LABEL = 'Nieznany przedmiot';
const UNKNOWN_SUBJECT_COLOR = 'var(--border-strong)';

const FULL_WEEKDAYS = [
  'poniedziałek',
  'wtorek',
  'środa',
  'czwartek',
  'piątek',
  'sobota',
  'niedziela',
] as const;

function formatShortDate(date: DateKey): string {
  const [, month, day] = date.split('-');
  return `${day}.${month}`;
}

function formatMoment(moment: LocalMoment, selectedDate: DateKey): string {
  if (moment.date === selectedDate) {
    return moment.time;
  }
  return `${moment.time} (${formatShortDate(moment.date)})`;
}

function formatSessionRange(session: DaySession, selectedDate: DateKey): string {
  const startLabel = formatMoment(session.start, selectedDate);
  if (session.status === 'running') {
    return `${startLabel}–trwa`;
  }
  if (session.status === 'paused') {
    return `${startLabel}–pauza`;
  }
  const endLabel = session.end ? formatMoment(session.end, selectedDate) : '';
  return `${startLabel}–${endLabel}`;
}

function getSubjectDisplay(subject: Subject | undefined): { name: string; color: string } {
  if (!subject) {
    return { name: UNKNOWN_SUBJECT_LABEL, color: UNKNOWN_SUBJECT_COLOR };
  }
  const name = subject.archivedAt !== undefined ? `${subject.name} (archiwum)` : subject.name;
  return { name, color: subject.color };
}

type DayDetailCardProps = {
  date: DateKey;
  today: DateKey;
  from: DateKey;
  refreshKey: number;
  onSelect: (date: DateKey) => void;
};

export function DayDetailCard({ date, today, from, refreshKey, onSelect }: DayDetailCardProps) {
  const { activity } = useAppServices();
  const { subjects } = useSubjectList();
  const headingId = useId();

  const [detail, setDetail] = useState<DayDetail | null>(null);
  const [errorDate, setErrorDate] = useState<DateKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void activity
        .getDay(date)
        .then((nextDetail) => {
          if (!cancelled && seq === requestSeq) {
            setDetail(nextDetail);
            setErrorDate(null);
          }
        })
        .catch(() => {
          if (!cancelled && seq === requestSeq) {
            setErrorDate(date);
          }
        });
    }

    load();
    const unsubscribe = activity.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activity, date, refreshKey]);

  const subjectById = new Map<string, Subject>();
  for (const subject of subjects) {
    subjectById.set(subject.id, subject);
  }

  const weekdayName = FULL_WEEKDAYS[weekdayIndex(date)] ?? '';
  const headingText = `${weekdayName}, ${formatDateKey(date)}${date === today ? ' (dziś)' : ''}`;
  const visibleDetail = detail && detail.date === date ? detail : null;
  const hasLoadError = errorDate === date;
  const isPrevDisabled = date <= from;
  const isNextDisabled = date >= today;

  return (
    <section className="day-detail-card" aria-labelledby={headingId}>
      <div className="day-detail-header">
        <h3 className="day-detail-heading" id={headingId}>
          {headingText}
        </h3>
        <div className="day-detail-nav">
          <button
            className="btn btn-ghost day-detail-nav-btn"
            type="button"
            aria-label="Poprzedni dzień"
            disabled={isPrevDisabled}
            onClick={() => onSelect(addDays(date, -1))}
          >
            ‹
          </button>
          <button
            className="btn btn-ghost day-detail-nav-btn"
            type="button"
            aria-label="Następny dzień"
            disabled={isNextDisabled}
            onClick={() => onSelect(addDays(date, 1))}
          >
            ›
          </button>
        </div>
      </div>

      {hasLoadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : visibleDetail ? (
        visibleDetail.totalMs === 0 ? (
          <p className="day-detail-empty">{EMPTY_DAY_MESSAGE}</p>
        ) : (
          <div className="day-detail-body">
            <p className="day-detail-total">{`Łącznie: ${formatDuration(visibleDetail.totalMs)}`}</p>

            <ul className="day-detail-breakdown" aria-label="Podział na przedmioty">
              {visibleDetail.bySubject.map((item) => {
                const { name, color } = getSubjectDisplay(subjectById.get(item.subjectId));
                const percentLabel = `${Math.round(item.share * 100)}%`;

                return (
                  <li className="day-detail-breakdown-item" key={item.subjectId}>
                    <span className="day-detail-subject">
                      <span
                        className="subject-color-dot"
                        aria-hidden="true"
                        style={{ backgroundColor: color }}
                      />
                      <span className="day-detail-subject-name">{name}</span>
                    </span>
                    <span className="day-detail-subject-values">
                      <span className="day-detail-subject-duration">{formatDuration(item.ms)}</span>
                      <span className="day-detail-subject-share">{percentLabel}</span>
                    </span>
                  </li>
                );
              })}
            </ul>

            <ul className="day-detail-sessions" aria-label="Sesje dnia">
              {visibleDetail.sessions.map((session) => {
                const { name } = getSubjectDisplay(subjectById.get(session.subjectId));
                const range = formatSessionRange(session, date);

                return (
                  <li className="day-detail-session-item" key={session.sessionId}>
                    <div className="day-detail-session-row">
                      <span className="day-detail-session-time">{range}</span>
                      <span className="day-detail-session-subject">{name}</span>
                      <span className="day-detail-session-duration">
                        {formatDuration(session.dayMs)}
                      </span>
                    </div>
                    {session.note !== undefined ? (
                      <p className="day-detail-session-note">{session.note}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : null}
    </section>
  );
}
