import { useId, useState, type FormEvent } from 'react';
import type { TimerError } from '../../app/index.ts';
import { effectiveMs, type StudySession } from '../../domain/index.ts';
import { formatClock, fromDateTimeLocalValue, toDateTimeLocalValue } from '../format.ts';

const END_INVALID_MESSAGE = 'Koniec musi być po starcie i nie później niż teraz.';

type LongSessionConfirmProps = {
  session: StudySession;
  now: number;
  busy?: boolean;
  onConfirm: (endedAt: number) => Promise<TimerError | undefined>;
  onCancel: () => void;
};

export function LongSessionConfirm({
  session,
  now,
  busy = false,
  onConfirm,
  onCancel,
}: LongSessionConfirmProps) {
  const idPrefix = useId();
  const [endValue, setEndValue] = useState(() => toDateTimeLocalValue(now));
  const [error, setError] = useState<string | null>(null);

  const endInputId = `${idPrefix}-end`;
  const errorId = `${idPrefix}-error`;
  const formattedClock = formatClock(effectiveMs(session, now));

  async function handleSaveAll() {
    setError(null);
    const resultError = await onConfirm(now);
    if (resultError === 'endInvalid') {
      setError(END_INVALID_MESSAGE);
    }
  }

  async function handleSaveCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = fromDateTimeLocalValue(endValue);
    if (parsed === undefined) {
      setError(END_INVALID_MESSAGE);
      return;
    }

    setError(null);
    const resultError = await onConfirm(parsed);
    if (resultError === 'endInvalid') {
      setError(END_INVALID_MESSAGE);
    }
  }

  return (
    <div className="confirm-panel" role="group" aria-label="Potwierdzenie długiej sesji">
      <p className="confirm-message">
        Sesja trwa ponad 12 h ({formattedClock}). Zapisz cały czas albo ustaw godzinę końca.
      </p>

      <form className="confirm-form" onSubmit={handleSaveCustom} noValidate>
        <div className="form-field">
          <label className="form-label" htmlFor={endInputId}>
            Koniec sesji
          </label>
          <input
            className="form-input"
            id={endInputId}
            type="datetime-local"
            value={endValue}
            onChange={(event) => setEndValue(event.target.value)}
            disabled={busy}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
          />
          {error ? (
            <p className="field-error" id={errorId} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="form-actions">
          <button
            className="btn btn-primary"
            type="button"
            disabled={busy}
            onClick={() => void handleSaveAll()}
          >
            Zapisz całość
          </button>
          <button className="btn btn-secondary" type="submit" disabled={busy}>
            Zapisz z tym końcem
          </button>
          <button className="btn btn-ghost" type="button" disabled={busy} onClick={onCancel}>
            Anuluj
          </button>
        </div>
      </form>
    </div>
  );
}
