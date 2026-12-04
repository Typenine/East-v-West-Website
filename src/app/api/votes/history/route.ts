import { type NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { requireTeamUser } from '@/lib/server/session';
import { listHistoricalVotes } from '@/lib/votes/historical-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isAdminCookieValue(req.cookies.get('evw_admin')?.value) && !(await requireTeamUser())) {
      return Response.json({ error: 'Sign in to view voting history.' }, { status: 401 });
    }
    return Response.json(await listHistoricalVotes(), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    console.error('[historical-votes] Failed to load archive');
    return Response.json({ error: 'Voting history could not be loaded.' }, { status: 500 });
  }
}
