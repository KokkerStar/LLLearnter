import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  createBackup,
  parseBackup,
  type BackupError,
} from './backup.ts';
import type { ReviewTopic, StudySession, Subject } from './types.ts';

const MIN = 60 * 1000;
const CLOCK = Date.UTC(2026, 5, 14, 12, 0);

function sampleData(): { subjects: Subject[]; sessions: StudySession[] } {
  const subjects: Subject[] = [
    {
      id: 'sub-a',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
      createdAt: CLOCK - 10 * MIN,
    },
    {
      id: 'sub-b',
      name: 'Fizyka',
      color: '#10b981',
      archivedAt: CLOCK - 5 * MIN,
      createdAt: CLOCK - 20 * MIN,
    },
  ];
  const sessions: StudySession[] = [
    {
      id: 'ses-1',
      subjectId: 'sub-a',
      startedAt: CLOCK - 120 * MIN,
      endedAt: CLOCK - 90 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'rozdział 3',
    },
    {
      id: 'ses-2',
      subjectId: 'sub-b',
      startedAt: CLOCK - 80 * MIN,
      endedAt: CLOCK - 60 * MIN,
      pausedMs: 5 * MIN,
      source: 'timer',
    },
    {
      id: 'ses-3',
      subjectId: 'sub-a',
      startedAt: CLOCK - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    },
  ];
  return { subjects, sessions };
}

describe('backup domain', () => {
  it('K1: round-trips valid backup with optional fields preserved', () => {
    const { subjects, sessions } = sampleData();
    const backup = createBackup(subjects, sessions, CLOCK);

    const parsed = parseBackup(JSON.stringify(backup));

    expect(parsed).toEqual({ ok: true, backup });
  });

  it.each<[string, string, BackupError]>([
    ['malformed JSON', 'nie json', 'notJson'],
    ['JSON null', 'null', 'notBackup'],
    ['JSON array', '[]', 'notBackup'],
    ['unknown format', JSON.stringify({ format: 'x', version: 1 }), 'notBackup'],
    ['string version', JSON.stringify({ format: BACKUP_FORMAT, version: '1' }), 'notBackup'],
  ])('K2: rejects %s with %s', (_label, raw, expected) => {
    expect(parseBackup(raw)).toEqual({ ok: false, error: expected });
  });

  it('K3: rejects valid backup from a newer version with unsupportedVersion', () => {
    const { subjects, sessions } = sampleData();
    const raw = JSON.stringify({
      ...createBackup(subjects, sessions, CLOCK),
      version: BACKUP_VERSION + 1,
    });

    expect(parseBackup(raw)).toEqual({ ok: false, error: 'unsupportedVersion' });
  });

  it.each<[string, (data: Record<string, unknown>) => void]>([
    [
      'invalid subject color',
      (data) => {
        (data.subjects as Record<string, unknown>[])[0]!.color = '#GGGGGG';
      },
    ],
    [
      'weeklyGoalMinutes equal to 0',
      (data) => {
        (data.subjects as Record<string, unknown>[])[0]!.weeklyGoalMinutes = 0;
      },
    ],
    [
      'empty subject name',
      (data) => {
        (data.subjects as Record<string, unknown>[])[0]!.name = '   ';
      },
    ],
    [
      'session endedAt earlier than startedAt',
      (data) => {
        const s = (data.sessions as Record<string, unknown>[])[0]!;
        s.endedAt = (s.startedAt as number) - 1;
      },
    ],
    [
      'invalid session source',
      (data) => {
        (data.sessions as Record<string, unknown>[])[0]!.source = 'x';
      },
    ],
    [
      'negative pausedMs',
      (data) => {
        (data.sessions as Record<string, unknown>[])[0]!.pausedMs = -1;
      },
    ],
    [
      'duplicate session id',
      (data) => {
        (data.sessions as Record<string, unknown>[])[1]!.id = 'ses-1';
      },
    ],
    [
      'two active sessions without endedAt',
      (data) => {
        delete (data.sessions as Record<string, unknown>[])[0]!.endedAt;
      },
    ],
    [
      'non-array subjects',
      (data) => {
        data.subjects = {};
      },
    ],
  ])('K4: rejects %s with invalidData', (_label, mutate) => {
    const { subjects, sessions } = sampleData();
    const candidate = structuredClone(createBackup(subjects, sessions, CLOCK)) as unknown as Record<
      string,
      unknown
    >;
    mutate(candidate);

    expect(parseBackup(JSON.stringify(candidate))).toEqual({ ok: false, error: 'invalidData' });
  });

  it('K5: strips unknown extra fields from subjects and sessions', () => {
    const { subjects, sessions } = sampleData();
    const base = createBackup(subjects, sessions, CLOCK);
    const withExtras = {
      ...base,
      extraTop: true,
      subjects: base.subjects.map((item) => ({ ...item, foo: 'bar' })),
      sessions: base.sessions.map((item) => ({ ...item, foo: 123 })),
    };

    const parsed = parseBackup(JSON.stringify(withExtras));

    expect(parsed).toEqual({ ok: true, backup: base });
    if (parsed.ok) {
      expect('foo' in parsed.backup.subjects[0]!).toBe(false);
      expect('foo' in parsed.backup.sessions[0]!).toBe(false);
    }
  });

  it('K6: accepts empty subjects and sessions arrays', () => {
    const empty = createBackup([], [], CLOCK);

    expect(parseBackup(JSON.stringify(empty))).toEqual({ ok: true, backup: empty });
  });

  it('K7: formats backupFileName using the local date in given timeZone', () => {
    const instant = Date.UTC(2026, 5, 14, 22, 30);

    expect(backupFileName(instant, 'Europe/Warsaw')).toBe('learnter-2026-06-15.json');
    expect(backupFileName(instant, 'America/Los_Angeles')).toBe('learnter-2026-06-14.json');
  });

  it('J1: preserves noteDoneAt when present with note and omits key when absent', () => {
    const { subjects, sessions } = sampleData();
    const withDone: StudySession[] = [
      { ...sessions[0]!, noteDoneAt: CLOCK - 10 * MIN },
      sessions[1]!,
    ];
    const backup = createBackup(subjects, withDone, CLOCK);

    const parsed = parseBackup(JSON.stringify(backup));

    expect(parsed).toEqual({ ok: true, backup });
    if (parsed.ok) {
      expect(parsed.backup.sessions[0]?.noteDoneAt).toBe(CLOCK - 10 * MIN);
      expect('noteDoneAt' in parsed.backup.sessions[1]!).toBe(false);
    }
  });

  it('J2: rejects non-numeric noteDoneAt or noteDoneAt without note with invalidData', () => {
    const { subjects, sessions } = sampleData();

    const wrongType = structuredClone(createBackup(subjects, sessions, CLOCK)) as unknown as Record<
      string,
      unknown
    >;
    (wrongType.sessions as Record<string, unknown>[])[0]!.noteDoneAt = 'x';
    expect(parseBackup(JSON.stringify(wrongType))).toEqual({ ok: false, error: 'invalidData' });

    const withoutNote = structuredClone(
      createBackup(subjects, sessions, CLOCK),
    ) as unknown as Record<string, unknown>;
    (withoutNote.sessions as Record<string, unknown>[])[1]!.noteDoneAt = CLOCK - 10 * MIN;
    expect(parseBackup(JSON.stringify(withoutNote))).toEqual({ ok: false, error: 'invalidData' });
  });

  it('C1: round-trips v2 backup with topics with and without doneAt', () => {
    const { subjects, sessions } = sampleData();
    const topics: ReviewTopic[] = [
      {
        id: 'top-1',
        subjectId: 'sub-a',
        text: 'Całki',
        createdAt: CLOCK - 40 * MIN,
      },
      {
        id: 'top-2',
        subjectId: 'sub-b',
        text: 'Termodynamika',
        createdAt: CLOCK - 30 * MIN,
        doneAt: CLOCK - 10 * MIN,
      },
    ];
    const backup = createBackup(subjects, sessions, CLOCK, topics);
    expect(backup.version).toBe(2);

    const parsed = parseBackup(JSON.stringify(backup));

    expect(parsed).toEqual({ ok: true, backup });
    if (parsed.ok) {
      expect(parsed.backup.version).toBe(2);
      expect(parsed.backup.topics).toEqual(topics);
      expect('doneAt' in parsed.backup.topics[0]!).toBe(false);
    }
  });

  it('C2: parses v1 backups without topics or with ignored topics field as v2 with empty topics', () => {
    const { subjects, sessions } = sampleData();
    const expected = createBackup(subjects, sessions, CLOCK, []);

    const v1WithoutTopics = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: CLOCK,
      subjects,
      sessions,
    });
    expect(parseBackup(v1WithoutTopics)).toEqual({ ok: true, backup: expected });

    const v1WithInvalidTopics = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: CLOCK,
      subjects,
      sessions,
      topics: 'x',
    });
    expect(parseBackup(v1WithInvalidTopics)).toEqual({ ok: true, backup: expected });
  });

  it.each<[string, (data: Record<string, unknown>) => void]>([
    [
      'missing topics array',
      (data) => {
        delete data.topics;
      },
    ],
    [
      'topic with unknown subjectId',
      (data) => {
        (data.topics as Record<string, unknown>[])[0]!.subjectId = 'sub-missing';
      },
    ],
    [
      'topic with untrimmed text',
      (data) => {
        (data.topics as Record<string, unknown>[])[0]!.text = '  x';
      },
    ],
    [
      'topic with empty text',
      (data) => {
        (data.topics as Record<string, unknown>[])[0]!.text = '';
      },
    ],
    [
      'duplicate topic id',
      (data) => {
        (data.topics as Record<string, unknown>[])[1]!.id = 'top-1';
      },
    ],
    [
      'non-numeric topic doneAt',
      (data) => {
        (data.topics as Record<string, unknown>[])[0]!.doneAt = 'x';
      },
    ],
  ])('C3: rejects v2 backup with %s as invalidData', (_label, mutate) => {
    const { subjects, sessions } = sampleData();
    const topics: ReviewTopic[] = [
      { id: 'top-1', subjectId: 'sub-a', text: 'Całki', createdAt: CLOCK - 20 * MIN },
      { id: 'top-2', subjectId: 'sub-b', text: 'Optyka', createdAt: CLOCK - 10 * MIN },
    ];
    const candidate = structuredClone(
      createBackup(subjects, sessions, CLOCK, topics),
    ) as unknown as Record<string, unknown>;
    mutate(candidate);

    expect(parseBackup(JSON.stringify(candidate))).toEqual({ ok: false, error: 'invalidData' });
  });

  it('T19-1: parses legacy lllearnter-2026-06-14.json backup with format lllearnter-backup', async () => {
    const { subjects, sessions } = sampleData();
    const backup = createBackup(subjects, sessions, CLOCK);
    expect(backup.format).toBe('lllearnter-backup');

    const file = new File([JSON.stringify(backup)], 'lllearnter-2026-06-14.json', {
      type: 'application/json',
    });
    const parsed = parseBackup(await file.text());

    expect(parsed).toEqual({ ok: true, backup });
  });
});
