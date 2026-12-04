import { NextRequest } from 'next/server';
import { requireTeamUser } from '@/lib/server/session';
import { recordBallotEndorsement, deliverBallotNotification } from '@/lib/server/ballot-notifications';
import {
  removeSuggestionEndorsement,
  getSuggestionVagueMap,
  getSuggestionVoteTagsMap,
  getSuggestionProposersMap,
  isSuggestionArchived,
} from '@/server/db/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function PUT(req: NextRequest) {
  const ident = await requireTeamUser();
  if (!ident) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  type EndorseBody = { suggestionId?: string; endorse?: boolean };
  const body = (await req.json().catch(() => ({}))) as EndorseBody;
  const suggestionId = typeof body.suggestionId === 'string' ? body.suggestionId.trim() : '';
  const endorseRaw = body.endorse;
  const endorse = typeof endorseRaw === 'boolean' ? endorseRaw : null;
  if (!suggestionId) return Response.json({ error: 'suggestionId required' }, { status: 400 });
  if (endorse === null) return Response.json({ error: 'endorse boolean required' }, { status: 400 });

  // Archived suggestions are private and cannot receive or lose endorsements.
  try {
    if (await isSuggestionArchived(suggestionId)) {
      return Response.json({ error: 'This suggestion is archived.' }, { status: 403 });
    }
  } catch (error) {
    console.error('[endorse] Failed to check archive status', error);
    return Response.json({ error: 'Suggestion temporarily unavailable' }, { status: 503 });
  }

  // Block endorsement if suggestion has voteTag or vague flag set
  try {
    const [vagueMap, voteTagMap, proposerMap] = await Promise.all([
      getSuggestionVagueMap(),
      getSuggestionVoteTagsMap(),
      getSuggestionProposersMap(),
    ]);
    const isVague = vagueMap[suggestionId] === true;
    const hasVoteTag = !!voteTagMap[suggestionId];
    if (isVague || hasVoteTag) {
      return Response.json(
        { error: 'Cannot endorse a suggestion that has been voted on or needs clarification.' },
        { status: 403 }
      );
    }
    // Block self-endorsement (proposer cannot endorse their own suggestion)
    const proposer = proposerMap[suggestionId];
    if (proposer && proposer === ident.team && endorse) {
      return Response.json(
        { error: 'You cannot endorse your own proposal.' },
        { status: 403 }
      );
    }
  } catch (e) {
    console.warn('[endorse] Failed to check vague/voteTag/proposer', e);
  }

  try {
    const ok = endorse
      ? await recordBallotEndorsement(suggestionId, ident.team)
      : await removeSuggestionEndorsement(suggestionId, ident.team);
    if (!ok) return Response.json({ error: 'Persist failed' }, { status: 500 });
    // Endorsement and queue creation commit together. Delivery failure must not
    // undo an accepted endorsement; the durable queue will retry it.
    if (endorse) {
      try {
        await deliverBallotNotification(suggestionId);
      } catch {
        console.warn('[endorse] ballot notification processing failed', suggestionId);
      }
    }
    return Response.json({ ok: true, suggestionId, endorse });
  } catch {
    return Response.json({ error: 'Failed' }, { status: 500 });
  }
}
