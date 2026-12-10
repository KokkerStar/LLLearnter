import { SUBJECT_NAME_MAX, WEEKLY_GOAL_MAX_MINUTES } from './subject.ts';
import { toDateKey } from './time.ts';
import type { StudySession, Subject } from './types.ts';

export const BACKUP_FORMAT = 'lllearnter-backup';
export const BACKUP_VERSION = 1;

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/;

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  subjects: Subject[];
  sessions: StudySession[];
};

export type BackupError = 'notJson' | 'notBackup' | 'unsupportedVersion' | 'invalidData';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function parseSubject(value: unknown): Subject | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const { id, name, color, weeklyGoalMinutes, archivedAt, createdAt } = value;

  if (!isNonEmptyString(id)) {
    return undefined;
  }
  if (typeof name !== 'string') {
    return undefined;
  }
  const trimmedLength = name.trim().length;
  if (trimmedLength < 1 || trimmedLength > SUBJECT_NAME_MAX) {
    return undefined;
  }
  if (typeof color !== 'string' || !HEX_COLOR_RE.test(color)) {
    return undefined;
  }
  if (!isFiniteNumber(createdAt)) {
    return undefined;
  }
  if (
    weeklyGoalMinutes !== undefined &&
    (typeof weeklyGoalMinutes !== 'number' ||
      !Number.isInteger(weeklyGoalMinutes) ||
      weeklyGoalMinutes < 1 ||
      weeklyGoalMinutes > WEEKLY_GOAL_MAX_MINUTES)
  ) {
    return undefined;
  }
  if (archivedAt !== undefined && !isFiniteNumber(archivedAt)) {
    return undefined;
  }

  const subject: Subject = {
    id,
    name,
    color,
    createdAt,
  };
  if (weeklyGoalMinutes !== undefined) {
    subject.weeklyGoalMinutes = weeklyGoalMinutes;
  }
  if (archivedAt !== undefined) {
    subject.archivedAt = archivedAt;
  }
  return subject;
}

function parseSession(value: unknown): StudySession | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const { id, subjectId, startedAt, endedAt, pausedMs, pausedAt, source, note, noteDoneAt } = value;

  if (!isNonEmptyString(id) || !isNonEmptyString(subjectId)) {
    return undefined;
  }
  if (!isFiniteNumber(startedAt)) {
    return undefined;
  }
  if (endedAt !== undefined && (!isFiniteNumber(endedAt) || endedAt < startedAt)) {
    return undefined;
  }
  if (!isFiniteNumber(pausedMs) || pausedMs < 0) {
    return undefined;
  }
  if (pausedAt !== undefined && !isFiniteNumber(pausedAt)) {
    return undefined;
  }
  if (source !== 'timer' && source !== 'manual') {
    return undefined;
  }
  if (note !== undefined && typeof note !== 'string') {
    return undefined;
  }
  if (noteDoneAt !== undefined && (!isFiniteNumber(noteDoneAt) || note === undefined)) {
    return undefined;
  }

  const session: StudySession = {
    id,
    subjectId,
    startedAt,
    pausedMs,
    source,
  };
  if (endedAt !== undefined) {
    session.endedAt = endedAt;
  }
  if (pausedAt !== undefined) {
    session.pausedAt = pausedAt;
  }
  if (note !== undefined) {
    session.note = note;
  }
  if (noteDoneAt !== undefined) {
    session.noteDoneAt = noteDoneAt;
  }
  return session;
}

export function createBackup(
  subjects: Subject[],
  sessions: StudySession[],
  exportedAt: number,
): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    subjects,
    sessions,
  };
}

export function parseBackup(
  text: string,
): { ok: true; backup: Backup } | { ok: false; error: BackupError } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'notJson' };
  }

  if (
    !isRecord(raw) ||
    raw.format !== BACKUP_FORMAT ||
    typeof raw.version !== 'number' ||
    !Number.isInteger(raw.version) ||
    raw.version < 1
  ) {
    return { ok: false, error: 'notBackup' };
  }

  if (raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'unsupportedVersion' };
  }

  if (
    !isFiniteNumber(raw.exportedAt) ||
    !Array.isArray(raw.subjects) ||
    !Array.isArray(raw.sessions)
  ) {
    return { ok: false, error: 'invalidData' };
  }

  const subjects: Subject[] = [];
  const subjectIds = new Set<string>();
  for (const item of raw.subjects) {
    const parsed = parseSubject(item);
    if (!parsed || subjectIds.has(parsed.id)) {
      return { ok: false, error: 'invalidData' };
    }
    subjectIds.add(parsed.id);
    subjects.push(parsed);
  }

  const sessions: StudySession[] = [];
  const sessionIds = new Set<string>();
  let activeCount = 0;
  for (const item of raw.sessions) {
    const parsed = parseSession(item);
    if (!parsed || sessionIds.has(parsed.id)) {
      return { ok: false, error: 'invalidData' };
    }
    if (parsed.endedAt === undefined) {
      activeCount += 1;
      if (activeCount > 1) {
        return { ok: false, error: 'invalidData' };
      }
    }
    sessionIds.add(parsed.id);
    sessions.push(parsed);
  }

  return {
    ok: true,
    backup: createBackup(subjects, sessions, raw.exportedAt),
  };
}

export function backupFileName(exportedAt: number, timeZone: string): string {
  return `lllearnter-${toDateKey(exportedAt, timeZone)}.json`;
}
