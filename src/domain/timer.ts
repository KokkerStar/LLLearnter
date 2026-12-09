import type { StudySession } from './types.ts';

export type TimerState = 'idle' | 'running' | 'paused';

function buildSession(fields: {
  id: string;
  subjectId: string;
  startedAt: number;
  endedAt?: number;
  pausedMs: number;
  pausedAt?: number;
  source: StudySession['source'];
  note?: string;
}): StudySession {
  const record: StudySession = {
    id: fields.id,
    subjectId: fields.subjectId,
    startedAt: fields.startedAt,
    pausedMs: fields.pausedMs,
    source: fields.source,
  };

  if (fields.endedAt !== undefined) {
    record.endedAt = fields.endedAt;
  }

  if (fields.pausedAt !== undefined) {
    record.pausedAt = fields.pausedAt;
  }

  if (fields.note !== undefined) {
    record.note = fields.note;
  }

  return record;
}

export function timerState(session: StudySession | undefined): TimerState {
  if (!session || session.endedAt !== undefined) {
    return 'idle';
  }
  if (session.pausedAt !== undefined) {
    return 'paused';
  }
  return 'running';
}

export function pauseSession(session: StudySession, now: number): StudySession {
  const state = timerState(session);
  if (state !== 'running') {
    throw new Error(`Cannot pause session in state ${state}`);
  }

  return buildSession({
    id: session.id,
    subjectId: session.subjectId,
    startedAt: session.startedAt,
    pausedMs: session.pausedMs,
    pausedAt: now,
    source: session.source,
    note: session.note,
  });
}

export function resumeSession(session: StudySession, now: number): StudySession {
  const state = timerState(session);
  if (state !== 'paused' || session.pausedAt === undefined) {
    throw new Error(`Cannot resume session in state ${state}`);
  }

  const addedPause = Math.max(0, now - session.pausedAt);

  return buildSession({
    id: session.id,
    subjectId: session.subjectId,
    startedAt: session.startedAt,
    pausedMs: session.pausedMs + addedPause,
    source: session.source,
    note: session.note,
  });
}

export function stopSession(session: StudySession, endedAt: number): StudySession {
  const state = timerState(session);
  if (state === 'idle') {
    throw new Error(`Cannot stop session in state ${state}`);
  }

  const extraPause =
    session.pausedAt !== undefined && endedAt >= session.pausedAt ? endedAt - session.pausedAt : 0;

  return buildSession({
    id: session.id,
    subjectId: session.subjectId,
    startedAt: session.startedAt,
    endedAt,
    pausedMs: session.pausedMs + extraPause,
    source: session.source,
    note: session.note,
  });
}
