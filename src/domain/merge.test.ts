import { describe, expect, it } from 'vitest';
import { mergeData, type DataSet } from './merge.ts';
import type { ReviewTopic, StudySession, Subject } from './types.ts';

const MIN = 60 * 1000;
const BASE_CREATED = Date.UTC(2026, 5, 1, 8, 0);

function subject(overrides: Partial<Subject> & { id: string; name: string }): Subject {
  return {
    color: '#3b82f6',
    createdAt: BASE_CREATED,
    ...overrides,
  };
}

function session(
  overrides: Partial<StudySession> & { id: string; subjectId: string; startedAt: number },
): StudySession {
  return {
    pausedMs: 0,
    source: 'manual',
    ...overrides,
  };
}

function topic(
  overrides: Partial<ReviewTopic> & { id: string; subjectId: string; text: string },
): ReviewTopic {
  return {
    createdAt: BASE_CREATED + 10 * MIN,
    ...overrides,
  };
}

const EMPTY: DataSet = { subjects: [], sessions: [], topics: [] };

const L1 = subject({ id: 'L1', name: 'Matematyka', color: '#3b82f6', weeklyGoalMinutes: 120 });
const LS1 = session({
  id: 'Ls1',
  subjectId: 'L1',
  startedAt: Date.UTC(2026, 5, 10, 10, 0),
  endedAt: Date.UTC(2026, 5, 10, 11, 0),
  note: 'Pochodne',
});
const LT1 = topic({ id: 'Lt1', subjectId: 'L1', text: 'Granice funkcji' });

const P1 = subject({ id: 'P1', name: ' matematyka ', color: '#ef4444' });
const P2 = subject({ id: 'P2', name: 'Fizyka', color: '#10b981' });
const P3 = subject({
  id: 'P3',
  name: 'Chemia',
  color: '#f59e0b',
  archivedAt: Date.UTC(2026, 5, 5, 12, 0),
});

const LOCAL_BASE: DataSet = {
  subjects: [L1],
  sessions: [LS1],
  topics: [LT1],
};

describe('mergeData', () => {
  it('T17-M1: handles empty incoming or empty local datasets without mutating inputs', () => {
    const localSnapshot = structuredClone(LOCAL_BASE);
    const fromEmptyIncoming = mergeData(LOCAL_BASE, EMPTY);

    expect(fromEmptyIncoming.data).toEqual(LOCAL_BASE);
    expect(fromEmptyIncoming.summary).toEqual({
      added: { subjects: 0, sessions: 0, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(LOCAL_BASE).toEqual(localSnapshot);

    const incoming: DataSet = {
      subjects: [P1, P2, P3],
      sessions: [
        session({
          id: 'Ps1',
          subjectId: P1.id,
          startedAt: Date.UTC(2026, 5, 11, 10, 0),
          endedAt: Date.UTC(2026, 5, 11, 11, 0),
        }),
      ],
      topics: [topic({ id: 'Pt1', subjectId: P2.id, text: 'Kinematyka' })],
    };
    const incomingSnapshot = structuredClone(incoming);
    const intoEmptyLocal = mergeData(EMPTY, incoming);

    expect(intoEmptyLocal.data).toEqual(incoming);
    expect(intoEmptyLocal.summary).toEqual({
      added: { subjects: 3, sessions: 1, topics: 1 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(incoming).toEqual(incomingSnapshot);
  });

  it('T17-M2: joins active incoming subject matching local name (trimmed, case-insensitive) and remaps session and topic subjectId', () => {
    const p1Session = session({
      id: 'Ps1',
      subjectId: P1.id,
      startedAt: Date.UTC(2026, 5, 11, 10, 0),
      endedAt: Date.UTC(2026, 5, 11, 11, 0),
      note: 'Całki',
    });
    const p1Topic = topic({ id: 'Pt1', subjectId: P1.id, text: 'Szeregi' });
    const incoming: DataSet = {
      subjects: [P1, P2],
      sessions: [p1Session],
      topics: [p1Topic],
    };

    const result = mergeData(LOCAL_BASE, incoming);

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 1, topics: 1 },
      joinedSubjects: 1,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(result.data.subjects).toEqual([L1, P2]);
    expect(result.data.sessions).toEqual([LS1, { ...p1Session, subjectId: L1.id }]);
    expect(result.data.topics).toEqual([LT1, { ...p1Topic, subjectId: L1.id }]);
    expect(p1Session.subjectId).toBe(P1.id);
    expect(p1Topic.subjectId).toBe(P1.id);
  });

  it('T17-M3: adds archived incoming subject with the same name as a separate archived subject', () => {
    const archivedMath = subject({
      id: 'P3',
      name: 'Matematyka',
      color: '#f59e0b',
      archivedAt: Date.UTC(2026, 5, 5, 12, 0),
    });
    const result = mergeData(LOCAL_BASE, {
      subjects: [archivedMath],
      sessions: [],
      topics: [],
    });

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 0, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(result.data.subjects).toEqual([L1, archivedMath]);
  });

  it('T17-M4: keeps local records unchanged and counts skipped.existing when incoming IDs match local IDs with different fields', () => {
    const incoming: DataSet = {
      subjects: [
        subject({ id: L1.id, name: 'Zmieniona nazwa', color: '#000000', weeklyGoalMinutes: 300 }),
      ],
      sessions: [
        session({
          id: LS1.id,
          subjectId: L1.id,
          startedAt: Date.UTC(2026, 5, 10, 12, 0),
          endedAt: Date.UTC(2026, 5, 10, 13, 0),
          note: 'Inna notatka',
        }),
      ],
      topics: [topic({ id: LT1.id, subjectId: L1.id, text: 'Inny temat', doneAt: BASE_CREATED })],
    };

    const result = mergeData(LOCAL_BASE, incoming);

    expect(result.summary).toEqual({
      added: { subjects: 0, sessions: 0, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 3, overlapping: 0, active: 0 },
    });
    expect(result.data).toEqual(LOCAL_BASE);
  });

  it('T17-M5: skips incoming session overlapping a local session after subject join, but adds another subject session at the same time', () => {
    const overlappingP1 = session({
      id: 'Ps-overlap',
      subjectId: P1.id,
      startedAt: Date.UTC(2026, 5, 10, 10, 30),
      endedAt: Date.UTC(2026, 5, 10, 11, 30),
    });
    const concurrentP2 = session({
      id: 'Ps-p2',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 10, 10, 30),
      endedAt: Date.UTC(2026, 5, 10, 11, 30),
    });

    const result = mergeData(LOCAL_BASE, {
      subjects: [P1, P2],
      sessions: [overlappingP1, concurrentP2],
      topics: [],
    });

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 1, topics: 0 },
      joinedSubjects: 1,
      skipped: { existing: 0, overlapping: 1, active: 0 },
    });
    expect(result.data.sessions).toEqual([LS1, concurrentP2]);
  });

  it('T17-M6: adds earlier incoming session and skips overlapping later incoming session for the same subject regardless of input order', () => {
    const earlier = session({
      id: 'Ps-early',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 11, 9, 0),
      endedAt: Date.UTC(2026, 5, 11, 10, 0),
    });
    const later = session({
      id: 'Ps-late',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 11, 9, 30),
      endedAt: Date.UTC(2026, 5, 11, 10, 30),
    });

    const result = mergeData(LOCAL_BASE, {
      subjects: [P2],
      sessions: [later, earlier],
      topics: [],
    });

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 1, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 1, active: 0 },
    });
    expect(result.data.sessions).toEqual([LS1, earlier]);
  });

  it('T17-M7: skips incoming active session without endedAt and preserves local active session', () => {
    const localActive = session({
      id: 'Ls-active',
      subjectId: L1.id,
      startedAt: Date.UTC(2026, 5, 14, 11, 0),
      source: 'timer',
    });
    const incomingActive = session({
      id: 'Ps-active',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 14, 11, 30),
      source: 'timer',
    });
    const localWithActive: DataSet = {
      subjects: [L1],
      sessions: [LS1, localActive],
      topics: [LT1],
    };

    const result = mergeData(localWithActive, {
      subjects: [P2],
      sessions: [incomingActive],
      topics: [],
    });

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 0, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 0, active: 1 },
    });
    expect(result.data.sessions).toEqual([LS1, localActive]);
  });

  it('T17-M8: adds adjacent sessions for the same subject when one ends exactly as the next starts', () => {
    const first = session({
      id: 'Ps-1',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 11, 9, 0),
      endedAt: Date.UTC(2026, 5, 11, 10, 0),
    });
    const second = session({
      id: 'Ps-2',
      subjectId: P2.id,
      startedAt: Date.UTC(2026, 5, 11, 10, 0),
      endedAt: Date.UTC(2026, 5, 11, 11, 0),
    });

    const result = mergeData(LOCAL_BASE, {
      subjects: [P2],
      sessions: [first, second],
      topics: [],
    });

    expect(result.summary).toEqual({
      added: { subjects: 1, sessions: 2, topics: 0 },
      joinedSubjects: 0,
      skipped: { existing: 0, overlapping: 0, active: 0 },
    });
    expect(result.data.sessions).toEqual([LS1, first, second]);
  });

  it('T17-M9: is idempotent when merging the same incoming data a second time', () => {
    const incoming: DataSet = {
      subjects: [P1, P2, P3],
      sessions: [
        session({
          id: 'Ps1',
          subjectId: P1.id,
          startedAt: Date.UTC(2026, 5, 11, 10, 0),
          endedAt: Date.UTC(2026, 5, 11, 11, 0),
        }),
        session({
          id: 'Ps-active',
          subjectId: P2.id,
          startedAt: Date.UTC(2026, 5, 14, 11, 30),
          source: 'timer',
        }),
      ],
      topics: [
        topic({ id: 'Pt1', subjectId: P1.id, text: 'Szeregi' }),
        topic({ id: 'Pt2', subjectId: P2.id, text: 'Optyka' }),
      ],
    };

    const firstMerge = mergeData(LOCAL_BASE, incoming);
    const secondMerge = mergeData(firstMerge.data, incoming);

    expect(secondMerge.summary.added).toEqual({ subjects: 0, sessions: 0, topics: 0 });
    expect(secondMerge.data).toEqual(firstMerge.data);
  });
});
