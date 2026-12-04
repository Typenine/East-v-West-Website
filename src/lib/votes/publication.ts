import type { Poll, PollQuestion, PollRound, PollOption } from './types';
export type ProposalDecision = 'passed' | 'failed' | 'unmarked';
export type PublicationRound = PollRound & { options: PollOption[] };
export type ProposalLink = { suggestionId: string; label: string; questionIds: string[]; roundId?: string };
export function proposalLinks(poll: Pick<Poll,'linkedSuggestionIds'>, questions: PollQuestion[], rounds: PublicationRound[]): ProposalLink[] {
  const allowed = new Set(poll.linkedSuggestionIds ?? []);
  const links = new Map<string, ProposalLink>();
  function add(id: string | null | undefined, label: string, questionId?: string, roundId?: string) {
    if (!id || !allowed.has(id)) return;
    const entry = links.get(id) ?? { suggestionId: id, label, questionIds: [] };
    if (questionId && !entry.questionIds.includes(questionId)) entry.questionIds.push(questionId);
    if (roundId) entry.roundId = roundId;
    links.set(id,entry);
  }
  for (const q of questions) {
    if (q.questionType === 'yes_no') add(q.linkedSuggestionId, q.text, q.id);
    if (['multiple_choice','checkboxes','dropdown'].includes(q.questionType)) for (const o of q.options) add(o.linkedSuggestionId, o.text, q.id);
  }
  // Formal decisions refer to the final completed round, never an intermediate elimination result.
  const final = [...rounds].filter(r => r.status === 'closed').sort((a,b)=>b.roundNumber-a.roundNumber)[0];
  if (final) {
    for (const r of rounds) for (const o of r.options) add(o.linkedSuggestionId,o.text,undefined,final.id);
    if (final.voteType === 'yes_no' && allowed.size === 1 && !links.size) add([...allowed][0],'Formal yes/no ballot',undefined,final.id);
  }
  return [...links.values()];
}
export function canReleaseDecision(link: ProposalLink, questionIds: string[], roundIds: string[]): boolean {
  return (link.questionIds.length > 0 || !!link.roundId) && link.questionIds.every(id=>questionIds.includes(id)) && (!link.roundId || roundIds.includes(link.roundId));
}
export function validatePublication(questions: PollQuestion[], rounds: PublicationRound[], questionIds: unknown, roundIds: unknown, decisions: unknown, links: ProposalLink[]) {
  if (!Array.isArray(questionIds) || !Array.isArray(roundIds) || !decisions || typeof decisions !== 'object' || Array.isArray(decisions)) return null;
  const validQuestions = new Set(questions.filter(q=>q.questionType!=='section_break').map(q=>q.id));
  const validRounds = new Set(rounds.filter(r=>r.status==='closed').map(r=>r.id));
  if (questionIds.some(id=>typeof id!=='string'||!validQuestions.has(id)) || roundIds.some(id=>typeof id!=='string'||!validRounds.has(id))) return null;
  const qids = [...new Set<string>(questionIds)], rids = [...new Set<string>(roundIds)];
  const entries = Object.entries(decisions);
  const valid = new Map(links.map(l=>[l.suggestionId,l]));
  if (entries.some(([id,value])=>!valid.has(id)||!['passed','failed','unmarked'].includes(String(value))||typeof value!=='string'||(value!=='unmarked'&&!canReleaseDecision(valid.get(id)!,qids,rids)))) return null;
  return { questionIds:qids, roundIds:rids, decisions:Object.fromEntries(entries.filter(([,v])=>v!=='unmarked')) as Record<string,ProposalDecision> };
}
