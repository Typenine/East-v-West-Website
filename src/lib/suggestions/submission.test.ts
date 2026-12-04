import { describe,expect,it } from 'vitest';
import { validateSuggestionSubmission, MAX_SUGGESTIONS } from './submission';
const rules={category:'Rules',rules:{title:'Proposal',proposal:'Change rule',issue:'Problem',fix:'Solution',conclusion:'Conclusion',sectionId:'competitive-integrity'}};
const other={category:'Website',title:'Improve page',content:'Add search'};
describe('suggestion submission validation',()=>{
  it('accepts a section without a rule item and ignores self-endorsement',()=>{
    const result=validateSuggestionSubmission({items:[{...rules,endorse:true}]},'Team');
    expect(result.ok).toBe(true);
    if(result.ok){expect(result.items[0].content).toContain('Rule: 11. Competitive Integrity & Conduct');expect(result.items[0].sponsor).toBe(false);}
  });
  it('requires authentication and structured rule references even for legacy requests',()=>{
    expect(validateSuggestionSubmission(rules,null)).toMatchObject({ok:false,status:401});
    expect(validateSuggestionSubmission({...other,category:'Rules'},'Team')).toMatchObject({ok:false,status:400});
    expect(validateSuggestionSubmission({...rules,rules:{...rules.rules,sectionId:'bogus'}},'Team')).toMatchObject({ok:false,status:400});
  });
  it('checks the whole batch before any write',()=>{
    expect(validateSuggestionSubmission({items:[other,{...other,title:''}]},'Team')).toMatchObject({ok:false,error:expect.stringContaining('Suggestion 2')});
    expect(validateSuggestionSubmission({items:[other,null]},'Team')).toMatchObject({ok:false,status:400});
    expect(validateSuggestionSubmission({items:Array(MAX_SUGGESTIONS+1).fill(other)},'Team')).toMatchObject({ok:false,status:400});
  });
  it('rejects unknown categories, oversized titles and oversized structured text',()=>{
    for(const item of [{...other,category:'Unknown'},{...other,title:'x'.repeat(251)},{...rules,rules:{...rules.rules,proposal:'x'.repeat(5001)}}]) expect(validateSuggestionSubmission(item,'Team')).toMatchObject({ok:false,status:400});
  });
  it('retains custom effective date details',()=>{
    const item={...rules,rules:{...rules.rules,effective:'Other',effectiveOther:'After the 2027 draft'}};
    const result=validateSuggestionSubmission(item,'Team');
    expect(result.ok && result.items[0].content).toContain('Effective: After the 2027 draft');
    expect(validateSuggestionSubmission({...item,rules:{...item.rules,effectiveOther:''}},'Team')).toMatchObject({ok:false,status:400});
  });
  it('preserves anonymous non-rule submissions and requires login for sponsorship',()=>{
    expect(validateSuggestionSubmission(other,null)).toMatchObject({ok:true});
    expect(validateSuggestionSubmission({...other,endorse:true},null)).toMatchObject({ok:false,status:401});
    expect(validateSuggestionSubmission({...other,endorse:true},'Team')).toMatchObject({ok:true,items:[{sponsor:true}]});
  });
});
