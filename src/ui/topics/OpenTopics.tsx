import { useEffect, useId, useState, type FormEvent } from 'react';
import { TOPIC_TEXT_MAX, type OpenTopic } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey } from '../format.ts';

const EMPTY_TOPICS_MESSAGE = 'Brak zagadnień do powtórki.';
const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać zagadnień.';
const SAVE_ERROR_MESSAGE = 'Nie udało się zapisać zmian.';
const TEXT_EMPTY_MESSAGE = 'Wpisz zagadnienie.';
const TEXT_TOO_LONG_MESSAGE = 'Zagadnienie może mieć najwyżej 200 znaków.';

function topicKey(topic: OpenTopic): string {
  return topic.kind === 'session' ? `session-${topic.sessionId}` : `subject-${topic.topicId}`;
}

type OpenTopicsProps = {
  subjectId: string;
};

export function OpenTopics({ subjectId }: OpenTopicsProps) {
  const { topics } = useAppServices();
  const headingId = useId();
  const inputId = useId();
  const formErrorId = useId();

  const [items, setItems] = useState<OpenTopic[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [lastDone, setLastDone] = useState<{ subjectId: string; topic: OpenTopic } | null>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let requestSeq = 0;

    function load() {
      const seq = ++requestSeq;
      void topics
        .listOpen(subjectId)
        .then((nextItems) => {
          if (!cancelled && seq === requestSeq) {
            setItems(nextItems);
            setLoadError(false);
            setLastDone((prev) => (prev && prev.subjectId !== subjectId ? null : prev));
          }
        })
        .catch(() => {
          if (!cancelled && seq === requestSeq) {
            setLoadError(true);
          }
        });
    }

    load();
    const unsubscribe = topics.subscribe(load);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [subjectId, topics]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) {
      return;
    }
    setAdding(true);
    setFormError(null);
    setSaveError(false);
    try {
      const result = await topics.add(subjectId, draft);
      if (result.ok) {
        setDraft('');
        setFormError(null);
        setLastDone(null);
      } else if (result.error === 'textEmpty') {
        setFormError(TEXT_EMPTY_MESSAGE);
      } else if (result.error === 'textTooLong') {
        setFormError(TEXT_TOO_LONG_MESSAGE);
      } else {
        setFormError(SAVE_ERROR_MESSAGE);
      }
    } catch {
      setFormError(SAVE_ERROR_MESSAGE);
    } finally {
      setAdding(false);
    }
  }

  async function handleMarkDone(topic: OpenTopic) {
    if (pendingKey !== null || undoing) {
      return;
    }
    const key = topicKey(topic);
    setPendingKey(key);
    setSaveError(false);
    setLastDone(null);
    try {
      if (topic.kind === 'session') {
        await topics.setDone(topic.sessionId, true);
      } else {
        await topics.setTopicDone(topic.topicId, true);
      }
      setLastDone({ subjectId, topic });
    } catch {
      setSaveError(true);
    } finally {
      setPendingKey((current) => (current === key ? null : current));
    }
  }

  async function handleUndo(topic: OpenTopic) {
    if (undoing || pendingKey !== null) {
      return;
    }
    setUndoing(true);
    setSaveError(false);
    try {
      if (topic.kind === 'session') {
        await topics.setDone(topic.sessionId, false);
      } else {
        await topics.setTopicDone(topic.topicId, false);
      }
      setLastDone(null);
    } catch {
      setSaveError(true);
    } finally {
      setUndoing(false);
    }
  }

  const visibleLastDone = lastDone && lastDone.subjectId === subjectId ? lastDone.topic : null;

  return (
    <section className="topics-section" aria-labelledby={headingId}>
      <h3 className="topics-heading" id={headingId}>
        Do powtórki
      </h3>

      <form
        className="topics-form"
        aria-label="Nowe zagadnienie"
        onSubmit={(event) => void handleAdd(event)}
        noValidate
      >
        <div className="topics-form-row">
          <label className="visually-hidden" htmlFor={inputId}>
            Nowe zagadnienie
          </label>
          <input
            className="form-input topics-input"
            id={inputId}
            type="text"
            maxLength={TOPIC_TEXT_MAX}
            placeholder="Nowe zagadnienie"
            value={draft}
            disabled={adding}
            onChange={(event) => {
              setDraft(event.target.value);
              if (formError !== null) {
                setFormError(null);
              }
            }}
            aria-invalid={Boolean(formError)}
            aria-describedby={formError ? formErrorId : undefined}
          />
          <button className="btn btn-secondary topics-add-btn" type="submit" disabled={adding}>
            Dodaj
          </button>
        </div>
        {formError ? (
          <p className="field-error" id={formErrorId} role="alert">
            {formError}
          </p>
        ) : null}
      </form>

      {loadError ? (
        <p className="app-alert" role="alert">
          {LOAD_ERROR_MESSAGE}
        </p>
      ) : null}

      {saveError ? (
        <p className="app-alert" role="alert">
          {SAVE_ERROR_MESSAGE}
        </p>
      ) : null}

      {visibleLastDone ? (
        <div className="topics-undo">
          <span className="topics-undo-text" role="status">
            {`Opanowane: ${visibleLastDone.note}`}
          </span>
          <button
            className="btn btn-ghost topics-undo-btn"
            type="button"
            disabled={undoing}
            onClick={() => void handleUndo(visibleLastDone)}
          >
            Cofnij
          </button>
        </div>
      ) : null}

      {items !== null && !loadError ? (
        items.length === 0 ? (
          <p className="topics-empty">{EMPTY_TOPICS_MESSAGE}</p>
        ) : (
          <ul className="topics-list" aria-label="Zagadnienia do powtórki">
            {items.map((topic) => {
              const key = topicKey(topic);
              const isPending = pendingKey === key;
              return (
                <li className="topics-item" key={key}>
                  <label className="topics-label">
                    <input
                      className="topics-checkbox"
                      type="checkbox"
                      checked={isPending}
                      disabled={isPending}
                      onChange={() => void handleMarkDone(topic)}
                    />
                    <span className="topics-note">{topic.note}</span>
                  </label>
                  <span className="topics-date">{formatDateKey(topic.date)}</span>
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </section>
  );
}
