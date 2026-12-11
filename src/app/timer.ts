import {
  isLongSession,
  pauseSession,
  resumeSession,
  SESSION_NOTE_MAX,
  stopSession,
  timerState,
  type StudySession,
} from '../domain/index.ts';
import type { ChangeEmitter } from './events.ts';
import type { AppDeps } from './subjects.ts';

export type TimerError =
  | 'activeExists'
  | 'subjectUnavailable'
  | 'noActive'
  | 'invalidState'
  | 'longSessionNeedsConfirm'
  | 'endInvalid'
  | 'noteTooLong';

export type TimerResult = { ok: true; session: StudySession } | { ok: false; error: TimerError };

export type TimerService = {
  getActive(): Promise<StudySession | undefined>;
  start(subjectId: string): Promise<TimerResult>;
  pause(): Promise<TimerResult>;
  resume(): Promise<TimerResult>;
  stop(endedAt?: number): Promise<TimerResult>;
  setNote(note: string): Promise<TimerResult>;
};

export function createTimerService(deps: AppDeps, events?: ChangeEmitter): TimerService {
  const { repos, now, newId } = deps;

  return {
    getActive() {
      return repos.sessions.getActive();
    },

    async start(subjectId) {
      const active = await repos.sessions.getActive();
      if (active) {
        return { ok: false, error: 'activeExists' };
      }

      const subject = await repos.subjects.get(subjectId);
      if (!subject || subject.archivedAt !== undefined) {
        return { ok: false, error: 'subjectUnavailable' };
      }

      const session: StudySession = {
        id: newId(),
        subjectId,
        startedAt: now(),
        pausedMs: 0,
        source: 'timer',
      };

      await repos.sessions.save(session);
      events?.emit();
      return { ok: true, session };
    },

    async pause() {
      const active = await repos.sessions.getActive();
      if (!active) {
        return { ok: false, error: 'noActive' };
      }

      if (timerState(active) !== 'running') {
        return { ok: false, error: 'invalidState' };
      }

      const paused = pauseSession(active, now());
      await repos.sessions.save(paused);
      events?.emit();
      return { ok: true, session: paused };
    },

    async resume() {
      const active = await repos.sessions.getActive();
      if (!active) {
        return { ok: false, error: 'noActive' };
      }

      if (timerState(active) !== 'paused') {
        return { ok: false, error: 'invalidState' };
      }

      const resumed = resumeSession(active, now());
      await repos.sessions.save(resumed);
      events?.emit();
      return { ok: true, session: resumed };
    },

    async stop(endedAt) {
      const active = await repos.sessions.getActive();
      if (!active) {
        return { ok: false, error: 'noActive' };
      }

      const currentNow = now();

      if (endedAt === undefined) {
        if (isLongSession(active, currentNow)) {
          return { ok: false, error: 'longSessionNeedsConfirm' };
        }
        const stopped = stopSession(active, currentNow);
        await repos.sessions.save(stopped);
        events?.emit();
        return { ok: true, session: stopped };
      }

      if (!Number.isFinite(endedAt) || endedAt <= active.startedAt || endedAt > currentNow) {
        return { ok: false, error: 'endInvalid' };
      }

      const stopped = stopSession(active, endedAt);
      await repos.sessions.save(stopped);
      events?.emit();
      return { ok: true, session: stopped };
    },

    async setNote(note) {
      const active = await repos.sessions.getActive();
      if (!active) {
        return { ok: false, error: 'noActive' };
      }

      const trimmed = note.trim();
      if (trimmed.length > SESSION_NOTE_MAX) {
        return { ok: false, error: 'noteTooLong' };
      }

      if (trimmed === (active.note ?? '')) {
        return { ok: true, session: active };
      }

      const updated: StudySession = { ...active };
      if (trimmed.length === 0) {
        delete updated.note;
      } else {
        updated.note = trimmed;
      }

      await repos.sessions.save(updated);
      events?.emit();
      return { ok: true, session: updated };
    },
  };
}
