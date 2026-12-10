import {
  normalizeSessionInput,
  validateSessionInput,
  type SessionErrors,
  type SessionInput,
  type StudySession,
} from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';

export type SessionResult =
  { ok: true; session: StudySession } | { ok: false; errors: SessionErrors };

export type SessionService = {
  listRecent(limit: number): Promise<StudySession[]>;
  add(input: SessionInput, opts?: { confirmLong?: boolean }): Promise<SessionResult>;
  update(id: string, input: SessionInput, opts?: { confirmLong?: boolean }): Promise<SessionResult>;
  remove(id: string): Promise<void>;
  subscribe(listener: () => void): () => void;
};

function hasErrors(errors: SessionErrors): boolean {
  return Object.keys(errors).length > 0;
}

function buildFinishedSession(fields: {
  id: string;
  subjectId: string;
  startedAt: number;
  endedAt: number;
  pausedMs: number;
  source: StudySession['source'];
  note?: string;
}): StudySession {
  const record: StudySession = {
    id: fields.id,
    subjectId: fields.subjectId,
    startedAt: fields.startedAt,
    endedAt: fields.endedAt,
    pausedMs: fields.pausedMs,
    source: fields.source,
  };

  if (fields.note !== undefined) {
    record.note = fields.note;
  }

  return record;
}

export function createSessionService(deps: AppDeps, events: ChangeEmitter): SessionService {
  const { repos, now, newId } = deps;

  return {
    async listRecent(limit) {
      if (limit <= 0) {
        return [];
      }
      const all = await repos.sessions.listAll();
      return all
        .filter((item) => item.endedAt !== undefined)
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, limit);
    },

    async add(input, opts) {
      const normalized = normalizeSessionInput(input);
      const [subjects, sessions] = await Promise.all([
        repos.subjects.list({ includeArchived: true }),
        repos.sessions.listAll(),
      ]);

      const errors = validateSessionInput(normalized, {
        subjects,
        sessions,
        now: now(),
        confirmLong: opts?.confirmLong,
      });

      if (hasErrors(errors)) {
        return { ok: false, errors };
      }

      const session = buildFinishedSession({
        id: newId(),
        subjectId: normalized.subjectId,
        startedAt: normalized.startedAt,
        endedAt: normalized.endedAt,
        pausedMs: 0,
        source: 'manual',
        note: normalized.note,
      });

      await repos.sessions.save(session);
      events.emit();
      return { ok: true, session };
    },

    async update(id, input, opts) {
      const current = await repos.sessions.get(id);
      if (!current || current.endedAt === undefined) {
        throw new Error(`Finished session not found: ${id}`);
      }

      const normalized = normalizeSessionInput(input);
      const [subjects, sessions] = await Promise.all([
        repos.subjects.list({ includeArchived: true }),
        repos.sessions.listAll(),
      ]);

      const errors = validateSessionInput(normalized, {
        subjects,
        sessions,
        now: now(),
        self: current,
        confirmLong: opts?.confirmLong,
      });

      if (hasErrors(errors)) {
        return { ok: false, errors };
      }

      const session = buildFinishedSession({
        id: current.id,
        subjectId: normalized.subjectId,
        startedAt: normalized.startedAt,
        endedAt: normalized.endedAt,
        pausedMs: current.pausedMs,
        source: current.source,
        note: normalized.note,
      });

      if (
        current.noteDoneAt !== undefined &&
        normalized.note !== undefined &&
        normalized.note === current.note
      ) {
        session.noteDoneAt = current.noteDoneAt;
      }

      await repos.sessions.save(session);
      events.emit();
      return { ok: true, session };
    },

    async remove(id) {
      const current = await repos.sessions.get(id);
      if (!current || current.endedAt === undefined) {
        throw new Error(`Finished session not found: ${id}`);
      }

      await repos.sessions.delete(id);
      events.emit();
    },

    subscribe(listener) {
      return events.subscribe(listener);
    },
  };
}
