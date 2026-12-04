import { type NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import {
  listPolls,
  getRoundsForPoll,
  getOptionsForRound,
  getVoteCount,
  createPoll,
  createRound,
  createOptions,
  deletePoll,
} from '@/server/db/votes-queries';
import { createQuestions, getResponseCount, applyQuestionConditions, type QuestionInput } from '@/server/db/poll-form-queries';
import { TOTAL_ELIGIBLE } from '@/lib/votes/types';
import { validateProposalIds } from '@/server/db/vote-publication';
import { requireTeamUser } from '@/lib/server/session';
import type { PollListItem, RoundWithDetails } from '@/lib/votes/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAdmin(req: NextRequest): boolean {
  try { return isAdminCookieValue(req.cookies.get('evw_admin')?.value); } catch { return false; }
}

export async function GET(req: NextRequest) {
  try {
    const includeDraft = isAdmin(req);
    if (!includeDraft && !(await requireTeamUser())) return Response.json({error:'Sign in required.'},{status:401});
    const polls = await listPolls(includeDraft);
    const items: PollListItem[] = [];

    for (const poll of polls) {
      const rounds = await getRoundsForPoll(poll.id);
      const openRound = rounds.find((r) => r.status === 'open') ?? null;
      let currentRound: RoundWithDetails | null = null;

      if (openRound) {
        const options = await getOptionsForRound(openRound.id);
        const voteCount = await getVoteCount(openRound.id);
        const totalEligible = TOTAL_ELIGIBLE[poll.eligibilityType] ?? 12;
        const resultsVisible =
          poll.resultVisibility === 'immediate' ||
          (poll.resultVisibility === 'all_voted' && voteCount >= totalEligible) ||
          openRound.resultsPublishedAt != null;

        currentRound = { ...openRound, options, voteCount, totalEligible, resultsVisible };
      }

      const responseCount = await getResponseCount(poll.id);
      items.push({ poll, currentRound, roundCount: rounds.length, responseCount });
    }

    return Response.json(items);
  } catch {
    return Response.json({ error: 'Could not load polls.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return Response.json({ error: 'forbidden' }, { status: 403 });

  try {
    const body = await req.json();
    const {
      title, description, eligibilityType, deadline, anonymous,
      linkedSuggestionIds, rounds: roundDefs, round1Options,
      confirmationMessage, responseLimit, questions: questionDefs,
    } = body as {
      title: string;
      description?: string;
      eligibilityType: string;
      deadline?: string;
      anonymous?: boolean;
      linkedSuggestionIds?: string[];
      rounds?: Array<{ voteType: string; survivorCount?: number; thresholdType: string; thresholdValue?: number; shuffleOptions?: boolean }>;
      round1Options?: Array<{ text: string; linkedSuggestionId?: string }>;
      confirmationMessage?: string;
      responseLimit?: number;
      questions?: QuestionInput[];
    };

    if (!title?.trim()) return Response.json({ error: 'Title is required.' }, { status: 400 });
    if ((questionDefs ?? []).some(q => (q.thresholdType && !['majority','supermajority','plurality','admin_defined'].includes(q.thresholdType)) || (q.thresholdType === 'admin_defined' && (!Number.isInteger(q.thresholdValue) || Number(q.thresholdValue) < 1)))) return Response.json({ error: 'Invalid question threshold.' }, { status: 400 });

    // Polls can have rounds, questions, or both — but must have at least one
    const hasRounds = roundDefs && roundDefs.length > 0;
    const hasQuestions = questionDefs && questionDefs.length > 0;
    if (!hasRounds && !hasQuestions) {
      return Response.json({ error: 'Poll must have at least one round or one form question.' }, { status: 400 });
    }

    if (hasRounds) {
      const firstRoundType = roundDefs![0]?.voteType;
      if (firstRoundType !== 'yes_no' && (!round1Options || round1Options.length < 2)) {
        return Response.json({ error: 'Round 1 requires at least 2 options.' }, { status: 400 });
      }
    }

    const ids = [...new Set([...(linkedSuggestionIds ?? []), ...(questionDefs ?? []).flatMap(q=>[q.linkedSuggestionId,...(q.options ?? []).map(o=>o.linkedSuggestionId)]), ...(round1Options ?? []).map(o=>o.linkedSuggestionId)].filter((v):v is string=>Boolean(v)))];
    if (!(await validateProposalIds(ids))) return Response.json({error:'A linked proposal is not eligible or already belongs to another ballot.'},{status:409});
    // Create poll
    const poll = await createPoll({
      title: title.trim(),
      description: description?.trim() || null,
      eligibilityType: eligibilityType || 'team',
      linkedSuggestionIds: ids.length ? ids : null,
      anonymous: Boolean(anonymous),
      resultVisibility: 'admin_publish',
      deadline: deadline || null,
      confirmationMessage: confirmationMessage?.trim() || null,
      responseLimit: responseLimit ?? null,
    });
    if (!poll) return Response.json({ error: 'Failed to create poll.' }, { status: 500 });

    // Create rounds
    const createdRounds = [];
    for (let i = 0; i < (roundDefs?.length ?? 0); i++) {
      const rd = roundDefs![i];
      const round = await createRound({
        pollId: poll.id,
        roundNumber: i + 1,
        voteType: rd.voteType,
        survivorCount: rd.survivorCount ?? null,
        thresholdType: rd.thresholdType || 'plurality',
        thresholdValue: rd.thresholdValue ?? null,
        shuffleOptions: rd.shuffleOptions ?? false,
      });
      if (!round) return Response.json({ error: 'Failed to create round.' }, { status: 500 });
      createdRounds.push(round);

      // Create options for round 1 only at creation time
      if (i === 0) {
        if (rd.voteType === 'yes_no') {
          await createOptions([
            { roundId: round.id, text: 'Yes', displayOrder: 0 },
            { roundId: round.id, text: 'No', displayOrder: 1 },
          ]);
        } else if (round1Options?.length) {
          await createOptions(
            round1Options.map((opt, idx) => ({
              roundId: round.id,
              text: opt.text.trim(),
              linkedSuggestionId: opt.linkedSuggestionId || null,
              displayOrder: idx,
            })),
          );
        }
      }
    }

    // Create form questions
    let createdQuestions: Awaited<ReturnType<typeof createQuestions>> = [];
    if (hasQuestions) {
      try {
        createdQuestions = await createQuestions(poll.id, questionDefs!);
      } catch (err) {
        await deletePoll(poll.id);
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[POST /api/votes] createQuestions', msg);
        return Response.json(
          { error: `Failed to save poll questions: ${msg}. If this mentions an enum type, run npm run db:migrate.` },
          { status: 500 },
        );
      }
      if (createdQuestions.length !== questionDefs!.length) {
        await deletePoll(poll.id);
        return Response.json({ error: 'Failed to save all poll questions.' }, { status: 500 });
      }
      await applyQuestionConditions(createdQuestions, questionDefs!);
    }

    // Drafts do not change suggestion status. Mark proposals only when voting opens.

    return Response.json({ ok: true, poll, rounds: createdRounds, questions: createdQuestions }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[POST /api/votes]', msg);
    return Response.json({ error: `Server error: ${msg}` }, { status: 500 });
  }
}
