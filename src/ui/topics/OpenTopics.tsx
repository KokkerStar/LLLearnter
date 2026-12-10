import { useEffect, useId, useState } from 'react';
import type { OpenTopic } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateKey } from '../format.ts';

const EMPTY_TOPICS_MESSAGE = 'Brak zagadnień do powtórki.';
const LOAD_ERROR_MESSAGE = 'Nie udało się wczytać zagadnień.';
const SAVE_ERROR_MESSAGE = 'Nie udało się zapisać zmian.';

function topicKey(topic: OpenTopic): string {
  return topic.kind === 'session' ? `session-${topic.sessionId}` : `subject-${topic.topicId}`;
}

type OpenTopicsProps = {
  subjectId: string;
};

export function OpenTopics({ subjectId }: OpenTopicsProps) {
  const { topics } = useAppServices();
  const headingId = useId();

  const [items, setItems] = useState<OpenTopic[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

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

  async function handleMarkDone(topic: OpenTopic) {
    if (pendingKey !== null) {
      return;
    }
    const key = topicKey(topic);
    setPendingKey(key);
    setSaveError(false);
    try {
      if (topic.kind === 'session') {
        await topics.setDone(topic.sessionId, true);
      } else {
        await topics.setTopicDone(topic.topicId, true);
      }
    } catch {
      setSaveError(true);
    } finally {
      setPendingKey((current) => (current === key ? null : current));
    }
  }

  return (
    <section className="topics-section" aria-labelledby={headingId}>
      <h3 className="topics-heading" id={headingId}>
        Do powtórki
      </h3>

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
