import { describe, expect, it } from 'vitest';
import archive from '@/data/historical-votes.json';
import { historicalPercentage, isHistoricalOutcome } from './historical-types';

describe('historical voting archive', () => {
  const questions = archive.forms.flatMap(form => form.questions);
  it('contains the five supplied ballots and 34 distinct questions', () => {
    expect(archive.forms).toHaveLength(5);
    expect(questions).toHaveLength(34);
    expect(new Set(questions.map(q => q.id)).size).toBe(34);
  });
  it('does not import inferred or predetermined outcomes', () => {
    for (const q of questions) expect(q).not.toHaveProperty('outcome');
  });
  it('preserves counts including zero and multi-select totals', () => {
    for (const q of questions) {
      expect(q.options.every(o => Number.isInteger(o.votes) && o.votes >= 0 && o.votes <= q.responseCount)).toBe(true);
      if (q.selectionMode === 'single') expect(q.options.reduce((n, o) => n + o.votes, 0)).toBe(q.responseCount);
    }
    const multi = questions.filter(q => q.selectionMode === 'multiple');
    expect(multi.map(q => q.options.map(o => o.votes))).toEqual([[9, 8, 2], [7, 10, 4]]);
    expect(multi.map(q => q.responseCount)).toEqual([12, 12]);
    expect(historicalPercentage(10, 12)).toBe(83.3);
  });
  it('accepts only explicit supported admin outcomes', () => {
    for (const status of ['passed', 'failed', 'unmarked', 'not_applicable']) expect(isHistoricalOutcome(status)).toBe(true);
    for (const status of ['presumed_passed', 'constructor', null, 1]) expect(isHistoricalOutcome(status)).toBe(false);
  });
});
