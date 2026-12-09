import { useCallback, useEffect, useRef, useState } from 'react';
import type { Subject, SubjectErrors, SubjectInput } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { SubjectForm } from './SubjectForm.tsx';

const NAME_TAKEN_MESSAGE = 'Masz już aktywny przedmiot o tej nazwie.';

export function SubjectsPage() {
  const { subjects: subjectService } = useAppServices();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [restoreErrors, setRestoreErrors] = useState<Record<string, string>>({});

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const pendingFocusIdRef = useRef<string | null>(null);
  const editButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const refreshSubjects = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    const list = await subjectService.list({ includeArchived: true });
    if (mountedRef.current && seq === requestSeqRef.current) {
      setSubjects(list);
      setLoaded(true);
    }
  }, [subjectService]);

  useEffect(() => {
    mountedRef.current = true;
    const seq = ++requestSeqRef.current;

    void subjectService.list({ includeArchived: true }).then((list) => {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setSubjects(list);
        setLoaded(true);
      }
    });

    return () => {
      mountedRef.current = false;
    };
  }, [subjectService]);

  useEffect(() => {
    if (editingId === null && pendingFocusIdRef.current !== null) {
      const targetId = pendingFocusIdRef.current;
      pendingFocusIdRef.current = null;
      editButtonRefs.current.get(targetId)?.focus();
    }
  }, [editingId, subjects]);

  const activeSubjects: Subject[] = [];
  const archivedSubjects: Subject[] = [];
  for (const item of subjects) {
    if (item.archivedAt === undefined) {
      activeSubjects.push(item);
    } else {
      archivedSubjects.push(item);
    }
  }

  async function handleCreate(input: SubjectInput): Promise<SubjectErrors> {
    const result = await subjectService.create(input);
    if (!result.ok) {
      return result.errors;
    }
    setRestoreErrors({});
    await refreshSubjects();
    return {};
  }

  async function handleUpdate(id: string, input: SubjectInput): Promise<SubjectErrors> {
    const result = await subjectService.update(id, input);
    if (!result.ok) {
      return result.errors;
    }
    pendingFocusIdRef.current = id;
    setEditingId(null);
    setRestoreErrors({});
    await refreshSubjects();
    return {};
  }

  function handleCancelEdit(id: string) {
    pendingFocusIdRef.current = id;
    setEditingId(null);
  }

  async function handleArchive(id: string) {
    await subjectService.archive(id);
    if (editingId === id) {
      setEditingId(null);
    }
    setRestoreErrors({});
    await refreshSubjects();
  }

  async function handleRestore(id: string) {
    const result = await subjectService.restore(id);
    if (!result.ok) {
      setRestoreErrors((prev) => ({ ...prev, [id]: NAME_TAKEN_MESSAGE }));
      return;
    }
    setRestoreErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await refreshSubjects();
  }

  return (
    <section aria-labelledby="subjects-heading">
      <h2 id="subjects-heading">Przedmioty</h2>

      <SubjectForm
        ariaLabel="Dodaj przedmiot"
        submitLabel="Dodaj"
        resetOnSuccess
        onSubmit={handleCreate}
      />

      {loaded && activeSubjects.length === 0 ? (
        <p>Nie masz jeszcze przedmiotów. Dodaj pierwszy powyżej.</p>
      ) : null}

      {activeSubjects.length > 0 ? (
        <ul>
          {activeSubjects.map((subject) => (
            <li key={subject.id}>
              {editingId === subject.id ? (
                <SubjectForm
                  ariaLabel={`Edytuj przedmiot: ${subject.name}`}
                  initialValues={{
                    name: subject.name,
                    color: subject.color,
                    weeklyGoalMinutes: subject.weeklyGoalMinutes,
                  }}
                  submitLabel="Zapisz"
                  autoFocusName
                  onSubmit={(input) => handleUpdate(subject.id, input)}
                  onCancel={() => handleCancelEdit(subject.id)}
                />
              ) : (
                <div>
                  <div>
                    <span aria-hidden="true" style={{ backgroundColor: subject.color }} />
                    <span>{subject.name}</span>
                    {subject.weeklyGoalMinutes !== undefined ? (
                      <span>cel: {subject.weeklyGoalMinutes} min/tydz.</span>
                    ) : null}
                  </div>
                  <div>
                    <button
                      ref={(node) => {
                        if (node) {
                          editButtonRefs.current.set(subject.id, node);
                        } else {
                          editButtonRefs.current.delete(subject.id);
                        }
                      }}
                      type="button"
                      aria-label={`Edytuj: ${subject.name}`}
                      onClick={() => setEditingId(subject.id)}
                    >
                      Edytuj
                    </button>
                    <button
                      type="button"
                      aria-label={`Archiwizuj: ${subject.name}`}
                      onClick={() => void handleArchive(subject.id)}
                    >
                      Archiwizuj
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {archivedSubjects.length > 0 ? (
        <div>
          <button
            type="button"
            aria-expanded={showArchive}
            onClick={() => setShowArchive((prev) => !prev)}
          >
            {showArchive ? 'Ukryj archiwum' : `Pokaż archiwum (${archivedSubjects.length})`}
          </button>

          {showArchive ? (
            <ul>
              {archivedSubjects.map((subject) => {
                const restoreError = restoreErrors[subject.id];
                return (
                  <li key={subject.id}>
                    <div>
                      <div>
                        <span aria-hidden="true" style={{ backgroundColor: subject.color }} />
                        <span>{subject.name}</span>
                        {subject.weeklyGoalMinutes !== undefined ? (
                          <span>cel: {subject.weeklyGoalMinutes} min/tydz.</span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        aria-label={`Przywróć: ${subject.name}`}
                        onClick={() => void handleRestore(subject.id)}
                      >
                        Przywróć
                      </button>
                    </div>
                    {restoreError ? <p role="alert">{restoreError}</p> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
