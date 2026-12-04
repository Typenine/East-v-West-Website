import { sql } from 'drizzle-orm';
import { getDb } from './client';
import { firstRowFromExecute } from './execute-rows';
import type { ProposalDecision } from '@/lib/votes/publication';

export async function getSuggestionDecisions(pollId: string): Promise<Record<string,ProposalDecision>> {
  const row=firstRowFromExecute(await getDb().execute(sql`SELECT suggestion_decisions FROM polls WHERE id=${pollId}::uuid`));
  const value=row?.suggestion_decisions;
  return value && typeof value==='object' && !Array.isArray(value) ? value as Record<string,ProposalDecision> : {};
}
export async function saveVotePublication(pollId: string, questionIds:string[], roundIds:string[], decisions:Record<string,ProposalDecision>, mappedIds:string[]): Promise<boolean> {
  const q=JSON.stringify(questionIds), r=JSON.stringify(roundIds), d=JSON.stringify(decisions), m=JSON.stringify(mappedIds);
  // One statement publishes only the selected items and updates only explicitly
  // mapped suggestions. Hidden decisions never appear on the Suggestions page.
  const result=await getDb().execute(sql`
    WITH updated AS (
      UPDATE polls SET published_question_ids=ARRAY(SELECT jsonb_array_elements_text(${q}::jsonb)),
        suggestion_decisions=${d}::jsonb, result_visibility='admin_publish',
        results_published_at=CASE WHEN jsonb_array_length(${q}::jsonb)>0 THEN now() ELSE NULL END
      WHERE id=${pollId}::uuid AND status='closed'
      RETURNING id, linked_suggestion_ids
    ), rounds_updated AS (
      UPDATE poll_rounds pr SET results_published_at=CASE WHEN pr.id::text IN (SELECT jsonb_array_elements_text(${r}::jsonb)) THEN COALESCE(pr.results_published_at,now()) ELSE NULL END
      FROM updated u WHERE pr.poll_id=u.id AND pr.status='closed'
      RETURNING pr.id
    ), suggestions_updated AS (
      UPDATE suggestions s SET vote_tag=CASE ${d}::jsonb ->> s.id::text WHEN 'passed' THEN 'vote_passed' WHEN 'failed' THEN 'vote_failed' ELSE 'voted_on' END
      FROM updated u WHERE s.id::text=ANY(u.linked_suggestion_ids)
        AND s.id::text IN (SELECT jsonb_array_elements_text(${m}::jsonb))
        AND NOT EXISTS (SELECT 1 FROM polls p WHERE p.id<>u.id AND p.status IN ('open','closed') AND s.id::text=ANY(p.linked_suggestion_ids))
      RETURNING s.id
    ) SELECT id FROM updated
  `);
  return !!firstRowFromExecute(result);
}
export async function openLinkedPoll(pollId:string):Promise<boolean> {
  const result=await getDb().execute(sql`
    WITH opened AS (
      UPDATE polls p SET status='open' WHERE p.id=${pollId}::uuid AND p.status='draft'
      RETURNING id,linked_suggestion_ids
    ), tagged AS (
      UPDATE suggestions s SET vote_tag='voted_on' FROM opened o
      WHERE s.id::text=ANY(o.linked_suggestion_ids) AND s.status='open' AND s.archived_at IS NULL
        AND (s.vote_tag IS NULL OR s.vote_tag='voted_on')
      RETURNING s.id
    ) SELECT id FROM opened
  `);
  return !!firstRowFromExecute(result);
}

export async function validateProposalIds(ids: string[], excludePollId?: string): Promise<boolean> {
  if (!ids.length) return true;
  if (ids.some(id=>typeof id!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))) return false;
  const result = await getDb().execute(sql`
    SELECT count(DISTINCT s.id)::int AS n FROM suggestions s
    WHERE s.id::text IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))
      AND s.status='open' AND s.archived_at IS NULL AND COALESCE(s.vague,0)=0 AND s.vote_tag IS NULL
      AND (COALESCE(s.ballot_forced,0)=1 OR (SELECT count(DISTINCT team) FROM suggestion_endorsements e WHERE e.suggestion_id=s.id AND (s.proposer_team IS NULL OR e.team<>s.proposer_team))>=3)
      AND NOT EXISTS(SELECT 1 FROM polls p WHERE p.id::text<>COALESCE(${excludePollId ?? null}::text,'') AND s.id::text=ANY(p.linked_suggestion_ids))
  `);
  return Number(firstRowFromExecute(result)?.n ?? 0)===new Set(ids).size;
}
