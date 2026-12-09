import { LONG_SESSION_MS } from './session.ts';
import type { StudySession, Subject } from './types.ts';

export const SESSION_NOTE_MAX = 200;

export type SessionInput = {
  subjectId: string;
  startedAt: number;
  endedAt: number;
  note?: string;
};

export type SessionError =
  | 'subjectUnavailable'
  | 'rangeInvalid'
  | 'inFuture'
  | 'overlap'
  | 'longSessionNeedsConfirm'
  | 'noteTooLong';

export type SessionErrors = Partial<Record<'subjectId' | 'range' | 'note', SessionError>>;

export type SessionValidationContext = {
  subjects: Subject[];
  sessions: StudySession[];
  now: number;
  self?: StudySession;
  confirmLong?: boolean;
};

export function normalizeSessionInput(input: SessionInput): SessionInput {
  const normalized: SessionInput = {
    subjectId: input.subjectId,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
  };

  if (input.note !== undefined) {
    const trimmed = input.note.trim();
    if (trimmed.length > 0) {
      normalized.note = trimmed;
    }
  }

  return normalized;
}

export function validateSessionInput(
  input: SessionInput,
  ctx: SessionValidationContext,
): SessionErrors {
  const normalized = normalizeSessionInput(input);
  const errors: SessionErrors = {};

  const subject = ctx.subjects.find((item) => item.id === normalized.subjectId);
  const isArchivedDisallowed =
    subject !== undefined &&
    subject.archivedAt !== undefined &&
    ctx.self?.subjectId !== normalized.subjectId;

  if (!subject || isArchivedDisallowed) {
    errors.subjectId = 'subjectUnavailable';
  }

  const pausedMs = ctx.self?.pausedMs ?? 0;
  const durationMs = normalized.endedAt - normalized.startedAt;

  if (
    !Number.isFinite(normalized.startedAt) ||
    !Number.isFinite(normalized.endedAt) ||
    normalized.endedAt <= normalized.startedAt ||
    durationMs <= pausedMs
  ) {
    errors.range = 'rangeInvalid';
  } else if (normalized.endedAt > ctx.now) {
    errors.range = 'inFuture';
  } else {
    const hasOverlap = ctx.sessions.some((other) => {
      if (other.subjectId !== normalized.subjectId || other.id === ctx.self?.id) {
        return false;
      }
      const otherEnd = other.endedAt ?? ctx.now;
      return normalized.startedAt < otherEnd && other.startedAt < normalized.endedAt;
    });

    if (hasOverlap) {
      errors.range = 'overlap';
    } else if (!ctx.confirmLong && durationMs - pausedMs > LONG_SESSION_MS) {
      errors.range = 'longSessionNeedsConfirm';
    }
  }

  if (normalized.note !== undefined && normalized.note.length > SESSION_NOTE_MAX) {
    errors.note = 'noteTooLong';
  }

  return errors;
}
