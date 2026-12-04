import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import archive from '@/data/historical-votes.json';
import { isHistoricalOutcome, type HistoricalForm, type HistoricalFormWithOutcomes, type HistoricalOutcome } from './historical-types';

const forms = archive.forms as HistoricalForm[];
const questionIds = new Set(forms.flatMap(form => form.questions.map(question => question.id)));

export function hasHistoricalQuestion(id: string): boolean {
  return questionIds.has(id);
}

export async function listHistoricalVotes(): Promise<HistoricalFormWithOutcomes[]> {
  const result = await getDb().execute(sql`SELECT question_id, outcome FROM historical_vote_outcomes`);
  const rows = (result as unknown as { rows: { question_id: string; outcome: unknown }[] }).rows;
  const statuses = new Map<string, HistoricalOutcome>();
  for (const row of rows) {
    if (isHistoricalOutcome(row.outcome)) statuses.set(row.question_id, row.outcome);
  }
  return forms.map(form => ({
    ...form,
    questions: form.questions.map(question => ({ ...question, outcome: statuses.get(question.id) ?? 'unmarked' })),
  }));
}

export async function setHistoricalOutcome(questionId: string, outcome: HistoricalOutcome): Promise<void> {
  if (!hasHistoricalQuestion(questionId) || !isHistoricalOutcome(outcome)) throw new Error('Invalid historical vote');
  await getDb().execute(sql`
    INSERT INTO historical_vote_outcomes (question_id, outcome)
    VALUES (${questionId}, ${outcome})
    ON CONFLICT (question_id) DO UPDATE SET outcome = EXCLUDED.outcome, updated_at = now()
  `);
}
