import { describe, it, expect } from 'vitest';
import { endorsementCount, upcomingBallot } from './ballot-queue';
import { visibleQuestionIds } from './results-visibility';
import { proposalLinks, validatePublication, canReleaseDecision } from './publication';
import type { PollQuestion } from './types';
const q=(id:string,proposal:string):PollQuestion=>({id,pollId:'p',questionType:'yes_no',text:id,description:null,required:true,shuffleOptions:false,displayOrder:0,ratingMin:null,ratingMax:null,ratingMinLabel:null,ratingMaxLabel:null,maxLength:null,conditionQuestionId:null,conditionOptionId:null,conditionValue:null,options:[],gridRows:[],linkedSuggestionId:proposal});
const questions=[q('q1','s1'),q('q2','s2')];
const poll={status:'closed' as const,resultVisibility:'admin_publish' as const,anonymous:true,resultsPublishedAt:null,publishedQuestionIds:[] as string[]};
describe('voting hub and selective publication',()=>{
  it('excludes proposer and duplicate endorsements, clarification and finalized proposals',()=>{
    const s={id:'a',content:'Proposal',proposerTeam:'p',endorsers:['p','b','b','c','d'],status:'open'};
    expect(endorsementCount(s)).toBe(3);
    expect(upcomingBallot([s,{...s,id:'b',vague:true},{...s,id:'c',voteTag:'vote_failed'},{...s,id:'d',endorsers:['p','b','c']}],[]).map(s=>s.id)).toEqual(['a']);
  });
  it('drafts reserve admin queue only, published polls leave both queues',()=>{
    const s={id:'a',content:'Proposal',endorsers:['b','c','d']};
    const draft={id:'p',title:'draft',status:'draft',linkedSuggestionIds:['a']};
    expect(upcomingBallot([s],[draft])).toHaveLength(1);
    expect(upcomingBallot([s],[draft],true)).toHaveLength(0);
    expect(upcomingBallot([s],[{...draft,status:'open'}])).toHaveLength(0);
  });
  it('closing alone publishes nothing, even if everyone responded',()=>{
    expect(visibleQuestionIds(poll,['q1','q2'],12,12)).toEqual([]);
    expect(visibleQuestionIds({...poll,status:'open',publishedQuestionIds:['q1']},['q1','q2'],12,12)).toEqual([]);
  });
  it('only selected question IDs become visible, even with a legacy timestamp',()=>{
    expect(visibleQuestionIds({...poll,publishedQuestionIds:['q1'],resultsPublishedAt:'2026-12-04'},['q1','q2'],12,12)).toEqual(['q1']);
  });
  it('rejects foreign IDs and outcome leaks from unselected questions',()=>{
    const links=proposalLinks({linkedSuggestionIds:['s1','s2','unmapped']},questions,[]);
    expect(links.map(l=>l.suggestionId)).toEqual(['s1','s2']);
    expect(validatePublication(questions,[],['q3'],[],{},links)).toBeNull();
    expect(validatePublication(questions,[],['q1'],[],{s2:'failed'},links)).toBeNull();
    expect(validatePublication(questions,[],['q1'],[],{unmapped:'passed'},links)).toBeNull();
    expect(validatePublication(questions,[],['q1'],[],{s1:'passed'},links)?.decisions).toEqual({s1:'passed'});
  });
  it('handles each option independently and never derives passage from the tallies',()=>{
    const multi={...q('multi',''),questionType:'checkboxes' as const,options:[{id:'o1',questionId:'multi',text:'A',displayOrder:0,linkedSuggestionId:'s1'},{id:'o2',questionId:'multi',text:'B',displayOrder:1,linkedSuggestionId:'s2'}]};
    const links=proposalLinks({linkedSuggestionIds:['s1','s2']},[multi],[]);
    expect(canReleaseDecision(links[0],['multi'],[])).toBe(true);
    expect(validatePublication([multi],[],['multi'],[],{s1:'passed',s2:'failed'},links)?.decisions).toEqual({s1:'passed',s2:'failed'});
    expect(validatePublication([multi],[],[],[],{},links)?.decisions).toEqual({});
  });
});
