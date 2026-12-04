import { type NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { requireTeamUser } from '@/lib/server/session';
import { postToDiscordWebhook } from '@/lib/utils/discord';
import {
  getPollById,
  getRoundsForPoll,
  getOptionsForRound,
  getVoteCount,
  getMyVote,
  getAllVotesWithSelections,
  updatePollStatus,
  updateRoundStatus,
  createOptions,
  deletePoll,
  markDiscordNotified,
} from '@/server/db/votes-queries';
import {
  getQuestionsForPoll,
  getResponseByVoter,
  getResponseCount,
  getAllResponses,
  buildFormResults,
} from '@/server/db/poll-form-queries';
import { computeRound, buildBallotMap } from '@/lib/votes/compute';
import { TOTAL_ELIGIBLE } from '@/lib/votes/types';
import { visibleQuestionIds } from '@/lib/votes/results-visibility';
import { openLinkedPoll, getSuggestionDecisions, validateProposalIds } from '@/server/db/vote-publication';
import type { PollDetail, RoundWithDetails, RoundResult } from '@/lib/votes/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE_URL = process.env.SITE_URL ?? '';
const DISCORD_VOTES_WEBHOOK_URL = process.env.DISCORD_VOTES_WEBHOOK_URL ?? '';
const TEST_MODE = process.env.VOTES_TEST_MODE === 'true';

function isAdmin(req: NextRequest): boolean {
  try { return isAdminCookieValue(req.cookies.get('evw_admin')?.value); } catch { return false; }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const poll = await getPollById(id);
    if (!poll) return Response.json({ error: 'Not found.' }, { status: 404 });

    const admin = isAdmin(req);
    if (!admin && !(await requireTeamUser())) return Response.json({ error: 'Sign in required.' }, { status: 401 });
    if (poll.status === 'draft' && !admin) return Response.json({ error: 'Not found.' }, { status: 404 });

    const rounds = await getRoundsForPoll(poll.id);
    const totalEligible = TOTAL_ELIGIBLE[poll.eligibilityType] ?? 12;

    // Get caller identity for myBallot
    let voterId: string | null = null;
    try {
      const ident = await requireTeamUser();
      if (ident) {
        voterId = poll.eligibilityType === 'team' ? ident.team : ident.userId;
      }
    } catch {}

    const roundsWithDetails: RoundWithDetails[] = [];
    let myBallot = null;

    for (const round of rounds) {
      const options = await getOptionsForRound(round.id);
      const voteCount = await getVoteCount(round.id);
      const resultsVisible =
        poll.resultVisibility === 'immediate' ||
        (poll.resultVisibility === 'all_voted' && voteCount >= totalEligible) ||
        round.resultsPublishedAt != null;

      let result: RoundResult | null = null;
      if (resultsVisible && round.status === 'closed') {
        const allVotes = await getAllVotesWithSelections(round.id);
        const ballotMap = buildBallotMap(
          allVotes.map((v) => ({ vote: v, selections: v.selections.map((s) => ({ optionId: s.optionId, rank: s.rank, selected: s.selected })) })),
        );
        result = computeRound(round, ballotMap, options, poll.eligibilityType);
      }

      roundsWithDetails.push({ ...round, options, voteCount, totalEligible, resultsVisible, result });

      // myBallot: only for the current open round
      if (round.status === 'open' && voterId) {
        const myVote = await getMyVote(round.id, voterId);
        if (myVote) {
          myBallot = myVote.selections.map((s) => ({ optionId: s.optionId, rank: s.rank ?? undefined, selected: s.selected ?? undefined }));
        }
      }
    }

    const openRound = roundsWithDetails.find((r) => r.status === 'open') ?? null;

    // Form questions + responses
    const questions = await getQuestionsForPoll(poll.id);
    const responseCount = await getResponseCount(poll.id);
    const myFormResponse = voterId ? await getResponseByVoter(poll.id, voterId) : null;

    // Aggregate form results for members only when visibility rules allow
    const visibleIds = new Set(visibleQuestionIds(poll, questions.map(q=>q.id), responseCount, totalEligible));
    const visibleQuestions = questions.filter(q=>visibleIds.has(q.id) && q.questionType !== 'section_break');
    let formResults = null;
    if (visibleQuestions.length) {
      const allResponses = await getAllResponses(poll.id);
      formResults = await buildFormResults(visibleQuestions, allResponses, poll.anonymous);
    }

    const detail: PollDetail = {
      poll,
      currentRound: openRound,
      roundCount: rounds.length,
      rounds: roundsWithDetails,
      myBallot,
      questions,
      myFormResponse: myFormResponse?.answers ?? null,
      responseCount,
      formResults,
      proposalDecisions: poll.status==='closed' ? await getSuggestionDecisions(id) : {},
    };

    return Response.json(detail, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return Response.json({ error: 'Server error.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAdmin(req)) return Response.json({ error: 'forbidden' }, { status: 403 });

  try {
    const body = await req.json();
    const { action, roundNumber } = body as { action: string; roundNumber?: number };
    const poll = await getPollById(id);
    if (!poll) return Response.json({ error: 'Not found.' }, { status: 404 });

    const rounds = await getRoundsForPoll(id);
    // For form-only polls (no rounds): open/close directly
    if (action === 'open_poll') {
      if (rounds.length || poll.status !== 'draft') return Response.json({ error: 'Only draft survey polls can open here.' }, { status: 409 });
      if (!(await validateProposalIds(poll.linkedSuggestionIds ?? [], id))) return Response.json({error:'A linked proposal is no longer eligible for voting.'},{status:409});
      if (!(await openLinkedPoll(id))) return Response.json({ error: 'Could not open poll.' }, { status: 500 });
      return Response.json({ ok: true });
    }

    if (action === 'close_poll_now' || action === 'close_poll') {
      if (poll.status !== 'open') return Response.json({ error: 'Only an open vote can be closed.' }, { status: 409 });
      for (const round of rounds.filter(r=>r.status==='open')) {
        if (!(await updateRoundStatus(round.id,'closed',{closedAt:new Date().toISOString()}))) return Response.json({error:'Could not close round.'},{status:500});
      }
      if (!(await updatePollStatus(id, 'closed', new Date().toISOString()))) return Response.json({error:'Could not close vote.'},{status:500});
      return Response.json({ ok: true });
    }

    if (action === 'open_round') {
      const targetNum = roundNumber ?? 1;
      if (poll.status === 'closed' || rounds.some(r=>r.status==='open') || (targetNum === 1 ? poll.status !== 'draft' : poll.status !== 'open')) return Response.json({error:'Vote is not ready to open this round.'},{status:409});
      const round = rounds.find((r) => r.roundNumber === targetNum);
      if (!round) return Response.json({ error: 'Round not found.' }, { status: 404 });
      if (round.status !== 'pending') return Response.json({ error: 'Round is not pending.' }, { status: 409 });

      if (targetNum === 1 && !(await validateProposalIds(poll.linkedSuggestionIds ?? [], id))) return Response.json({error:'A linked proposal is no longer eligible for voting.'},{status:409});
      if (!(await updateRoundStatus(round.id, 'open', { openedAt: new Date().toISOString() }))) return Response.json({error:'Could not open round.'},{status:500});
      if (targetNum === 1 && !(await openLinkedPoll(id))) return Response.json({error:'Could not open vote.'},{status:500});

      // Discord open notification (first round only)
      if (targetNum === 1 && !poll.discordNotifiedOpen && DISCORD_VOTES_WEBHOOK_URL && !TEST_MODE) {
        const link = `${SITE_URL}/votes/${id}`;
        await postToDiscordWebhook(DISCORD_VOTES_WEBHOOK_URL, {
          content: `A new vote is open: **${poll.title}**\n${link}`,
          embeds: [{
            title: poll.title,
            description: poll.description ?? undefined,
            url: link,
            color: 0x3b82f6,
            fields: [
              { name: 'Eligibility', value: poll.eligibilityType === 'team' ? '12 teams' : '14 members', inline: true },
              ...(poll.deadline ? [{ name: 'Deadline', value: new Date(poll.deadline).toLocaleDateString(), inline: true }] : []),
            ],
          }],
        }).catch(() => {});
        await markDiscordNotified(id, 'open');
      }

      return Response.json({ ok: true });
    }

    if (action === 'close_round') {
      const openRound = rounds.find((r) => r.status === 'open');
      if (!openRound) return Response.json({ error: 'No open round.' }, { status: 409 });

      if (!(await updateRoundStatus(openRound.id, 'closed', { closedAt: new Date().toISOString() }))) return Response.json({error:'Could not close round.'},{status:500});
      const isLastRound = openRound.roundNumber === rounds.length;
      if (isLastRound && !(await updatePollStatus(id, 'closed', new Date().toISOString()))) return Response.json({error:'Could not close vote.'},{status:500});

      return Response.json({ ok: true });
    }

    if (action === 'advance_round' || action === 'advance_and_open') {
      if (poll.status !== 'open' || rounds.some(r=>r.status==='open')) return Response.json({error:'Close the current round before advancing.'},{status:409});
      const closedRound = [...rounds]
        .filter((candidate) => candidate.status === 'closed' && candidate.roundNumber < rounds.length)
        .sort((a, b) => b.roundNumber - a.roundNumber)[0];
      if (!closedRound) {
        return Response.json({ error: 'No closed non-final round to advance from.' }, { status: 409 });
      }

      const nextRound = rounds.find((candidate) => candidate.roundNumber === closedRound.roundNumber + 1);
      if (!nextRound) return Response.json({ error: 'Next round not found.' }, { status: 404 });
      if (nextRound.status !== 'pending') {
        return Response.json({ error: 'The next round is not pending.' }, { status: 409 });
      }

      let nextOptions = await getOptionsForRound(nextRound.id);
      if (nextOptions.length === 0) {
        if (nextRound.voteType === 'yes_no') {
          nextOptions = await createOptions([
            { roundId: nextRound.id, text: 'Yes', displayOrder: 0 },
            { roundId: nextRound.id, text: 'No', displayOrder: 1 },
          ]);
        } else {
          const closedOptions = await getOptionsForRound(closedRound.id);
          const allVotes = await getAllVotesWithSelections(closedRound.id);
          const ballotMap = buildBallotMap(
            allVotes.map((vote) => ({
              vote,
              selections: vote.selections.map((selection) => ({
                optionId: selection.optionId,
                rank: selection.rank,
                selected: selection.selected,
              })),
            })),
          );
          const result = computeRound(closedRound, ballotMap, closedOptions, poll.eligibilityType);
          const expectedSurvivors = Math.max(1, closedRound.survivorCount ?? 1);
          const unresolvedTie =
            result.type === 'borda'
              ? result.survivors.length > expectedSurvivors
              : result.type === 'yes_no'
                ? false
                : result.winners.length > expectedSurvivors;
          if (unresolvedTie) {
            return Response.json(
              { error: 'The round is tied at the advancement cutoff. Resolve the tie before opening the next round.' },
              { status: 409 },
            );
          }

          const survivorIds =
            result.type === 'borda'
              ? result.survivors
              : result.type === 'yes_no'
                ? []
                : result.winners;

          if (survivorIds.length === 0) {
            return Response.json(
              { error: 'This round has no advancing option. Resolve the result before opening the next round.' },
              { status: 409 },
            );
          }

          const survivorOptions = survivorIds
            .map((optionId) => closedOptions.find((option) => option.id === optionId))
            .filter(Boolean) as typeof closedOptions;

          nextOptions = await createOptions(
            survivorOptions.map((option, index) => ({
              roundId: nextRound.id,
              text: option.text,
              linkedSuggestionId: option.linkedSuggestionId,
              carriedFromOptionId: option.id,
              displayOrder: index,
            })),
          );
        }

        if (nextOptions.length === 0) {
          return Response.json({ error: 'Failed to create the next round options.' }, { status: 500 });
        }
      }

      if (action === 'advance_and_open' && nextRound.status !== 'open') {
        const opened = await updateRoundStatus(nextRound.id, 'open', { openedAt: new Date().toISOString() });
        if (!opened) return Response.json({ error: 'Failed to open the next round.' }, { status: 500 });
      }

      return Response.json({
        ok: true,
        nextRound: { ...nextRound, status: action === 'advance_and_open' ? 'open' : nextRound.status },
        options: nextOptions,
      });
    }

    if (action === 'publish_results' || action === 'publish_survey_results') {
      return Response.json({error:'Use Admin Votes > Results to choose which results to publish.'},{status:409});
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch {
    return Response.json({ error: 'Server error.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAdmin(req)) return Response.json({ error: 'forbidden' }, { status: 403 });

  const ok = await deletePoll(id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: 'Failed to delete.' }, { status: 500 });
}
