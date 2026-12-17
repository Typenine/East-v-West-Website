import { NextRequest } from 'next/server';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { GET as getSuggestions } from '@/app/api/suggestions/route';
import { listPolls } from '@/server/db/votes-queries';
import { upcomingBallot, proposalTitle } from '@/lib/votes/ballot-queue';
import { verifyMeetingHost } from '@/lib/server/meeting-proxy-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  if (!isAdminCookieValue(req.cookies.get('evw_admin')?.value) && !(await verifyMeetingHost(req.headers))) {
    return Response.json({error:'forbidden'}, {status:403,headers});
  }
  try {
    const [response,polls] = await Promise.all([
      getSuggestions(new NextRequest(new URL('/api/suggestions',req.url))),
      listPolls(false),
    ]);
    if(!response.ok) return Response.json({error:'suggestions_unavailable'}, {status:503,headers});
    const suggestions=await response.json();
    if(!Array.isArray(suggestions)) throw new Error('Invalid suggestions');
    // Match the member-facing Upcoming Ballot, including proposals reserved in unpublished drafts.
    const queue=upcomingBallot(suggestions,polls);
    const items=queue.map(s=>({title:proposalTitle(s).slice(0,200),duration:600,
      notes:s.content.slice(0,4000),category:(s.category||'Proposal').slice(0,100),
      suggestionId:s.id,onBallot:true,disposition:'pending',
      preparedVote:{question:'Advance this proposal to a formal ballot?',options:['Yes','No','Abstain']}}));
    return Response.json({items}, {headers});
  } catch {
    return Response.json({error:'ballot_unavailable'},{status:503,headers});
  }
}
