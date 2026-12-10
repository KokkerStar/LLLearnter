import { describe, expect, it } from 'vitest';
import { normalizeTopicText, openTopics } from './topics.ts';
import type { ReviewTopic, StudySession } from './types.ts';

const MIN = 60 * 1000;
const TZ = 'Europe/Warsaw';

function finishedSession(
  id: string,
  subjectId: string,
  startedAt: number,
  extra?: Partial<StudySession>,
): StudySession {
  return {
    id,
    subjectId,
    startedAt,
    endedAt: startedAt + 30 * MIN,
    pausedMs: 0,
    source: 'manual',
    ...extra,
  };
}

describe('openTopics', () => {
  it('O1: returns empty array for empty sessions list', () => {
    expect(openTopics([], 'A', TZ)).toEqual([]);
  });

  it('O2: filters finished sessions with note for given subject and sorts by startedAt descending', () => {
    const sessions: StudySession[] = [
      finishedSession('s1', 'A', Date.UTC(2026, 5, 10, 10, 0), { note: 'x' }),
      finishedSession('s2', 'A', Date.UTC(2026, 5, 12, 10, 0), { note: 'y' }),
      finishedSession('s3', 'A', Date.UTC(2026, 5, 13, 10, 0)),
      finishedSession('s4', 'B', Date.UTC(2026, 5, 11, 10, 0), { note: 'z' }),
    ];

    expect(openTopics(sessions, 'A', TZ)).toEqual([
      { kind: 'session', sessionId: 's2', note: 'y', date: '2026-06-12' },
      { kind: 'session', sessionId: 's1', note: 'x', date: '2026-06-10' },
    ]);
  });

  it('O3: excludes mastered sessions and active sessions with note', () => {
    const sessions: StudySession[] = [
      finishedSession('s1', 'A', Date.UTC(2026, 5, 10, 10, 0), {
        note: 'x',
        noteDoneAt: Date.UTC(2026, 5, 11, 10, 0),
      }),
      {
        id: 's2',
        subjectId: 'A',
        startedAt: Date.UTC(2026, 5, 14, 10, 0),
        pausedMs: 0,
        source: 'timer',
        note: 'w',
      },
    ];

    expect(openTopics(sessions, 'A', TZ)).toEqual([]);
  });

  it('O4: derives topic date from startedAt in the given timeZone', () => {
    const sessions: StudySession[] = [
      finishedSession('s1', 'A', Date.UTC(2026, 5, 9, 22, 30), { note: 'x' }),
    ];

    expect(openTopics(sessions, 'A', 'Europe/Warsaw')).toEqual([
      { kind: 'session', sessionId: 's1', note: 'x', date: '2026-06-10' },
    ]);
    expect(openTopics(sessions, 'A', 'America/Los_Angeles')).toEqual([
      { kind: 'session', sessionId: 's1', note: 'x', date: '2026-06-09' },
    ]);
  });

  it('N1: normalizes topic text and enforces non-empty and 200-char limit', () => {
    expect(normalizeTopicText('  całki  ')).toEqual({ ok: true, text: 'całki' });
    expect(normalizeTopicText('   ')).toEqual({ ok: false, error: 'textEmpty' });
    expect(normalizeTopicText('a'.repeat(201))).toEqual({ ok: false, error: 'textTooLong' });
    expect(normalizeTopicText('a'.repeat(200))).toEqual({ ok: true, text: 'a'.repeat(200) });
  });

  it('N2: merges open subject topics with session notes ordered newest first', () => {
    const sessions: StudySession[] = [
      finishedSession('s1', 'A', Date.UTC(2026, 5, 10, 10, 0), { note: 'x' }),
    ];
    const topics: ReviewTopic[] = [
      {
        id: 't1',
        subjectId: 'A',
        text: 't',
        createdAt: Date.UTC(2026, 5, 11, 8, 0),
      },
      {
        id: 't2',
        subjectId: 'A',
        text: 'u',
        createdAt: Date.UTC(2026, 5, 12, 8, 0),
        doneAt: Date.UTC(2026, 5, 13, 8, 0),
      },
      {
        id: 't3',
        subjectId: 'B',
        text: 'v',
        createdAt: Date.UTC(2026, 5, 12, 9, 0),
      },
    ];

    expect(openTopics(sessions, 'A', TZ, topics)).toEqual([
      { kind: 'subject', topicId: 't1', note: 't', date: '2026-06-11' },
      { kind: 'session', sessionId: 's1', note: 'x', date: '2026-06-10' },
    ]);
  });

  it('N3: defaults fourth topics argument to empty list', () => {
    const sessions: StudySession[] = [
      finishedSession('s1', 'A', Date.UTC(2026, 5, 10, 10, 0), { note: 'x' }),
    ];

    expect(openTopics(sessions, 'A', TZ)).toEqual([
      { kind: 'session', sessionId: 's1', note: 'x', date: '2026-06-10' },
    ]);
  });
});
