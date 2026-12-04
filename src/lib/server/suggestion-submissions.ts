import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import { firstRowFromExecute } from '@/server/db/execute-rows';
import type { SubmissionItem } from '@/lib/suggestions/submission';

export type SavedSuggestion = { id:string; title:string; content:string; category:string; createdAt:string; proposerTeam?:string|null; sponsorTeam?:string|null; groupId:string; groupPos:number; status:'open'; endorsers:string[] };
type SaveResult = { conflict:true } | { replayed:boolean; items:SavedSuggestion[] };
export async function saveSuggestionSubmission(requestId:string, team:string|null, items:SubmissionItem[]):Promise<SaveResult> {
  const hash = createHash('sha256').update(JSON.stringify({team,items})).digest('hex');
  const row=firstRowFromExecute(await getDb().execute(sql`SELECT save_suggestion_submission(${requestId}::uuid,${hash},${team},${JSON.stringify(items)}::jsonb) AS result`));
  const result=row?.result as SaveResult | undefined;
  if (result && 'conflict' in result && result.conflict) return result;
  if (!result || !('items' in result) || !Array.isArray(result.items) || result.items.length!==items.length || result.items.some(s=>!s.id)) throw new Error('Submission was not confirmed');
  return result;
}
