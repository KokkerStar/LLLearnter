import type { StudySession, Subject } from '../domain/index.ts';

export interface SubjectRepository {
  /** Returns subjects sorted by createdAt ascending. Archived subjects are excluded by default. */
  list(opts?: { includeArchived?: boolean }): Promise<Subject[]>;
  get(id: string): Promise<Subject | undefined>;
  /** Upserts a subject by id. */
  save(subject: Subject): Promise<void>;
}

export interface SessionRepository {
  /** Returns all sessions sorted by startedAt ascending. */
  listAll(): Promise<StudySession[]>;
  /**
   * Returns sessions where [startedAt, endedAt ?? +Infinity) intersects [from, to),
   * sorted by startedAt ascending.
   */
  listOverlapping(from: number, to: number): Promise<StudySession[]>;
  get(id: string): Promise<StudySession | undefined>;
  /** Returns the active session (without endedAt), or undefined if none exists. */
  getActive(): Promise<StudySession | undefined>;
  /** Upserts a session by id. */
  save(session: StudySession): Promise<void>;
  /** Deletes a session by id. Succeeds without error if id does not exist. */
  delete(id: string): Promise<void>;
}

export type Repositories = {
  subjects: SubjectRepository;
  sessions: SessionRepository;
  /** Removes all subjects and sessions and saves the given ones atomically. On error, rejects and keeps previous data. */
  replaceAll(data: { subjects: Subject[]; sessions: StudySession[] }): Promise<void>;
  close(): void;
};
