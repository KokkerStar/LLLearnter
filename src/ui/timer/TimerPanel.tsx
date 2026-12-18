import type React from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type Ref,
} from 'react';
import type { TimerError, TimerService } from '../../app/index.ts';
import {
  effectiveMs,
  SESSION_NOTE_MAX,
  timerState,
  type StudySession,
  type Subject,
} from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatClock } from '../format.ts';
import { routeHref } from '../navigation.ts';
import { useSubjectList } from '../subjects/useSubjectList.ts';
import { OpenTopics } from '../topics/OpenTopics.tsx';
import { LongSessionConfirm } from './LongSessionConfirm.tsx';

const SAVE_ERROR_MESSAGE = 'Nie udało się zapisać zmian. Spróbuj ponownie.';
const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać danych. Odśwież stronę.';
const NOTE_TOO_LONG_MESSAGE = 'Notatka może mieć najwyżej 200 znaków.';
const UNKNOWN_SUBJECT_LABEL = 'Nieznany przedmiot';
const NOTE_AUTOSAVE_MS = 400;

type SessionNoteHandle = {
  save: () => Promise<boolean>;
};

type SessionNoteFieldProps = {
  initialNote?: string;
  timer: TimerService;
  ref: Ref<SessionNoteHandle>;
};

function SessionNoteField({ initialNote, timer, ref }: SessionNoteFieldProps) {
  const noteId = useId();
  const errorId = useId();

  const [draft, setDraft] = useState(initialNote ?? '');
  const [error, setError] = useState<string | null>(null);

  const draftRef = useRef(draft);
  const savedRef = useRef<string | undefined>(initialNote);
  const inFlightRef = useRef<Promise<void>>(Promise.resolve());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const save = useCallback((): Promise<boolean> => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const run = async (): Promise<boolean> => {
      const currentDraft = draftRef.current;
      const trimmed = currentDraft.trim();
      const lastSaved = savedRef.current ?? '';
      if (trimmed === lastSaved) {
        return true;
      }

      try {
        const result = await timer.setNote(currentDraft);
        if (result.ok) {
          savedRef.current = result.session.note;
          if (mountedRef.current) {
            setError(null);
          }
          return true;
        }
        if (result.error === 'noteTooLong') {
          if (mountedRef.current) {
            setError(NOTE_TOO_LONG_MESSAGE);
          }
          return false;
        }
        return true;
      } catch {
        if (mountedRef.current) {
          setError(SAVE_ERROR_MESSAGE);
        }
        return false;
      }
    };

    const next = inFlightRef.current.then(run, run);
    inFlightRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, [timer]);

  useImperativeHandle(ref, () => ({ save }), [save]);

  useEffect(() => {
    mountedRef.current = true;

    function handlePageHide() {
      void save();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        void save();
      }
    }

    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [save]);

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const nextValue = event.target.value;
    draftRef.current = nextValue;
    setDraft(nextValue);
    if (error !== null) {
      setError(null);
    }
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void save();
    }, NOTE_AUTOSAVE_MS);
  }

  return (
    <div className="form-field topics-note-field">
      <label className="form-label" htmlFor={noteId}>
        Notatka do powtórki
      </label>
      <textarea
        className="form-input form-textarea topics-note-input"
        id={noteId}
        rows={2}
        maxLength={SESSION_NOTE_MAX}
        value={draft}
        onChange={handleChange}
        onBlur={() => void save()}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function isStaleStateError(error: TimerError): boolean {
  return error === 'noActive' || error === 'activeExists' || error === 'invalidState';
}

type TimerPanelProps = {
  subjectId: string;
};

export function TimerPanel({ subjectId }: TimerPanelProps): React.JSX.Element {
  const { timer, now } = useAppServices();
  const { subjects, error: subjectsLoadError } = useSubjectList();

  const [session, setSession] = useState<StudySession | undefined>(undefined);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [sessionLoadError, setSessionLoadError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [, forceTick] = useReducer((count: number) => count + 1, 0);

  const busyRef = useRef(false);
  const noteFieldRef = useRef<SessionNoteHandle>(null);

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

  let sessionSubject: Subject | undefined;
  if (session) {
    for (const item of subjects) {
      if (item.id === session.subjectId) {
        sessionSubject = item;
        break;
      }
    }
  }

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
    void runAction(async () => {
      const result = await timer.start(subjectId);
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
      const noteSaved = (await noteFieldRef.current?.save()) ?? true;
      if (!noteSaved) {
        return;
      }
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
      const noteSaved = (await noteFieldRef.current?.save()) ?? true;
      if (!noteSaved) {
        return;
      }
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
      const noteSaved = (await noteFieldRef.current?.save()) ?? true;
      if (!noteSaved) {
        return;
      }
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
      const noteSaved = (await noteFieldRef.current?.save()) ?? true;
      if (!noteSaved) {
        return undefined;
      }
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
  const isCurrentSubjectSession = session !== undefined && session.subjectId === subjectId;
  const otherSubjectName = sessionSubject?.name ?? UNKNOWN_SUBJECT_LABEL;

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
        <div className="timer-card timer-idle">
          <div className="timer-idle-controls">
            <button
              className="btn btn-primary timer-start-btn"
              type="button"
              disabled={busy}
              onClick={handleStart}
            >
              Start
            </button>
          </div>
          <OpenTopics subjectId={subjectId} />
        </div>
      ) : null}

      {session && state !== 'idle' && isCurrentSubjectSession ? (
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

          <SessionNoteField
            key={session.id}
            ref={noteFieldRef}
            initialNote={session.note}
            timer={timer}
          />
          <OpenTopics subjectId={subjectId} />
        </div>
      ) : null}

      {session && state !== 'idle' && !isCurrentSubjectSession ? (
        <div className="timer-card timer-other">
          <div className="timer-other-banner">
            <p className="timer-other-text">{`Trwa sesja: ${otherSubjectName} (${displayClock}).`}</p>
            <a
              className="btn btn-secondary timer-other-link"
              href={routeHref({ view: 'subject', subjectId: session.subjectId })}
            >
              {`Przejdź do ${otherSubjectName}`}
            </a>
          </div>
          <OpenTopics subjectId={subjectId} />
        </div>
      ) : null}
    </section>
  );
}
