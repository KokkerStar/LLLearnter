export type Subject = {
  id: string;
  name: string;
  color: string;
  weeklyGoalMinutes?: number;
  archivedAt?: number;
  createdAt: number;
};

export type StudySession = {
  id: string;
  subjectId: string;
  startedAt: number;
  endedAt?: number;
  pausedMs: number;
  pausedAt?: number;
  source: 'timer' | 'manual';
  note?: string;
  noteDoneAt?: number;
};

export type ReviewTopic = {
  id: string;
  subjectId: string;
  text: string;
  createdAt: number;
  doneAt?: number;
};

export type DateKey = string;

export type DailySummary = {
  date: DateKey;
  totalMs: number;
  bySubjectMs: Record<string, number>;
};

export type Period = 'today' | '7d' | '30d' | 'all';

export type PeriodSummary = {
  from: DateKey;
  to: DateKey;
  totalMs: number;
  bySubjectMs: Record<string, number>;
};

export type HeatmapCell = {
  date: DateKey;
  totalMs: number;
  level: 0 | 1 | 2 | 3 | 4;
};

export type AggregateOptions = {
  timeZone: string;
  now: number;
};
