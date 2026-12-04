'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  HISTORICAL_OUTCOMES,
  historicalPercentage,
  supportsOptionOutcomes,
  hasOptionOutcomes,
  matchesHistoricalOutcome,
  type HistoricalFormWithOutcomes,
  type HistoricalOutcome,
} from '@/lib/votes/historical-types';

const fieldClass = 'rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]';
const outcomeColors: Record<HistoricalOutcome, string> = {
  unmarked: 'text-[var(--muted)]',
  passed: 'text-green-600 dark:text-green-400',
  failed: 'text-red-600 dark:text-red-400',
  not_applicable: 'text-[var(--muted)]',
};

function formatDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export default function HistoricalVoteArchive({ admin = false }: { admin?: boolean }) {
  const [forms, setForms] = useState<HistoricalFormWithOutcomes[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('all');
  const [sort, setSort] = useState('newest');
  const [status, setStatus] = useState('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const endpoint = admin ? '/api/admin/votes/history' : '/api/votes/history';

  useEffect(() => {
    let cancelled = false;
    fetch(endpoint, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Sign in if needed, then refresh to load voting history.');
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid history response.');
        if (!cancelled) setForms(data as HistoricalFormWithOutcomes[]);
      })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Voting history could not be loaded.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [endpoint]);

  const years = useMemo(() => Array.from(new Set(forms.map(f => f.createdDate.slice(0, 4)))).sort().reverse(), [forms]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return forms
      .filter(form => year === 'all' || form.createdDate.startsWith(year))
      .map(form => {
        const formMatches = form.title.toLowerCase().includes(term);
        return {
          ...form,
          questions: form.questions.filter(q =>
            matchesHistoricalOutcome(q, status) &&
            (!term || formMatches || [q.title, q.question, q.notes ?? '', ...q.options.map(o => o.label)].join(' ').toLowerCase().includes(term))
          ),
        };
      })
      .filter(form => form.questions.length > 0)
      .sort((a, b) => sort === 'newest' ? b.createdDate.localeCompare(a.createdDate) : a.createdDate.localeCompare(b.createdDate));
  }, [forms, query, year, sort, status]);

  async function save(questionId: string, outcome: HistoricalOutcome, optionIndex?: number) {
    if (!admin || busy) return;
    const key = optionIndex === undefined ? questionId : questionId + '-option-' + optionIndex;
    setBusy(key);
    setSaved(null);
    setSaveError(prev => ({ ...prev, [key]: '' }));
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId, outcome, ...(optionIndex === undefined ? {} : { optionIndex }) }),
      });
      if (!response.ok) throw new Error('Could not save outcome. Try again.');
      setForms(prev => prev.map(form => ({
        ...form,
        questions: form.questions.map(q => q.id !== questionId ? q : optionIndex === undefined
          ? { ...q, outcome }
          : { ...q, optionOutcomes: { ...q.optionOutcomes, [String(optionIndex)]: outcome } }),
      })));
      setSaved(key);
    } catch {
      setSaveError(prev => ({ ...prev, [key]: 'Could not save outcome. Try again.' }));
    } finally { setBusy(null); }
  }

  if (loading) return <p className="py-4 text-sm text-[var(--muted)]">Loading historical votes…</p>;
  if (error) return <p role="alert" className="py-4 text-sm text-red-500">{error}</p>;
  return (
    <section className="space-y-4 py-3">
      <div>
        <h2 className="text-lg font-semibold">Historical voting archive</h2>
        <p className="text-sm text-[var(--muted)]">Google Forms results · {forms.length} ballots · {forms.reduce((sum, f) => sum + f.questions.length, 0)} questions. Dates are form creation dates, not necessarily voting dates.</p>
        {admin && <p className="mt-1 text-sm text-[var(--muted)]">Set outcomes manually. For questions with three or more choices, mark each option separately. Option outcomes take precedence over the overall outcome. Changes save immediately.</p>}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input className={fieldClass + ' col-span-2 sm:col-span-4'} aria-label="Search historical votes" placeholder="Search ballots, proposals and options…" value={query} onChange={e => setQuery(e.target.value)} />
        <select className={fieldClass} aria-label="Filter by year" value={year} onChange={e => setYear(e.target.value)}>
          <option value="all">All years</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select className={fieldClass} aria-label="Sort ballots" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
        </select>
        <select className={fieldClass + ' col-span-2'} aria-label="Filter by outcome" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="all">All outcomes</option>
          {Object.entries(HISTORICAL_OUTCOMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {filtered.length === 0 && <p className="py-4 text-sm text-[var(--muted)]">No historical votes match your filters.</p>}
      {filtered.map(form => {
        const isOpen = expanded[form.id] ?? Boolean(query.trim() || status !== 'all');
        return (
          <article key={form.id} className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left hover:bg-[var(--surface-strong)]" aria-expanded={isOpen} aria-controls={'archive-' + form.id} onClick={() => setExpanded(prev => ({ ...prev, [form.id]: !isOpen }))}>
              <span className="min-w-0">
                <span className="block font-semibold text-[var(--text)]">{form.title}</span>
                <span className="mt-1 block text-xs text-[var(--muted)]">Created {formatDate(form.createdDate)}{form.meetingDate && form.meetingDate !== form.createdDate ? ' · Meeting ' + formatDate(form.meetingDate) : ''} · {form.questions.length} question{form.questions.length === 1 ? '' : 's'}</span>
              </span>
              <span aria-hidden="true" className="text-xl text-[var(--muted)]">{isOpen ? '−' : '+'}</span>
            </button>
            {isOpen && <div id={'archive-' + form.id} className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {form.questions.map(question => (
                <section key={question.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-semibold">{question.title}</h3>
                    {!admin && !hasOptionOutcomes(question) && question.outcome !== 'unmarked' && <span className={'text-sm font-medium ' + outcomeColors[question.outcome]}>{supportsOptionOutcomes(question) ? 'Overall: ' : ''}{HISTORICAL_OUTCOMES[question.outcome]}</span>}
                  </div>
                  <p className="whitespace-pre-line text-sm text-[var(--text)]">{question.question.replace(/\*\*/g, '').replace(/\$120 2\. /, '$120: ')}</p>
                  {question.notes && <p className="whitespace-pre-line text-xs text-[var(--muted)]">{question.notes}</p>}
                  <p className="text-xs text-[var(--muted)]">{question.responseCount} responses{question.selectionMode === 'multiple' ? ' · Multiple selections allowed' : ''}{question.threshold ? ' · Requires ' + question.threshold : ''}</p>
                  <div className="space-y-2.5">
                    {question.options.map((option, index) => {
                      const percent = historicalPercentage(option.votes, question.responseCount);
                      const optionOutcome = question.optionOutcomes[String(index)] ?? 'unmarked';
                      const optionKey = question.id + '-option-' + index;
                      return <div key={index} className="space-y-1">
                        <div className="flex items-start justify-between gap-3 text-sm">
                          <span className="min-w-0 break-words">{option.label}</span>
                          <span className="shrink-0 tabular-nums text-[var(--muted)]">{option.votes} ({percent}%)</span>
                        </div>
                        <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[var(--surface-strong)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: percent + '%' }} /></div>
                        {supportsOptionOutcomes(question) && (
                          admin ? <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label className="text-xs text-[var(--muted)]" htmlFor={optionKey}>Option outcome</label>
                            <select id={optionKey} aria-label={'Outcome for ' + option.label} className={fieldClass} value={optionOutcome} disabled={busy !== null} onChange={e => void save(question.id, e.target.value as HistoricalOutcome, index)}>
                              {Object.entries(HISTORICAL_OUTCOMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                            <span role="status" className="text-xs text-[var(--muted)]">{busy === optionKey ? 'Saving…' : saved === optionKey ? 'Saved' : ''}</span>
                            {saveError[optionKey] && <span role="alert" className="text-xs text-red-500">{saveError[optionKey]}</span>}
                          </div> : optionOutcome !== 'unmarked' ? <span className={'block text-sm font-medium ' + outcomeColors[optionOutcome]}>{HISTORICAL_OUTCOMES[optionOutcome]}</span> : null
                        )}
                      </div>;
                    })}
                  </div>
                  {admin && <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                    <label className="text-sm font-medium" htmlFor={'outcome-' + question.id}>{supportsOptionOutcomes(question) ? 'Overall outcome (optional)' : 'Official outcome'}</label>
                    <select id={'outcome-' + question.id} className={fieldClass} value={question.outcome} disabled={busy !== null} onChange={e => void save(question.id, e.target.value as HistoricalOutcome)}>
                      {Object.entries(HISTORICAL_OUTCOMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    <span role="status" className="text-xs text-[var(--muted)]">{busy === question.id ? 'Saving…' : saved === question.id ? 'Saved' : ''}</span>
                    {saveError[question.id] && <span role="alert" className="text-xs text-red-500">{saveError[question.id]}</span>}
                    {supportsOptionOutcomes(question) && hasOptionOutcomes(question) && <p className="w-full text-xs text-[var(--muted)]">The public archive shows option outcomes instead of this overall label.</p>}
                  </div>}
                </section>
              ))}
            </div>}
          </article>
        );
      })}
    </section>
  );
}
