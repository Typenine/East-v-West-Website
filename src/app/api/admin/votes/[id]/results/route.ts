import { type NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import {
  getPollById,
  getRoundsForPoll,
  getOptionsForRound,
  getAllVotesWithSelections,
} from '@/server/db/votes-queries';
import { getSuggestionDecisions, saveVotePublication } from '@/server/db/vote-publication';
import { proposalLinks, validatePublication } from '@/lib/votes/publication';
import { visibleQuestionIds } from '@/lib/votes/results-visibility';
import { TOTAL_ELIGIBLE } from '@/lib/votes/types';
import { computeRound, buildBallotMap } from '@/lib/votes/compute';
import {
  getQuestionsForPoll,
  getAllResponses,
  getResponseCount,
  buildFormResults,
} from '@/server/db/poll-form-queries';
import type { AdminRoundResults } from '@/lib/votes/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAdmin(req: NextRequest): boolean {
  try { return isAdminCookieValue(req.cookies.get('evw_admin')?.value); } catch { return false; }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAdmin(req)) return Response.json({ error: 'forbidden' }, { status: 403 });

  const poll = await getPollById(id);
  if (!poll) return Response.json({ error: 'Not found.' }, { status: 404 });

  const rounds = await getRoundsForPoll(id);
  const roundResults: AdminRoundResults[] = [];

  for (const round of rounds) {
    const options = await getOptionsForRound(round.id);
    const allVotes = await getAllVotesWithSelections(round.id);

    let result = null;
    if (round.status === 'closed' || round.status === 'open') {
      const ballotMap = buildBallotMap(
        allVotes.map((v) => ({
          vote: v,
          selections: v.selections.map((s) => ({ optionId: s.optionId, rank: s.rank, selected: s.selected })),
        })),
      );
      try {
        result = computeRound(round, ballotMap, options, poll.eligibilityType);
      } catch {}
    }

    roundResults.push({
      ...round,
      options,
      votes: allVotes.map((v) => ({ vote: v, selections: v.selections })),
      result,
    });
  }

  const questions = await getQuestionsForPoll(id);
  const responses = await getAllResponses(id);
  const responseCount = await getResponseCount(id);
  const formResults = questions.length
    ? await buildFormResults(questions, responses, poll.anonymous)
    : [];

  return Response.json({
    poll,
    publishedQuestionIds: visibleQuestionIds(poll, questions.filter(q=>q.questionType!=='section_break').map(q=>q.id),responseCount,TOTAL_ELIGIBLE[poll.eligibilityType]),
    publishedRoundIds: rounds.filter(r=>r.resultsPublishedAt).map(r=>r.id),
    suggestionDecisions: await getSuggestionDecisions(id),
    proposalLinks: proposalLinks(poll,questions,roundResults),
    rounds: roundResults,
    questions,
    formResults,
    responseCount,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{id:string}> }) {
  const {id}=await params;
  if (!isAdmin(req)) return Response.json({error:'Forbidden'},{status:403});
  try {
    const poll=await getPollById(id);
    if (!poll) return Response.json({error:'Not found.'},{status:404});
    if (poll.status!=='closed') return Response.json({error:'Close voting before publishing any results.'},{status:409});
    const body=await req.json().catch(()=>null);
    if (!body || typeof body!=='object') return Response.json({error:'Invalid publication request.'},{status:400});
    const questions=await getQuestionsForPoll(id);
    const rounds=await Promise.all((await getRoundsForPoll(id)).map(async r=>({...r,options:await getOptionsForRound(r.id)})));
    const links=proposalLinks(poll,questions,rounds);
    const selection=validatePublication(questions,rounds,body.questionIds,body.roundIds,body.decisions,links);
    if (!selection) return Response.json({error:'Invalid question, round or proposal decision. Only published results may resolve a proposal.'},{status:400});
    const ok=await saveVotePublication(id,selection.questionIds,selection.roundIds,selection.decisions,links.map(l=>l.suggestionId));
    if (!ok) return Response.json({error:'Could not save publication.'},{status:500});
    return Response.json({ok:true});
  } catch {
    return Response.json({error:'Could not save publication.'},{status:500});
  }
}
