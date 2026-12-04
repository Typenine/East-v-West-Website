import { rulesHtmlSections, type RulesHtmlSection } from '@/data/rules';

export type RuleItem = { code: string; title: string; label: string };

function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|amp|quot|apos|nbsp|#39);/g, entity => ({
    '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ', '&#39;': "'",
  } as Record<string, string>)[entity] ?? entity).replace(/\s+/g, ' ').trim();
}

/** Read the opening text of each paragraph/list item, including nested provisions. */
export function extractRuleItems(section: RulesHtmlSection): RuleItem[] {
  const items: RuleItem[] = [];
  const seen = new Set<string>();
  const sectionNumber = section.title.match(/^(\d+)\./)?.[1] ?? '';
  const blocks = section.html.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)(?=<(?:\/?(?:p|li|ul|ol)\b)|$)/gi);
  function add(code: string, title: string, key: string) {
    if (seen.has(key) || !title) return;
    seen.add(key);
    const short = title.length > 120 ? title.slice(0, 119) + '…' : title;
    items.push({ code, title: short, label: code ? code + ' ' + short : short });
  }
  for (const block of blocks) {
    const raw = plainText(block[2]);
    const numbered = raw.match(/^(\d+(?:\.\d+)+(?:\([a-z0-9]+\))*)(?=\s|[:–-]|$)\s*(?:[–-]\s*)?(.*)$/i);
    if (numbered) {
      const [, code, tail] = numbered;
      if (code.split('.')[0] !== sectionNumber) continue;
      add(code, tail.replace(/:\s*$/, '') || 'Rule ' + code, code);
    } else if (section.id === 'definitions-terms' && block[1].toLowerCase() === 'li') {
      // Definitions have no numbered subsections. Use the exact defined term
      // rather than inventing a rule number.
      const term = raw.match(/^"([^"]+)"(?:\s+and\s+"([^"]+)")?/);
      if (term) {
        const title = term[1] + (term[2] ? ' and ' + term[2] : '');
        add('', title, title);
      }
    }
  }
  return items;
}

export function buildRuleItemsBySection(sections: RulesHtmlSection[] = rulesHtmlSections): Record<string, RuleItem[]> {
  return Object.fromEntries(sections.map(section => [section.id, extractRuleItems(section)]));
}

/** A section alone is valid; never discard it when the optional item is blank. */
export function ruleReferenceTitle(sectionId: string | undefined, itemLabel?: string): string | null {
  const section = rulesHtmlSections.find(s => s.id === sectionId);
  if (!section) return null;
  if (!itemLabel) return section.title;
  const item = extractRuleItems(section).find(i => i.label === itemLabel);
  if (!item) return null;
  return item.code ? item.label : section.title + ' — ' + item.label;
}
