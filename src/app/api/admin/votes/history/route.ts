import { type NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { listHistoricalVotes, hasHistoricalQuestion, setHistoricalOutcome, hasHistoricalOption, setHistoricalOptionOutcome } from '@/lib/votes/historical-store';
import { isHistoricalOutcome } from '@/lib/votes/historical-types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAdmin(req: NextRequest): boolean {
  return isAdminCookieValue(req.cookies.get('evw_admin')?.value);
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  try {
    return Response.json(await listHistoricalVotes(), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'Voting history could not be loaded.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid request' }, { status: 400 });
  const { questionId, outcome, optionIndex } = body as { questionId?: unknown; outcome?: unknown; optionIndex?: unknown };
  if (typeof questionId !== 'string' || !hasHistoricalQuestion(questionId) || !isHistoricalOutcome(outcome)) {
    return Response.json({ error: 'Invalid question or outcome' }, { status: 400 });
  }
  try {
    if (optionIndex !== undefined) {
      if (!hasHistoricalOption(questionId, optionIndex)) return Response.json({ error: 'Invalid option' }, { status: 400 });
      await setHistoricalOptionOutcome(questionId, optionIndex, outcome);
    } else {
      await setHistoricalOutcome(questionId, outcome);
    }
    return Response.json({ ok: true, questionId, outcome, optionIndex });
  } catch {
    console.error('[historical-votes] Failed to save outcome');
    return Response.json({ error: 'Could not save outcome. Try again.' }, { status: 500 });
  }
}
