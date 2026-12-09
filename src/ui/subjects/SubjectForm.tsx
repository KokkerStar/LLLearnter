import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SubjectError, SubjectErrors, SubjectInput } from '../../domain/index.ts';

const DEFAULT_COLOR = '#3b82f6';

const ERROR_MESSAGES: Record<SubjectError, string> = {
  nameRequired: 'Podaj nazwę.',
  nameTooLong: 'Nazwa może mieć najwyżej 50 znaków.',
  nameTaken: 'Masz już aktywny przedmiot o tej nazwie.',
  colorInvalid: 'Wybierz poprawny kolor.',
  goalInvalid: 'Cel: liczba całkowita od 1 do 10080 minut.',
};

type SubjectFormProps = {
  ariaLabel: string;
  initialValues?: {
    name?: string;
    color?: string;
    weeklyGoalMinutes?: number;
  };
  submitLabel: string;
  resetOnSuccess?: boolean;
  autoFocusName?: boolean;
  inline?: boolean;
  onSubmit: (input: SubjectInput) => Promise<SubjectErrors>;
  onCancel?: () => void;
};

export function SubjectForm({
  ariaLabel,
  initialValues,
  submitLabel,
  resetOnSuccess = false,
  autoFocusName = false,
  inline = false,
  onSubmit,
  onCancel,
}: SubjectFormProps) {
  const idPrefix = useId();
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialValues?.name ?? '');
  const [color, setColor] = useState(initialValues?.color ?? DEFAULT_COLOR);
  const [goalText, setGoalText] = useState(
    initialValues?.weeklyGoalMinutes !== undefined ? String(initialValues.weeklyGoalMinutes) : '',
  );
  const [errors, setErrors] = useState<SubjectErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (autoFocusName) {
      nameInputRef.current?.focus();
    }
  }, [autoFocusName]);

  const nameId = `${idPrefix}-name`;
  const nameErrorId = `${idPrefix}-name-error`;
  const colorId = `${idPrefix}-color`;
  const colorErrorId = `${idPrefix}-color-error`;
  const goalId = `${idPrefix}-goal`;
  const goalErrorId = `${idPrefix}-goal-error`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const input: SubjectInput = { name, color };
    const trimmedGoal = goalText.trim();
    if (trimmedGoal !== '') {
      input.weeklyGoalMinutes = Number(trimmedGoal);
    }

    setSubmitting(true);
    try {
      const nextErrors = await onSubmit(input);
      if (Object.keys(nextErrors).length === 0) {
        setErrors({});
        if (resetOnSuccess) {
          setName('');
          setColor(DEFAULT_COLOR);
          setGoalText('');
        }
      } else {
        setErrors(nextErrors);
      }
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
      <div className="form-grid">
        <div className="form-field form-field-name">
          <label className="form-label" htmlFor={nameId}>
            Nazwa
          </label>
          <input
            ref={nameInputRef}
            className="form-input"
            id={nameId}
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? nameErrorId : undefined}
          />
          {errors.name ? (
            <p className="field-error" id={nameErrorId} role="alert">
              {ERROR_MESSAGES[errors.name]}
            </p>
          ) : null}
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={colorId}>
            Kolor
          </label>
          <input
            className="form-color-input"
            id={colorId}
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            aria-invalid={Boolean(errors.color)}
            aria-describedby={errors.color ? colorErrorId : undefined}
          />
          {errors.color ? (
            <p className="field-error" id={colorErrorId} role="alert">
              {ERROR_MESSAGES[errors.color]}
            </p>
          ) : null}
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={goalId}>
            Cel tygodniowy (min)
          </label>
          <input
            className="form-input"
            id={goalId}
            type="number"
            inputMode="numeric"
            value={goalText}
            onChange={(event) => setGoalText(event.target.value)}
            aria-invalid={Boolean(errors.weeklyGoalMinutes)}
            aria-describedby={errors.weeklyGoalMinutes ? goalErrorId : undefined}
          />
          {errors.weeklyGoalMinutes ? (
            <p className="field-error" id={goalErrorId} role="alert">
              {ERROR_MESSAGES[errors.weeklyGoalMinutes]}
            </p>
          ) : null}
        </div>
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitLabel}
        </button>
        {onCancel ? (
          <button
            className="btn btn-secondary"
            type="button"
            onClick={onCancel}
            disabled={submitting}
          >
            Anuluj
          </button>
        ) : null}
      </div>
    </form>
  );
}
