import { describe, expect, it } from 'vitest';
import { SESSION_NOTE_MAX, normalizeSessionInput, validateSessionInput } from './sessionInput.ts';
import type { StudySession, Subject } from './types.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function utc(hour: number, minute = 0): number {
  return Date.UTC(2026, 5, 14, hour, minute);
}

function subject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: 'sub-1',
    name: 'Matematyka',
    color: '#3b82f6',
    createdAt: utc(8),
    ...overrides,
  };
}

function session(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 'ses-1',
    subjectId: 'sub-1',
    startedAt: utc(10),
    endedAt: utc(12),
    pausedMs: 0,
    source: 'timer',
    ...overrides,
  };
}

describe('sessionInput validation', () => {
  it('M1: rejects non-positive range and edits where pausedMs >= duration as rangeInvalid', () => {
    const sub = subject();
    const now = utc(15);

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: utc(10), endedAt: utc(10) },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({ range: 'rangeInvalid' });

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: utc(11), endedAt: utc(10) },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({ range: 'rangeInvalid' });

    const self = session({ startedAt: utc(10), endedAt: utc(11), pausedMs: 30 * MIN });
    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: utc(10), endedAt: utc(10, 30) },
        { subjects: [sub], sessions: [self], now, self },
      ),
    ).toEqual({ range: 'rangeInvalid' });
  });

  it('M2: allows endedAt equal to now and rejects endedAt in the future as inFuture', () => {
    const sub = subject();
    const now = utc(12);

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: utc(10), endedAt: now },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({});

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: utc(10), endedAt: now + 1 },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({ range: 'inFuture' });
  });

  it('M3: detects half-open interval overlap within the same subject including active sessions', () => {
    const sub1 = subject({ id: 'sub-1' });
    const sub2 = subject({ id: 'sub-2', name: 'Fizyka' });
    const existing = session({
      id: 'ses-1',
      subjectId: 'sub-1',
      startedAt: utc(10),
      endedAt: utc(12),
    });
    const now = utc(14);

    // Same subject overlapping 10:00-12:00 with 11:00-13:00 → overlap
    expect(
      validateSessionInput(
        { subjectId: 'sub-1', startedAt: utc(11), endedAt: utc(13) },
        { subjects: [sub1, sub2], sessions: [existing], now },
      ),
    ).toEqual({ range: 'overlap' });

    // Adjacent 12:00-13:00 → no overlap
    expect(
      validateSessionInput(
        { subjectId: 'sub-1', startedAt: utc(12), endedAt: utc(13) },
        { subjects: [sub1, sub2], sessions: [existing], now },
      ),
    ).toEqual({});

    // Different subject 11:00-13:00 → no overlap
    expect(
      validateSessionInput(
        { subjectId: 'sub-2', startedAt: utc(11), endedAt: utc(13) },
        { subjects: [sub1, sub2], sessions: [existing], now },
      ),
    ).toEqual({});

    // Active session starting 11:00 (now 14:00) vs 13:00-13:30 → overlap
    const active = session({
      id: 'ses-active',
      subjectId: 'sub-1',
      startedAt: utc(11),
      endedAt: undefined,
    });
    expect(
      validateSessionInput(
        { subjectId: 'sub-1', startedAt: utc(13), endedAt: utc(13, 30) },
        { subjects: [sub1, sub2], sessions: [active], now },
      ),
    ).toEqual({ range: 'overlap' });

    // Editing the same session (self) does not overlap itself
    expect(
      validateSessionInput(
        { subjectId: 'sub-1', startedAt: utc(10, 30), endedAt: utc(12, 30) },
        { subjects: [sub1, sub2], sessions: [existing], now, self: existing },
      ),
    ).toEqual({});
  });

  it('M4: rejects missing or archived subject except editing self with its own archived subject', () => {
    const archived = subject({ id: 'sub-arch', archivedAt: utc(9) });
    const self = session({
      id: 'ses-1',
      subjectId: 'sub-arch',
      startedAt: utc(10),
      endedAt: utc(11),
    });
    const now = utc(14);

    expect(
      validateSessionInput(
        { subjectId: 'missing', startedAt: utc(10), endedAt: utc(11) },
        { subjects: [archived], sessions: [], now },
      ),
    ).toEqual({ subjectId: 'subjectUnavailable' });

    expect(
      validateSessionInput(
        { subjectId: 'sub-arch', startedAt: utc(10), endedAt: utc(11) },
        { subjects: [archived], sessions: [], now },
      ),
    ).toEqual({ subjectId: 'subjectUnavailable' });

    expect(
      validateSessionInput(
        { subjectId: 'sub-arch', startedAt: utc(10), endedAt: utc(11, 30) },
        { subjects: [archived], sessions: [self], now, self },
      ),
    ).toEqual({});
  });

  it('M5: allows 12h session, requires confirmLong for 12h01m, and allows with confirmLong', () => {
    const sub = subject();
    const start = utc(0);
    const now = start + 14 * HOUR;

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: start, endedAt: start + 12 * HOUR },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({});

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: start, endedAt: start + 12 * HOUR + MIN },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({ range: 'longSessionNeedsConfirm' });

    expect(
      validateSessionInput(
        { subjectId: sub.id, startedAt: start, endedAt: start + 12 * HOUR + MIN },
        { subjects: [sub], sessions: [], now, confirmLong: true },
      ),
    ).toEqual({});
  });

  it('M6: trims note, omits blank note key, and rejects note over 200 chars', () => {
    const sub = subject();
    const now = utc(14);

    const trimmed = normalizeSessionInput({
      subjectId: sub.id,
      startedAt: utc(10),
      endedAt: utc(11),
      note: '  abc  ',
    });
    expect(trimmed.note).toBe('abc');

    const blank = normalizeSessionInput({
      subjectId: sub.id,
      startedAt: utc(10),
      endedAt: utc(11),
      note: '   ',
    });
    expect('note' in blank).toBe(false);

    expect(
      validateSessionInput(
        {
          subjectId: sub.id,
          startedAt: utc(10),
          endedAt: utc(11),
          note: 'a'.repeat(SESSION_NOTE_MAX + 1),
        },
        { subjects: [sub], sessions: [], now },
      ),
    ).toEqual({ note: 'noteTooLong' });
  });
});
