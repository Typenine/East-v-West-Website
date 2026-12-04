import { describe, expect, it } from 'vitest';
import { rulesHtmlSections } from '@/data/rules';
import { buildRuleItemsBySection, extractRuleItems, ruleReferenceTitle } from './rule-references';

describe('suggestion rule references', () => {
  const bySection = buildRuleItemsBySection();
  it('populates all current rulebook sections', () => {
    expect(rulesHtmlSections.length).toBe(15);
    for (const section of rulesHtmlSections) expect(bySection[section.id].length, section.title).toBeGreaterThan(0);
  });
  it('captures every explicitly numbered provision from the rulebook', () => {
    for (const section of rulesHtmlSections) {
      const expected = [...section.html.matchAll(/<(?:p|li)>\s*(?:<strong>\s*)?(\d+(?:\.\d+)+(?:\([a-z0-9]+\))*)/gi)].map(m => m[1]);
      expect(bySection[section.id].map(item => item.code).filter(Boolean), section.title).toEqual([...new Set(expected)]);
    }
  });
  it('handles standalone rule numbers and paragraphs', () => {
    expect(bySection['competitive-integrity'].map(i=>i.code)).toEqual(['11.1','11.2']);
    expect(bySection['league-overview'].map(i=>i.code)).toEqual(['1.1','1.2','1.3','1.4']);
    expect(bySection['free-agency-waivers'].map(i=>i.code)).toContain('6.2');
    expect(bySection['money-dues-prizes'].map(i=>i.code)).toContain('10.3(b)');
  });
  it('keeps nested codes and text entities intact', () => {
    expect(bySection['rosters-lineups'].map(i=>i.code)).toContain('5.6(c)(4)(A)');
    expect(bySection['scoring'].find(i=>i.code==='15.5(c)(1)')?.title).toBe('<100 Yards: 5');
    expect(bySection['definitions-terms'].find(i=>i.title==='League Year')?.code).toBe('');
  });
  it('supports new numbered provisions without maintaining a separate list', () => {
    const section = {id:'test',title:'16. Test',html:'<p><strong>16.1</strong> - New rule.</p><ul><li>16.1(a) Parent<ul><li>16.1(a)(1) Child</li></ul></li></ul>'};
    expect(extractRuleItems(section).map(i=>i.code)).toEqual(['16.1','16.1(a)','16.1(a)(1)']);
  });
  it('requires a valid section but not an individual rule', () => {
    for (const section of rulesHtmlSections) expect(ruleReferenceTitle(section.id, '')).toBe(section.title);
    expect(ruleReferenceTitle(undefined)).toBeNull();
    expect(ruleReferenceTitle('unknown')).toBeNull();
    expect(ruleReferenceTitle('competitive-integrity',bySection['competitive-integrity'][0].label)).toMatch(/^11\.1 /);
    expect(ruleReferenceTitle('league-overview',bySection['competitive-integrity'][0].label)).toBeNull();
    expect(ruleReferenceTitle('definitions-terms','League Year')).toBe('2. Definitions & Terms — League Year');
  });
});
