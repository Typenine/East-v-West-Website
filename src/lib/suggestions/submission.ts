import { rulesHtmlSections } from '@/data/rules';
import { extractRuleItems, ruleReferenceTitle } from './rule-references';

export const SUGGESTION_CATEGORIES = ['Rules', 'Website', 'Discord', 'Location', 'Other'] as const;
export const EFFECTIVE_OPTIONS = ['Immediately', 'Next season', 'After draft', 'Two seasons from now', 'Other'] as const;
export const MAX_SUGGESTIONS = 10;
export const MAX_TITLE = 250;
export const MAX_CONTENT = 5000;
export type SubmissionItem = { title: string; content: string; category: string; sponsor: boolean };
export type SubmissionValidation = { ok: true; items: SubmissionItem[] } | { ok: false; status: number; error: string };
const obj = (v: unknown): Record<string,unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string,unknown> : null;
const str = (v: unknown) => typeof v === 'string' ? v.trim() : '';
function legacyReference(ref: string): string | null {
  for (const section of rulesHtmlSections) {
    if (ref === section.title) return ref;
    for (const item of extractRuleItems(section)) if (ref === ruleReferenceTitle(section.id,item.label)) return ref;
  }
  return null;
}
export function validateSuggestionSubmission(body: unknown, team: string | null): SubmissionValidation {
  const root = obj(body);
  if (!root) return {ok:false,status:400,error:'Invalid submission.'};
  const raw = Array.isArray(root.items) ? root.items : root.items === undefined ? [root] : [];
  if (!raw.length || raw.length > MAX_SUGGESTIONS) return {ok:false,status:400,error:'Submit between 1 and '+MAX_SUGGESTIONS+' suggestions at a time.'};
  const items: SubmissionItem[] = [];
  for (let i=0;i<raw.length;i++) {
    const fail = (error:string,status=400): SubmissionValidation => ({ok:false,status,error:'Suggestion '+(i+1)+': '+error});
    const item = obj(raw[i]);
    if (!item) return fail('Invalid suggestion.');
    const category = SUGGESTION_CATEGORIES.find(c=>c.toLowerCase()===str(item.category).toLowerCase());
    if (!category) return fail('Select a valid category.');
    const rules = obj(item.rules);
    const title = str(category==='Rules' ? rules?.title : item.title);
    if (category==='Rules' && !team) return fail('You must be logged in to submit Rules suggestions.',401);
    if (!title || title.length>MAX_TITLE) return fail('Enter a title of 1 to '+MAX_TITLE+' characters.');
    let content = str(item.content);
    if (category==='Rules') {
      if (!rules) return fail('Complete the structured Rules form.');
      const parts = [str(rules.proposal),str(rules.issue),str(rules.fix),str(rules.conclusion)];
      if (parts.some(p=>!p)) return fail('Complete the proposal, issue, fix and conclusion.');
      const reference = obj(rules.reference);
      const sectionId = str(rules.sectionId);
      const ref = sectionId ? ruleReferenceTitle(sectionId,str(rules.itemLabel)) : legacyReference(str(reference?.title));
      if (!ref) return fail('Select a valid rule section (rule item is optional).');
      const effective = str(rules.effective);
      const other = str(rules.effectiveOther);
      if (effective && !(EFFECTIVE_OPTIONS as readonly string[]).includes(effective)) return fail('Select a valid effective date option.');
      if (effective==='Other' && !other) return fail('Describe when the proposal would take effect.');
      content = ['Rule: '+ref, effective ? 'Effective: '+(effective==='Other'?other:effective) : '', 'Proposal: '+parts[0], 'Issue: '+parts[1], 'How it fixes: '+parts[2], 'Conclusion: '+parts[3]].filter(Boolean).join('\n');
    }
    if (content.length<3 || content.length>MAX_CONTENT) return fail('Suggestion must contain 3 to '+MAX_CONTENT+' characters in total.');
    const sponsor = category!=='Rules' && item.endorse===true;
    if (sponsor && !team) return fail('Sign in to sponsor this suggestion.',401);
    items.push({title,content,category,sponsor});
  }
  return {ok:true,items};
}
