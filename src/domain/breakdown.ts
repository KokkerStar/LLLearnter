export type SubjectShare = {
  subjectId: string;
  ms: number;
  share: number;
};

export function subjectBreakdown(bySubjectMs: Record<string, number>): SubjectShare[] {
  const positiveEntries = Object.entries(bySubjectMs).filter(([, ms]) => ms > 0);
  if (positiveEntries.length === 0) {
    return [];
  }

  let totalMs = 0;
  for (const [, ms] of positiveEntries) {
    totalMs += ms;
  }

  return positiveEntries
    .map(([subjectId, ms]) => ({
      subjectId,
      ms,
      share: ms / totalMs,
    }))
    .sort(
      (a, b) => b.ms - a.ms || (a.subjectId < b.subjectId ? -1 : a.subjectId > b.subjectId ? 1 : 0),
    );
}
