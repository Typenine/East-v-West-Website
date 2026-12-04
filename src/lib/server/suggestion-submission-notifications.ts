import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import { rowsFromExecute } from '@/server/db/execute-rows';
import { normalizeSiteUrl } from '@/lib/utils/discord';
import { sendBallotWebhook } from './ballot-webhook';

type Row = { suggestion_id:string; title:string; text:string; category:string|null; proposer_team:string|null; created_at:string|Date };
const truncate=(s:string,n:number)=>s.length<=n?s:s.slice(0,n-1)+'…';
export async function deliverSuggestionAnnouncement(id:string):Promise<'sent'|'deferred'|'skipped'> {
  const db=getDb();
  const token=randomUUID();
  const rows=rowsFromExecute<Row>(await db.execute(sql`
    UPDATE suggestion_submission_notification_queue q
    SET claim_token=${token}::uuid,lease_until=now()+interval '3 minutes',attempts=attempts+1
    FROM suggestions s WHERE q.suggestion_id=${id}::uuid AND s.id=q.suggestion_id
      AND s.archived_at IS NULL AND q.sent_at IS NULL AND q.next_attempt_at<=now()
      AND (q.lease_until IS NULL OR q.lease_until<=now())
    RETURNING q.suggestion_id::text,s.title,s.text,s.category,s.proposer_team,s.created_at
  `));
  const row=rows[0];
  if (!row) return 'skipped';
  const link=normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || process.env.VERCEL_URL)+'/suggestions/'+id;
  const payload={allowed_mentions:{parse:[]},embeds:[{title:truncate('📋 '+row.title,250),url:link,color:0x3b82f6,
    description:[row.category?'**Category:** '+row.category:'',row.proposer_team?'**Proposed by:** '+row.proposer_team:''].filter(Boolean).join('\n')||undefined,
    fields:[{name:'📝 Details',value:truncate(row.text,900),inline:false},{name:'🔗 View suggestion',value:'[Open the full suggestion on East v. West]('+link+')',inline:false}],
    timestamp:new Date(row.created_at).toISOString(),footer:{text:'East v. West · Suggestions'}}]};
  const url=process.env.DISCORD_SUGGESTIONS_WEBHOOK_URL;
  const result=url?await sendBallotWebhook(url,payload):{success:false as const,error:'Webhook not configured'};
  if (!result.success) {
    await db.execute(sql`UPDATE suggestion_submission_notification_queue SET claim_token=NULL,lease_until=NULL,next_attempt_at=now()+interval '10 minutes',last_error=${result.error} WHERE suggestion_id=${id}::uuid AND claim_token=${token}::uuid AND sent_at IS NULL`);
    return 'deferred';
  }
  await db.execute(sql`UPDATE suggestion_submission_notification_queue SET sent_at=now(),claim_token=NULL,lease_until=NULL,last_error=NULL WHERE suggestion_id=${id}::uuid AND claim_token=${token}::uuid AND sent_at IS NULL`);
  return 'sent';
}
export async function retryPendingSuggestionAnnouncements() {
  const rows=rowsFromExecute<{suggestion_id:string}>(await getDb().execute(sql`
    SELECT q.suggestion_id::text FROM suggestion_submission_notification_queue q JOIN suggestions s ON s.id=q.suggestion_id
    WHERE q.sent_at IS NULL AND s.archived_at IS NULL AND q.next_attempt_at<=now() AND (q.lease_until IS NULL OR q.lease_until<=now())
    ORDER BY q.next_attempt_at LIMIT 4
  `));
  const counts={attempted:rows.length,sent:0,deferred:0,skipped:0};
  await Promise.all(rows.map(async row=>{try{counts[await deliverSuggestionAnnouncement(row.suggestion_id)]++;}catch{counts.deferred++;}}));
  return counts;
}
