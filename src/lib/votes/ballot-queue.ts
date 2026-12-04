export type BallotSuggestion = { id: string; title?: string; content: string; category?: string; createdAt?: string; ballotAddedAt?: string; proposerTeam?: string; endorsers?: string[]; status?: string; voteTag?: string; vague?: boolean; ballotForced?: boolean };
export type LinkedPoll = { id: string; title: string; status: string; linkedSuggestionIds: string[] | null };
export function endorsementCount(s: BallotSuggestion): number {
  return new Set((s.endorsers ?? []).filter(team => team !== s.proposerTeam)).size;
}
export function upcomingBallot(suggestions: BallotSuggestion[], polls: LinkedPoll[], reserveDrafts = false): BallotSuggestion[] {
  const scheduled = new Set(polls.filter(p => p.status !== 'draft' || reserveDrafts).flatMap(p => p.linkedSuggestionIds ?? []));
  return suggestions.filter(s => !s.vague && (!s.status || s.status === 'open') && !s.voteTag && !scheduled.has(s.id) && (s.ballotForced || endorsementCount(s) >= 3))
    .sort((a,b) => (a.ballotAddedAt || a.createdAt || '').localeCompare(b.ballotAddedAt || b.createdAt || ''));
}
export function proposalTitle(s: BallotSuggestion): string {
  return s.title?.trim() || s.content.match(/(?:^|\n)Proposal:\s*([^\n]+)/i)?.[1]?.trim() || 'Suggestion ' + s.id.slice(0,8);
}
