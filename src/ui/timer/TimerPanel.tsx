import { useEffect, useId, useReducer, useRef, useState } from 'react';
import type { TimerError } from '../../app/index.ts';
import { effectiveMs, timerState, type StudySession, type Subject } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatClock } from '../format.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';
import { OpenTopics } from '../topics/OpenTopics.tsx';
import { LongSessionConfirm } from './LongSessionConfirm.tsx';

const SAVE_ERROR_MESSAGE = 'Nie udało się zapisać zmian. Spróbuj ponownie.';
const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';

function isStaleStateError(error: TimerError): boolean {
  return error === 'noActive' || error === 'activeExists' || error === 'invalidState';
}

export function TimerPanel() {
  const { timer, now } = useAppServices();
  const { subjects, loaded: subjectsLoaded, error: subjectsLoadError } = useSubjectList();
  const selectId = useId();

  const [session, setSession] = useState<StudySession | undefined>(undefined);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [sessionLoadError, setSessionLoadError] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [, forceTick] = useReducer((count: number) => count + 1, 0);

  const busyRef = useRef(false);

  const state = timerState(session);

  useEffect(() => {
    let cancelled = false;

    void timer
      .getActive()
      .then((active) => {
        if (!cancelled) {
          setSession(active);
          setSessionLoadError(false);
          setSessionLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSessionLoadError(true);
          setSessionLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [timer]);

  useEffect(() => {
    if (state !== 'running') {
      return;
    }

    const intervalId = setInterval(() => {
      forceTick();
    }, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, [state]);

  const activeSubjects: Subject[] = [];
  let sessionSubject: Subject | undefined;
  for (const item of subjects) {
    if (item.archivedAt === undefined) {
      activeSubjects.push(item);
    }
    if (session && item.id === session.subjectId) {
      sessionSubject = item;
    }
  }

  const effectiveSelectedId = activeSubjects.some((item) => item.id === selectedSubjectId)
    ? selectedSubjectId
    : (activeSubjects[0]?.id ?? '');

  async function syncActiveFromService() {
    const latest = await timer.getActive();
    setSession(latest);
    setConfirming(false);
    setSaveError(null);
  }

  async function runAction(action: () => Promise<void>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } catch {
      setSaveError(SAVE_ERROR_MESSAGE);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function handleStart() {
    if (!effectiveSelectedId) {
      return;
    }
    void runAction(async () => {
      const result = await timer.start(effectiveSelectedId);
      if (result.ok) {
        setSaveError(null);
        setConfirming(false);
        setSession(result.session);
      } else if (isStaleStateError(result.error)) {
        await syncActiveFromService();
      }
    });
  }

  function handlePause() {
    void runAction(async () => {
      const result = await timer.pause();
      if (result.ok) {
        setSaveError(null);
        setSession(result.session);
      } else if (isStaleStateError(result.error)) {
        await syncActiveFromService();
      }
    });
  }

  function handleResume() {
    void runAction(async () => {
      const result = await timer.resume();
      if (result.ok) {
        setSaveError(null);
        setSession(result.session);
      } else if (isStaleStateError(result.error)) {
        await syncActiveFromService();
      }
    });
  }

  function handleStop() {
    void runAction(async () => {
      const result = await timer.stop();
      if (result.ok) {
        setSaveError(null);
        setConfirming(false);
        setSession(undefined);
      } else if (result.error === 'longSessionNeedsConfirm') {
        setSaveError(null);
        setConfirming(true);
      } else if (isStaleStateError(result.error)) {
        await syncActiveFromService();
      }
    });
  }

  async function handleConfirmStop(endedAt: number): Promise<TimerError | undefined> {
    if (busyRef.current) {
      return undefined;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await timer.stop(endedAt);
      if (result.ok) {
        setSaveError(null);
        setConfirming(false);
        setSession(undefined);
        return undefined;
      }
      if (isStaleStateError(result.error)) {
        await syncActiveFromService();
        return undefined;
      }
      return result.error;
    } catch {
      setSaveError(SAVE_ERROR_MESSAGE);
      return undefined;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const loadError = sessionLoadError || subjectsLoadError;
  const currentNow = now();
  const displayClock = session ? formatClock(effectiveMs(session, currentNow)) : '0:00:00';

  return (
    <section className="timer-section" aria-labelledby="timer-heading">
      <h2 className="section-heading" id="timer-heading">
        Sesja
      </h2>

      {loadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : null}

      {saveError ? (
        <p className="app-alert" role="alert">
          {saveError}
        </p>
      ) : null}

      {sessionLoaded && !loadError && state === 'idle' ? (
        subjectsLoaded && activeSubjects.length === 0 ? (
          <p className="empty-state">Dodaj przedmiot, aby rozpocząć sesję.</p>
        ) : activeSubjects.length > 0 ? (
          <div className="timer-card timer-idle">
            <div className="timer-idle-controls">
              <div className="form-field timer-select-field">
                <label className="form-label" htmlFor={selectId}>
                  Przedmiot
                </label>
                <select
                  className="form-input"
                  id={selectId}
                  value={effectiveSelectedId}
                  onChange={(event) => setSelectedSubjectId(event.target.value)}
                  disabled={busy}
                >
                  {activeSubjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !effectiveSelectedId}
                onClick={handleStart}
              >
                Start
              </button>
            </div>
            {effectiveSelectedId ? <OpenTopics subjectId={effectiveSelectedId} /> : null}
          </div>
        ) : null
      ) : null}

      {session && state !== 'idle' ? (
        <div className={state === 'paused' ? 'timer-card timer-paused' : 'timer-card timer-active'}>
          <div className="timer-header">
            <div className="subject-identity">
              {sessionSubject ? (
                <span
                  className="subject-color-dot"
                  aria-hidden="true"
                  style={{ backgroundColor: sessionSubject.color }}
                />
              ) : null}
              <span className="subject-name">{sessionSubject?.name ?? ''}</span>
            </div>
            {state === 'paused' ? <span className="timer-badge">Pauza</span> : null}
          </div>

          <p className="timer-clock" aria-live="off">
            {displayClock}
          </p>

          {confirming ? (
            <LongSessionConfirm
              session={session}
              now={currentNow}
              busy={busy}
              onConfirm={handleConfirmStop}
              onCancel={() => setConfirming(false)}
            />
          ) : (
            <div className="form-actions">
              {state === 'running' ? (
                <button
                  className="btn btn-secondary"
                  type="button"
                  disabled={busy}
                  onClick={handlePause}
                >
                  Pauza
                </button>
              ) : (
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={busy}
                  onClick={handleResume}
                >
                  Wznów
                </button>
              )}
              <button className="btn btn-danger" type="button" disabled={busy} onClick={handleStop}>
                Stop
              </button>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
