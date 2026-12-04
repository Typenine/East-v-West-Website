export type HistoricalOutcome = 'unmarked' | 'passed' | 'failed' | 'not_applicable';
export type HistoricalQuestion = {
  id: string;
  title: string;
  question: string;
  responseCount: number;
  selectionMode: 'single' | 'multiple';
  threshold?: 'majority' | 'supermajority';
  options: { label: string; votes: number }[];
  notes?: string;
};
export type HistoricalForm = {
  id: string;
  title: string;
  createdDate: string;
  meetingDate?: string;
  questions: HistoricalQuestion[];
};
export type HistoricalQuestionWithOutcomes = HistoricalQuestion & {
  outcome: HistoricalOutcome;
  optionOutcomes: Record<string, HistoricalOutcome>;
};
export type HistoricalFormWithOutcomes = Omit<HistoricalForm, 'questions'> & {
  questions: HistoricalQuestionWithOutcomes[];
};
export function supportsOptionOutcomes(question: Pick<HistoricalQuestion, 'options'>): boolean {
  return question.options.length >= 3;
}
// Labels are preserved verbatim in the immutable source archive; the index is
// scoped to the stable question ID, and existing option ordering must be retained.
export function isHistoricalOptionIndex(question: Pick<HistoricalQuestion, 'options'>, index: unknown): index is number {
  return supportsOptionOutcomes(question) && typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < question.options.length;
}
export function hasOptionOutcomes(question: HistoricalQuestionWithOutcomes): boolean {
  return supportsOptionOutcomes(question) && Object.values(question.optionOutcomes).some(value => value !== 'unmarked');
}
export function matchesHistoricalOutcome(question: HistoricalQuestionWithOutcomes, outcome: string): boolean {
  if (outcome === 'all') return true;
  if (hasOptionOutcomes(question)) return question.options.some((_, index) => (question.optionOutcomes[String(index)] ?? 'unmarked') === outcome);
  return question.outcome === outcome;
}
export const HISTORICAL_OUTCOMES: Record<HistoricalOutcome, string> = {
  unmarked: 'Unmarked',
  passed: 'Passed',
  failed: 'Failed',
  not_applicable: 'Not applicable',
};
export function isHistoricalOutcome(value: unknown): value is HistoricalOutcome {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(HISTORICAL_OUTCOMES, value);
}
export function historicalPercentage(votes: number, responses: number): number {
  return responses > 0 ? Math.round(votes / responses * 1000) / 10 : 0;
}
