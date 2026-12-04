import { promises as fs } from 'fs';
import { NextRequest, after } from 'next/server';
import { randomUUID } from 'node:crypto';
import { validateSuggestionSubmission } from '@/lib/suggestions/submission';
import { saveSuggestionSubmission } from '@/lib/server/suggestion-submissions';
import { deliverSuggestionAnnouncement } from '@/lib/server/suggestion-submission-notifications';
import { isAdminCookieValue } from '@/lib/auth/admin';
import path from 'path';
import { sendEmail } from '@/lib/utils/email';
import { getKV } from '@/lib/server/kv';
import {
  listSuggestions as dbListSuggestions,
  getSuggestionSponsorsMap,
  getSuggestionProposersMap,
  getSuggestionVagueMap,
  getSuggestionEndorsementsMap,
  getSuggestionVoteTagsMap,
  getSuggestionGroupsMap,
  getSuggestionTitlesMap,
  getSuggestionBallotAddedAtMap,
  getSuggestionArchiveMap,
} from '@/server/db/queries';
import { requireTeamUser } from '@/lib/server/session';
import { getDb } from '@/server/db/client';
import { rowsFromExecute } from '@/server/db/execute-rows';
import { sql } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type Suggestion = {
  id: string;
  title?: string;
  content: string;
  category?: string;
  createdAt: string;
  ballotAddedAt?: string;
  ballotForced?: boolean;
  status?: 'draft' | 'open' | 'accepted' | 'rejected';
  resolvedAt?: string;
  sponsorTeam?: string;
  proposerTeam?: string;
  vague?: boolean;
  endorsers?: string[];
  voteTag?: 'voted_on' | 'vote_passed' | 'vote_failed';
  groupId?: string;
  groupPos?: number;
  archivedAt?: string | null;
};

const NOTIFY_EMAIL = process.env.SUGGESTIONS_NOTIFY_EMAIL || '';

async function readSuggestionsLocalAll(): Promise<Suggestion[]> {
  const out: Record<string, Suggestion> = {};
  const files = [
    path.join(process.cwd(), 'data', 'suggestions.json'),
    path.join(process.cwd(), 'logs', 'suggestions.json'),
    path.join(process.cwd(), 'public', 'suggestions.json'),
  ];
  try {
    const dir = path.join(process.cwd(), 'data', 'suggestions');
    const entries = await fs.readdir(dir).catch(() => [] as string[]);
    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(dir, name), 'utf8');
        const j = JSON.parse(raw) as unknown;
        const it = j as Suggestion;
        if (it && it.id) out[it.id] = it;
      } catch {}
    }
  } catch {}
  for (const f of files) {
    try {
      const raw = await fs.readFile(f, 'utf8');
      const j = JSON.parse(raw) as unknown;
      if (Array.isArray(j)) {
        for (const it of j as Suggestion[]) if (it && (it as Suggestion).id) out[(it as Suggestion).id] = it as Suggestion;
      }
    } catch {}
  }
  return Object.values(out);
}

export async function GET(request: NextRequest) {
  const includeArchived = request.nextUrl.searchParams.get('includeArchived') === '1';
  if (includeArchived && !isAdminCookieValue(request.cookies.get('evw_admin')?.value)) {
    return Response.json({ error: 'Admin access required' }, { status: 403 });
  }

  // Fail closed when archive state cannot be read. Falling back to a legacy
  // cache without the archive filter could expose private archived suggestions.
  let archivedById: Record<string, string>;
  try {
    archivedById = await getSuggestionArchiveMap();
  } catch (error) {
    console.error('[suggestions] Failed to load archive visibility', error);
    return Response.json({ error: 'Suggestions temporarily unavailable' }, { status: 503 });
  }
  const forViewer = (items: Suggestion[]): Suggestion[] => includeArchived
    ? items.map((item) => ({ ...item, archivedAt: archivedById[item.id] || null }))
    : items.filter((item) => !archivedById[item.id]);

  try {
    const rows = await dbListSuggestions();
    if (Array.isArray(rows) && rows.length > 0) {
      type Row = { id: string; text: string; category: string | null; createdAt: string | Date; status?: string; resolvedAt?: Date | null };
      let items = (rows as Row[]).map((r) => ({
        id: String(r.id),
        content: String(r.text),
        category: r.category || undefined,
        createdAt: new Date(r.createdAt).toISOString(),
        status: (r.status as Suggestion['status']) || 'open',
        resolvedAt: r.resolvedAt ? new Date(r.resolvedAt).toISOString() : undefined,
      } as Suggestion));
      try {
        const dbMap = await getSuggestionSponsorsMap();
        if (dbMap && Object.keys(dbMap).length > 0) {
          items = items.map((it) => ({ ...it, sponsorTeam: dbMap[it.id] || it.sponsorTeam }));
        }
      } catch {}
      try {
        const tmap = await getSuggestionTitlesMap();
        if (tmap && Object.keys(tmap).length > 0) {
          items = items.map((it) => ({ ...it, title: tmap[it.id] || it.title }));
        }
      } catch {}
      try {
        const pmap = await getSuggestionProposersMap();
        if (pmap && Object.keys(pmap).length > 0) {
          items = items.map((it) => ({ ...it, proposerTeam: pmap[it.id] || it.proposerTeam }));
        }
      } catch {}
      try {
        const vmap = await getSuggestionVagueMap();
        if (vmap && Object.keys(vmap).length > 0) {
          items = items.map((it) => ({ ...it, vague: vmap[it.id] ?? it.vague }));
        }
      } catch {}
      try {
        const emap = await getSuggestionEndorsementsMap();
        if (emap && Object.keys(emap).length > 0) {
          items = items.map((it) => ({ ...it, endorsers: emap[it.id] || it.endorsers }));
        }
      } catch {}
      try {
        const tmap = await getSuggestionVoteTagsMap();
        if (tmap && Object.keys(tmap).length > 0) {
          items = items.map((it) => ({ ...it, voteTag: (tmap as Record<string, 'voted_on' | 'vote_passed' | 'vote_failed'>)[it.id] || it.voteTag }));
        }
      } catch {}
      try {
        const gmap = await getSuggestionGroupsMap();
        if (gmap && Object.keys(gmap).length > 0) {
          items = items.map((it) => ({ ...it, groupId: (gmap[it.id]?.groupId) || it.groupId, groupPos: (gmap[it.id]?.groupPos) || it.groupPos }));
        }
      } catch {}
      try {
        const bmap = await getSuggestionBallotAddedAtMap();
        if (bmap && Object.keys(bmap).length > 0) {
          items = items.map((it) => ({ ...it, ballotAddedAt: bmap[it.id] || it.ballotAddedAt }));
        }
      } catch {}
      try {
        const kv = await getKV();
        if (kv) {
          const mapRaw = (await kv.get('suggestions:sponsors')) as string | null;
          if (mapRaw) {
            const map = JSON.parse(mapRaw) as Record<string, string>;
            items = items.map((it) => ({ ...it, sponsorTeam: map[it.id] || it.sponsorTeam }));
          }
        }
      } catch {}
      try {
        const local = await readSuggestionsLocalAll();
        const smap: Record<string, string | undefined> = {};
        const pmap: Record<string, string | undefined> = {};
        const vmap: Record<string, boolean | undefined> = {};
        type LegacyLocal = Suggestion & { proposerTeam?: string; vague?: boolean };
        for (const it of local as LegacyLocal[]) if (it && it.id) {
          smap[it.id] = it.sponsorTeam;
          pmap[it.id] = it.proposerTeam;
          vmap[it.id] = typeof it.vague === 'boolean' ? it.vague : undefined;
        }
        if (Object.keys(smap).length > 0) items = items.map((it) => ({ ...it, sponsorTeam: it.sponsorTeam || smap[it.id] }));
        if (Object.keys(pmap).length > 0) items = items.map((it) => ({ ...it, proposerTeam: it.proposerTeam || pmap[it.id] }));
        if (Object.keys(vmap).length > 0) items = items.map((it) => ({ ...it, vague: it.vague ?? vmap[it.id] }));
      } catch {}
      try {
        const forced = rowsFromExecute(await getDb().execute(sql`SELECT id::text AS id FROM suggestions WHERE COALESCE(ballot_forced,0)=1 AND archived_at IS NULL`));
        const ids = new Set(forced.map(row=>String(row.id)));
        items = items.map(item=>({...item,ballotForced:ids.has(item.id)}));
      } catch { /* Preserve the established suggestions API fallback. */ }
      return Response.json(forViewer(items));
    }
  } catch {}
  try {
    const kv = await getKV();
    if (kv) {
      const raw = (await kv.get('suggestions:items')) as string | null;
      if (raw && typeof raw === 'string') {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) {
          const items = (arr as Suggestion[]).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
          return Response.json(forViewer(items));
        }
      }
    }
  } catch {}

  try {
    const local = await readSuggestionsLocalAll();
    if (local.length > 0) return Response.json(forViewer(local.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))));
  } catch {}
  return Response.json([]);
}

export const maxDuration = 120;
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(()=>null);
    const ident = await requireTeamUser();
    const validation = validateSuggestionSubmission(body,ident?.team ?? null);
    if (!validation.ok) return Response.json({error:validation.error},{status:validation.status});
    const provided=body?.requestId;
    if (provided!==undefined && (typeof provided!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(provided))) return Response.json({error:'Invalid submission ID.'},{status:400});
    const requestId=provided ?? randomUUID();
    try {
      const ip=(request.headers.get('x-forwarded-for')||'').split(',')[0].trim()||'unknown';
      const kv=await getKV();
      if (kv) {
        const key='rl:suggestions:'+ip;
        const n=await kv.incr(key);
        if (kv.expire && n===1) await kv.expire(key,60);
        if (n>10) return Response.json({error:'Too many requests. Wait a minute and retry.'},{status:429});
      }
    } catch {}
    const result=await saveSuggestionSubmission(requestId,ident?.team ?? null,validation.items);
    if ('conflict' in result) return Response.json({error:'This submission ID was already used with different details. Review your draft and try again.'},{status:409});
    // The database transaction is committed before any external notification runs.
    // after() keeps the function alive; the existing daily cron recovers pending sends.
    after(async()=>{
      for(let i=0;i<result.items.length;i+=3) {
        await Promise.allSettled(result.items.slice(i,i+3).map(s=>deliverSuggestionAnnouncement(s.id)));
      }
      if (NOTIFY_EMAIL && !result.replayed) {
        try {
          await sendEmail({to:NOTIFY_EMAIL,subject:'New suggestions ('+result.items.length+')',text:result.items.map(s=>s.title+' ['+s.category+']\n'+s.content).join('\n\n')});
        } catch { console.warn('[suggestions] notify email failed'); }
      }
    });
    return Response.json({ok:true,groupId:result.items[0].groupId,items:result.items},{status:result.replayed?200:201});
  } catch {
    console.error('[suggestions] Submission could not be confirmed');
    return Response.json({error:'Submission could not be confirmed. Your draft is intact; retry the same submission.'},{status:503});
  }
}
