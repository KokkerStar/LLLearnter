import type React from 'react';
import { useEffect, useReducer, useState } from 'react';
import { effectiveMs, timerState, type StudySession, type Subject } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatClock } from '../format.ts';
import { routeHref } from '../navigation.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';

const UNKNOWN_SUBJECT_LABEL = 'Nieznany przedmiot';
const UNKNOWN_SUBJECT_COLOR = 'var(--border-strong)';

type ActiveSessionBarProps = {
  hideForSubjectId?: string;
};

export function ActiveSessionBar({
  hideForSubjectId,
}: ActiveSessionBarProps): React.JSX.Element | null {
  const { timer, sessions, now } = useAppServices();
  const { subjects } = useSubjectList();
  const [session, setSession] = useState<StudySession | undefined>(undefined);
  const [, forceTick] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void timer
        .getActive()
        .then((active) => {
          if (!cancelled && seq === requestSeq) {
            setSession(active);
          }
        })
        .catch(() => {
          // Keep current state if active session read fails transiently.
        });
    }

    load();
    const unsubscribe = sessions.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [timer, sessions]);

  const state = timerState(session);
  const isVisible =
    session !== undefined && state !== 'idle' && hideForSubjectId !== session.subjectId;
  const shouldTick = isVisible && state === 'running';

  useEffect(() => {
    if (!shouldTick) {
      return;
    }
    const intervalId = setInterval(() => {
      forceTick();
    }, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, [shouldTick]);

  if (!isVisible || !session) {
    return null;
  }

  let subject: Subject | undefined;
  for (const item of subjects) {
    if (item.id === session.subjectId) {
      subject = item;
      break;
    }
  }

  const subjectName = subject?.name ?? UNKNOWN_SUBJECT_LABEL;
  const subjectColor = subject?.color ?? UNKNOWN_SUBJECT_COLOR;
  const displayClock = formatClock(effectiveMs(session, now()));

  return (
    <aside className="active-session-bar" aria-label="Trwająca sesja">
      <div className="active-session-info">
        <span
          className="subject-color-dot"
          aria-hidden="true"
          style={{ backgroundColor: subjectColor }}
        />
        <span className="active-session-name">{subjectName}</span>
        <span className="active-session-clock">{displayClock}</span>
        {state === 'paused' ? <span className="active-session-paused">pauza</span> : null}
      </div>
      <a
        className="btn btn-secondary active-session-link"
        href={routeHref({ view: 'subject', subjectId: session.subjectId })}
      >
        Otwórz
      </a>
    </aside>
  );
}
