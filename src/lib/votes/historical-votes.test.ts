import { describe, expect, it } from 'vitest';
import archive from '@/data/historical-votes.json';
import { historicalPercentage, isHistoricalOutcome, isHistoricalOptionIndex, hasOptionOutcomes, matchesHistoricalOutcome, type HistoricalQuestionWithOutcomes } from './historical-types';

describe('historical voting archive', () => {
  const questions = archive.forms.flatMap(form => form.questions);
  it('contains the six supplied ballots and 35 distinct questions', () => {
    expect(archive.forms).toHaveLength(6);
    expect(questions).toHaveLength(35);
    expect(new Set(questions.map(q => q.id)).size).toBe(35);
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
  it('preserves the added Pro Bowl meeting result without a location ballot question', () => {
    const ballot = archive.forms.find(f => f.id === '2028-final-location-vote-2026-08-08');
    expect(ballot?.questions).toHaveLength(1);
    expect(ballot?.questions[0].options.map(o => o.votes)).toEqual([11, 1]);
  });
  it('allows option-specific outcomes only for valid choices on 3+ option questions', () => {
    const multi = questions.find(q => q.title === 'Playoff structure')!;
    expect(isHistoricalOptionIndex(multi, 1)).toBe(true);
    for (const index of [-1, 3, 1.5, '1', null]) expect(isHistoricalOptionIndex(multi, index)).toBe(false);
    expect(isHistoricalOptionIndex(questions[0], 0)).toBe(false);
  });
  it('gives explicit option outcomes precedence without changing previous overall records', () => {
    const question: HistoricalQuestionWithOutcomes = {
      id: 'fixture', title: 'test', question: 'test', responseCount: 12, selectionMode: 'multiple',
      options: [{ label: 'a', votes: 9 }, { label: 'b', votes: 8 }, { label: 'c', votes: 2 }],
      outcome: 'passed', optionOutcomes: {},
    };
    expect(hasOptionOutcomes(question)).toBe(false);
    expect(matchesHistoricalOutcome(question, 'passed')).toBe(true);
    question.optionOutcomes = { '0': 'failed', '1': 'failed' };
    expect(hasOptionOutcomes(question)).toBe(true);
    expect(matchesHistoricalOutcome(question, 'passed')).toBe(false);
    expect(matchesHistoricalOutcome(question, 'failed')).toBe(true);
    expect(matchesHistoricalOutcome(question, 'unmarked')).toBe(true);
    expect(question.outcome).toBe('passed');
  });
  it('accepts only explicit supported admin outcomes', () => {
    for (const status of ['passed', 'failed', 'unmarked', 'not_applicable']) expect(isHistoricalOutcome(status)).toBe(true);
    for (const status of ['presumed_passed', 'constructor', null, 1]) expect(isHistoricalOutcome(status)).toBe(false);
  });
});
