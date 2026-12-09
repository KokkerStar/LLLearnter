import { describe, expect, it } from 'vitest';
import { subjectBreakdown } from './breakdown.ts';

const MIN = 60 * 1000;

describe('subjectBreakdown', () => {
  it('B1: returns empty list for empty map or only zero-ms subjects', () => {
    expect(subjectBreakdown({})).toEqual([]);
    expect(subjectBreakdown({ a: 0 })).toEqual([]);
  });

  it('B2: excludes zero-ms entries, sorts descending by ms, and computes shares from ms', () => {
    const result = subjectBreakdown({ a: 30 * MIN, b: 90 * MIN, c: 0 });

    expect(result).toHaveLength(2);
    expect(result[0]?.subjectId).toBe('b');
    expect(result[0]?.ms).toBe(90 * MIN);
    expect(result[0]?.share).toBeCloseTo(0.75);
    expect(result[1]?.subjectId).toBe('a');
    expect(result[1]?.ms).toBe(30 * MIN);
    expect(result[1]?.share).toBeCloseTo(0.25);
  });

  it('B3: breaks equal-ms ties by ascending subjectId', () => {
    const result = subjectBreakdown({ y: 10, x: 10 });

    expect(result.map((item) => item.subjectId)).toEqual(['x', 'y']);
    expect(result[0]?.share).toBeCloseTo(0.5);
    expect(result[1]?.share).toBeCloseTo(0.5);
  });
});
