import type { ReviewTopic, StudySession, Subject } from '../domain/index.ts';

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

export interface TopicRepository {
  /** Returns all topics sorted by createdAt ascending. */
  listAll(): Promise<ReviewTopic[]>;
  get(id: string): Promise<ReviewTopic | undefined>;
  /** Upserts a topic by id. */
  save(topic: ReviewTopic): Promise<void>;
  /** Deletes a topic by id. Succeeds without error if id does not exist. */
  delete(id: string): Promise<void>;
}

export type Repositories = {
  subjects: SubjectRepository;
  sessions: SessionRepository;
  topics: TopicRepository;
  /** Removes all subjects, sessions, and topics and saves the given ones atomically. On error, rejects and keeps previous data. */
  replaceAll(data: {
    subjects: Subject[];
    sessions: StudySession[];
    topics?: ReviewTopic[];
  }): Promise<void>;
  close(): void;
};
