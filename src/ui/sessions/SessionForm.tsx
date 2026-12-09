import { useId, useState, type FormEvent } from 'react';
import type { SessionError, SessionErrors, SessionInput, Subject } from '../../domain/index.ts';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../format.ts';

const ERROR_MESSAGES: Record<SessionError, string> = {
  subjectUnavailable: 'Wybierz aktywny przedmiot.',
  rangeInvalid: 'Koniec musi być później niż początek.',
  inFuture: 'Sesja nie może kończyć się w przyszłości.',
  overlap: 'Ta sesja nakłada się na inną sesję tego przedmiotu.',
  longSessionNeedsConfirm: 'Sesja trwa ponad 12 h. Potwierdź, aby zapisać.',
  noteTooLong: 'Notatka może mieć najwyżej 200 znaków.',
};

type SessionFormProps = {
  ariaLabel: string;
  initialValues: SessionInput;
  subjects: Subject[];
  initialLong?: boolean;
  inline?: boolean;
  onSubmit: (input: SessionInput, confirmLong: boolean) => Promise<SessionErrors>;
  onCancel: () => void;
};

function resolveDateTimeValue(
  value: string,
  initialValue: string,
  initialMs: number,
): number | undefined {
  return value === initialValue ? initialMs : fromDateTimeLocalValue(value);
}

export function SessionForm({
  ariaLabel,
  initialValues,
  subjects,
  initialLong = false,
  inline = false,
  onSubmit,
  onCancel,
}: SessionFormProps) {
  const idPrefix = useId();
  const [initialStart] = useState(() => ({
    ms: initialValues.startedAt,
    value: toDateTimeLocalValue(initialValues.startedAt),
  }));
  const [initialEnd] = useState(() => ({
    ms: initialValues.endedAt,
    value: toDateTimeLocalValue(initialValues.endedAt),
  }));
  const [subjectId, setSubjectId] = useState(initialValues.subjectId);
  const [startValue, setStartValue] = useState(initialStart.value);
  const [endValue, setEndValue] = useState(initialEnd.value);
  const [note, setNote] = useState(initialValues.note ?? '');
  const [showLongConfirm, setShowLongConfirm] = useState(initialLong);
  const [confirmLong, setConfirmLong] = useState(initialLong);
  const [errors, setErrors] = useState<SessionErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const effectiveSubjectId = subjects.some((item) => item.id === subjectId)
    ? subjectId
    : (subjects[0]?.id ?? '');

  const subjectFieldId = `${idPrefix}-subject`;
  const subjectErrorId = `${idPrefix}-subject-error`;
  const startFieldId = `${idPrefix}-start`;
  const endFieldId = `${idPrefix}-end`;
  const rangeErrorId = `${idPrefix}-range-error`;
  const confirmFieldId = `${idPrefix}-confirm-long`;
  const noteFieldId = `${idPrefix}-note`;
  const noteErrorId = `${idPrefix}-note-error`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const startedAt = resolveDateTimeValue(startValue, initialStart.value, initialStart.ms);
    const endedAt = resolveDateTimeValue(endValue, initialEnd.value, initialEnd.ms);
    if (startedAt === undefined || endedAt === undefined) {
      setErrors({ range: 'rangeInvalid' });
      return;
    }

    const input: SessionInput = {
      subjectId: effectiveSubjectId,
      startedAt,
      endedAt,
      note,
    };

    setSubmitting(true);
    try {
      const nextErrors = await onSubmit(input, confirmLong);
      if (nextErrors.range === 'longSessionNeedsConfirm') {
        setShowLongConfirm(true);
      }
      setErrors(nextErrors);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className={inline ? 'subject-form subject-form-inline' : 'subject-form'}
      aria-label={ariaLabel}
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="session-form-grid">
        <div className="form-field session-form-full">
          <label className="form-label" htmlFor={subjectFieldId}>
            Przedmiot
          </label>
          <select
            className="form-input"
            id={subjectFieldId}
            value={effectiveSubjectId}
            onChange={(event) => setSubjectId(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(errors.subjectId)}
            aria-describedby={errors.subjectId ? subjectErrorId : undefined}
          >
            {subjects.length === 0 ? <option value="">Brak aktywnych przedmiotów</option> : null}
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {errors.subjectId ? (
            <p className="field-error" id={subjectErrorId} role="alert">
              {ERROR_MESSAGES[errors.subjectId]}
            </p>
          ) : null}
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={startFieldId}>
            Początek
          </label>
          <input
            className="form-input"
            id={startFieldId}
            type="datetime-local"
            value={startValue}
            onChange={(event) => setStartValue(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(errors.range)}
            aria-describedby={errors.range ? rangeErrorId : undefined}
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={endFieldId}>
            Koniec
          </label>
          <input
            className="form-input"
            id={endFieldId}
            type="datetime-local"
            value={endValue}
            onChange={(event) => setEndValue(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(errors.range)}
            aria-describedby={errors.range ? rangeErrorId : undefined}
          />
        </div>

        {errors.range ? (
          <p className="field-error session-form-full" id={rangeErrorId} role="alert">
            {ERROR_MESSAGES[errors.range]}
          </p>
        ) : null}

        {showLongConfirm ? (
          <label className="checkbox-field session-form-full" htmlFor={confirmFieldId}>
            <input
              id={confirmFieldId}
              type="checkbox"
              checked={confirmLong}
              onChange={(event) => setConfirmLong(event.target.checked)}
              disabled={submitting}
            />
            <span>Potwierdzam sesję dłuższą niż 12 h</span>
          </label>
        ) : null}

        <div className="form-field session-form-full">
          <label className="form-label" htmlFor={noteFieldId}>
            Notatka
          </label>
          <textarea
            className="form-input form-textarea"
            id={noteFieldId}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(errors.note)}
            aria-describedby={errors.note ? noteErrorId : undefined}
          />
          {errors.note ? (
            <p className="field-error" id={noteErrorId} role="alert">
              {ERROR_MESSAGES[errors.note]}
            </p>
          ) : null}
        </div>
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          Zapisz
        </button>
        <button
          className="btn btn-secondary"
          type="button"
          onClick={onCancel}
          disabled={submitting}
        >
          Anuluj
        </button>
      </div>
    </form>
  );
}
