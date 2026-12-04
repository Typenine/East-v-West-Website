import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import { normalizeSiteUrl } from '@/lib/utils/discord';
import { sendBallotWebhook } from './ballot-webhook';

type QueueRow = {
  suggestion_id: string;
  eligible_count: number;
  title: string | null;
  category: string | null;
  text: string;
  proposer_team: string | null;
};

export async function recordBallotEndorsement(suggestionId: string, team: string): Promise<boolean> {
  const result = await getDb().execute(sql`SELECT record_suggestion_ballot_endorsement(${suggestionId}::uuid, ${team}::varchar) AS ok`);
  return (result as unknown as { rows?: Array<{ ok: boolean }> }).rows?.[0]?.ok === true;
}

export async function deliverBallotNotification(suggestionId: string): Promise<'sent' | 'deferred' | 'skipped'> {
  const db = getDb();
  const token = randomUUID();
  // Claim one row atomically; the cron and concurrent requests cannot both own it.
  // The lease exceeds the maximum bounded HTTP retry duration.
  const result = await db.execute(sql`
    UPDATE suggestion_ballot_notification_queue q
    SET claim_token = ${token}::uuid, lease_until = now() + interval '3 minutes',
        attempts = attempts + 1
    FROM suggestions s
    WHERE q.suggestion_id = ${suggestionId}::uuid AND s.id = q.suggestion_id
      AND q.sent_at IS NULL AND s.ballot_eligible_notified = 0
      AND q.next_attempt_at <= now() AND (q.lease_until IS NULL OR q.lease_until <= now())
      AND s.archived_at IS NULL AND COALESCE(s.vague, 0) = 0 AND s.vote_tag IS NULL
      AND (SELECT count(*) FROM suggestion_endorsements e WHERE e.suggestion_id = s.id
           AND (s.proposer_team IS NULL OR e.team <> s.proposer_team)) >= 3
    RETURNING q.suggestion_id::text, q.eligible_count, s.title, s.category, s.text, s.proposer_team
  `);
  const row = (result as unknown as { rows?: QueueRow[] }).rows?.[0];
  if (!row) return 'skipped';

  const webhookUrl = process.env.DISCORD_SUGGESTIONS_WEBHOOK_URL;
  const link = normalizeSiteUrl(process.env.SITE_URL) + '/suggestions/' + row.suggestion_id;
  const proposalLine = row.text.match(/(?:^|\n)Proposal:\s*([^\n]+)/i)?.[1]?.trim();
  const firstLine = row.text.split(/\r?\n/).map(line => line.trim()).find(Boolean);
  const fallbackTitle = (proposalLine || firstLine)?.replace(/^[^:]+:\s*/, '').trim();
  const title = (row.title?.trim() || fallbackTitle || 'Suggestion ' + row.suggestion_id.slice(0, 8)).slice(0, 180);
  const description = [
    '**This suggestion has reached the ballot!**',
    '',
    '**Endorsements:** ' + row.eligible_count + '/3 (threshold met)',
    ...(row.category ? ['**Category:** ' + row.category] : []),
    ...(row.proposer_team ? ['**Proposed by:** ' + row.proposer_team] : []),
    '',
    '🔗 **[View Suggestion](' + link + ')**',
  ].join('\n');
  const payload = {
    content: '🗳️ **Ballot Eligible: ' + title + '** (' + row.eligible_count + '/3 endorsements)\n' + link,
    embeds: [{ title: '🗳️ Ballot Eligible: ' + title, description, url: link, color: 0x16a34a, timestamp: new Date().toISOString() }],
    allowed_mentions: { parse: [] },
  };
  const delivery = webhookUrl
    ? await sendBallotWebhook(webhookUrl, payload)
    : { success: false as const, error: 'Webhook not configured' };
  if (!delivery.success) {
    await db.execute(sql`
      UPDATE suggestion_ballot_notification_queue
      SET claim_token = NULL, lease_until = NULL, next_attempt_at = now() + interval '10 minutes',
          last_error = ${delivery.error}
      WHERE suggestion_id = ${suggestionId}::uuid AND claim_token = ${token}::uuid AND sent_at IS NULL
    `);
    console.warn('[endorse] ballot notification deferred', suggestionId, delivery.error);
    return 'deferred';
  }

  // Only after Discord acknowledges delivery, atomically mark the queue and suggestion sent.
  await db.execute(sql`
    WITH sent AS (
      UPDATE suggestion_ballot_notification_queue
      SET sent_at = now(), claim_token = NULL, lease_until = NULL, last_error = NULL
      WHERE suggestion_id = ${suggestionId}::uuid AND claim_token = ${token}::uuid AND sent_at IS NULL
      RETURNING suggestion_id
    )
    UPDATE suggestions s SET ballot_eligible_notified = 1
    FROM sent WHERE s.id = sent.suggestion_id
  `);
  return 'sent';
}

export async function retryPendingBallotNotifications(): Promise<{ attempted: number; sent: number; deferred: number; skipped: number }> {
  const result = await getDb().execute(sql`
    SELECT q.suggestion_id::text FROM suggestion_ballot_notification_queue q
    JOIN suggestions s ON s.id = q.suggestion_id
    WHERE q.sent_at IS NULL AND s.ballot_eligible_notified = 0
      AND q.next_attempt_at <= now() AND (q.lease_until IS NULL OR q.lease_until <= now())
      AND s.archived_at IS NULL AND COALESCE(s.vague, 0) = 0 AND s.vote_tag IS NULL
      AND (SELECT count(*) FROM suggestion_endorsements e WHERE e.suggestion_id = s.id
           AND (s.proposer_team IS NULL OR e.team <> s.proposer_team)) >= 3
    ORDER BY q.next_attempt_at LIMIT 4
  `);
  const rows = (result as unknown as { rows?: Array<{ suggestion_id: string }> }).rows ?? [];
  const counts = { attempted: rows.length, sent: 0, deferred: 0, skipped: 0 };
  for (const row of rows) {
    try {
      counts[await deliverBallotNotification(row.suggestion_id)]++;
    } catch {
      counts.deferred++;
      console.warn('[endorse] ballot notification retry processing failed', row.suggestion_id);
    }
  }
  return counts;
}
