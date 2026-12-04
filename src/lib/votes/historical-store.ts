import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import archive from '@/data/historical-votes.json';
import { isHistoricalOutcome, isHistoricalOptionIndex, type HistoricalForm, type HistoricalFormWithOutcomes, type HistoricalOutcome } from './historical-types';

const forms = archive.forms as HistoricalForm[];
const questions = new Map(forms.flatMap(form => form.questions.map(question => [question.id, question] as const)));

export function hasHistoricalQuestion(id: string): boolean {
  return questions.has(id);
}

export async function listHistoricalVotes(): Promise<HistoricalFormWithOutcomes[]> {
  const db = getDb();
  const [result, optionResult] = await Promise.all([
    db.execute(sql`SELECT question_id, outcome FROM historical_vote_outcomes`),
    db.execute(sql`SELECT question_id, option_index, outcome FROM historical_vote_option_outcomes`),
  ]);
  const rows = (result as unknown as { rows: { question_id: string; outcome: unknown }[] }).rows;
  const statuses = new Map<string, HistoricalOutcome>();
  for (const row of rows) {
    if (isHistoricalOutcome(row.outcome)) statuses.set(row.question_id, row.outcome);
  }
  const optionStatuses = new Map<string, Record<string, HistoricalOutcome>>();
  const optionRows = (optionResult as unknown as { rows: { question_id: string; option_index: number; outcome: unknown }[] }).rows;
  for (const row of optionRows) {
    if (!hasHistoricalOption(row.question_id, row.option_index) || !isHistoricalOutcome(row.outcome)) continue;
    const values = optionStatuses.get(row.question_id) ?? {};
    values[String(row.option_index)] = row.outcome;
    optionStatuses.set(row.question_id, values);
  }
  return forms.map(form => ({
    ...form,
    questions: form.questions.map(question => ({
      ...question,
      outcome: statuses.get(question.id) ?? 'unmarked',
      optionOutcomes: optionStatuses.get(question.id) ?? {},
    })),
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

export function hasHistoricalOption(questionId: string, index: unknown): index is number {
  const question = questions.get(questionId);
  return !!question && isHistoricalOptionIndex(question, index);
}

export async function setHistoricalOptionOutcome(questionId: string, optionIndex: number, outcome: HistoricalOutcome): Promise<void> {
  if (!hasHistoricalOption(questionId, optionIndex) || !isHistoricalOutcome(outcome)) throw new Error('Invalid historical option');
  await getDb().execute(sql`
    INSERT INTO historical_vote_option_outcomes (question_id, option_index, outcome)
    VALUES (${questionId}, ${optionIndex}, ${outcome})
    ON CONFLICT (question_id, option_index) DO UPDATE SET outcome = EXCLUDED.outcome, updated_at = now()
  `);
}
