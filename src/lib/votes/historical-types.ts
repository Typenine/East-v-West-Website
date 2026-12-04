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
export type HistoricalFormWithOutcomes = Omit<HistoricalForm, 'questions'> & {
  questions: (HistoricalQuestion & { outcome: HistoricalOutcome })[];
};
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
