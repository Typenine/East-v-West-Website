'use client';

import { useCallback, useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import { canReleaseDecision, type ProposalDecision, type ProposalLink } from '@/lib/votes/publication';
import type {
  Poll,
  PollQuestion,
  FormQuestionResult,
  GridQuestionResult,
  FileQuestionResult,
  AdminRoundResults,
} from '@/lib/votes/types';
import { VOTE_TYPE_LABELS } from '@/components/admin/votes/constants';

type ResultsPayload = {
  poll: Poll;
  rounds: AdminRoundResults[];
  questions: PollQuestion[];
  formResults: FormQuestionResult[];
  responseCount: number;
  publishedQuestionIds: string[];
  publishedRoundIds: string[];
  suggestionDecisions: Record<string, ProposalDecision>;
  proposalLinks: ProposalLink[];
};

type AdminPollResultsProps = {
  pollId: string;
  pollTitle: string;
  onClose: () => void;
};

function GridResultBlock({ result, question }: { result: GridQuestionResult; question?: PollQuestion }) {
  if (result.total === 0) return <p className="text-sm text-[var(--muted)]">No responses yet.</p>;
  const max = Math.max(...result.rows.flatMap((r) => r.columnCounts.map((c) => c.count)), 1);
  return (
    <div className="space-y-3 overflow-x-auto">
      {result.rows.map((row) => (
        <div key={row.rowId}>
          <p className="text-xs font-semibold mb-1">{row.text}</p>
          <div className="space-y-1">
            {row.columnCounts.map((c) => (
              <div key={c.optionId} className="flex items-center gap-2 text-xs">
                <span className="w-24 truncate text-[var(--muted)]">{c.text}</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--surface-strong)] overflow-hidden">
                  <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.round((c.count / max) * 100)}%` }} />
                </div>
                <span className="w-6 text-right">{c.count}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-xs text-[var(--muted)]">{result.total} response{result.total !== 1 ? 's' : ''}</p>
    </div>
  );
}

function FileResultBlock({ result, pollId, anonymous }: { result: FileQuestionResult; pollId: string; anonymous: boolean }) {
  async function download(key: string) {
    const res = await fetch(`/api/admin/votes/${pollId}/file?key=${encodeURIComponent(key)}`);
    const data = await res.json();
    if (data.url) window.open(data.url, '_blank');
  }

  if (!result.files.length) return <p className="text-sm text-[var(--muted)]">No files uploaded.</p>;

  return (
    <ul className="space-y-2">
      {result.files.map((f, i) => (
        <li key={i} className="flex items-center justify-between gap-2 text-sm rounded-lg bg-[var(--surface-strong)] px-3 py-2">
          <span>
            {f.voterDisplay && !anonymous ? <span className="text-xs text-[var(--muted)] block">{f.voterDisplay}</span> : null}
            {f.filename}
          </span>
          <button type="button" onClick={() => void download(f.key)} className="text-xs text-[var(--accent)] hover:underline shrink-0">
            Download
          </button>
        </li>
      ))}
    </ul>
  );
}

function FormResultBlock({ result, question, pollId, anonymous }: { result: FormQuestionResult; question?: PollQuestion; pollId: string; anonymous: boolean }) {
  if (result.type === 'grid') return <GridResultBlock result={result} question={question} />;
  if (result.type === 'file') return <FileResultBlock result={result} pollId={pollId} anonymous={anonymous} />;
  if (result.type === 'rating') {
    if (result.total === 0) return <p className="text-sm text-[var(--muted)]">No responses yet.</p>;
    return (
      <p className="text-sm">
        Average <strong>{result.average}</strong> · {result.total} response{result.total !== 1 ? 's' : ''}
      </p>
    );
  }
  if (result.type === 'choice') {
    if (result.total === 0) return <p className="text-sm text-[var(--muted)]">No responses yet.</p>;
    return (
      <ul className="text-sm space-y-1">
        {result.counts.map((c) => (
          <li key={c.optionId} className="flex justify-between"><span>{c.text}</span><span className="text-[var(--muted)]">{c.count}</span></li>
        ))}
      </ul>
    );
  }
  if (!result.answers.length) return <p className="text-sm text-[var(--muted)]">No responses yet.</p>;
  return (
    <ul className="text-sm space-y-1 max-h-40 overflow-y-auto">
      {result.answers.map((a, i) => (
        <li key={i} className="rounded bg-[var(--surface-strong)] px-2 py-1">
          {a.voterDisplay && !anonymous ? <span className="text-xs text-[var(--muted)]">{a.voterDisplay}: </span> : null}
          {a.text}
        </li>
      ))}
    </ul>
  );
}

export default function AdminPollResults({ pollId, pollTitle, onClose }: AdminPollResultsProps) {
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'survey' | 'rounds'>('survey');
  const [questionIds,setQuestionIds]=useState<string[]>([]);
  const [roundIds,setRoundIds]=useState<string[]>([]);
  const [decisions,setDecisions]=useState<Record<string,ProposalDecision>>({});
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/votes/${pollId}/results`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load results.');
      const payload: ResultsPayload=await res.json();
      setData(payload); setQuestionIds(payload.publishedQuestionIds ?? []); setRoundIds(payload.publishedRoundIds ?? []); setDecisions(payload.suggestionDecisions ?? {}); setSaved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load results.');
    } finally {
      setLoading(false);
    }
  }, [pollId]);

  useEffect(() => { void load(); }, [load]);

  const hasRounds = (data?.rounds.length ?? 0) > 0;
  const hasSurvey = (data?.questions.length ?? 0) > 0;
  const closed = data?.poll.status === 'closed';
  const toggle = (ids:string[],id:string,checked:boolean) => checked ? Array.from(new Set([...ids,id])) : ids.filter(x=>x!==id);
  async function savePublication() {
    if (!data || !closed || saving) return;
    setSaving(true); setError(null); setSaved(false);
    const permitted = new Set(data.proposalLinks.filter(l=>canReleaseDecision(l,questionIds,roundIds)).map(l=>l.suggestionId));
    try {
      const res=await fetch(`/api/admin/votes/${pollId}/results`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({questionIds,roundIds,decisions:Object.fromEntries(Object.entries(decisions).filter(([id])=>permitted.has(id)))})});
      if (!res.ok) { const body=await res.json().catch(()=>({})); throw new Error(body.error ?? 'Could not save selected results.'); }
      await load(); setSaved(true);
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not save selected results.'); } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50" onClick={onClose}>
      <div
        className="bg-[var(--background)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div>
            <h2 className="font-semibold text-[var(--text)]">Results</h2>
            <p className="text-sm text-[var(--muted)] truncate">{pollTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="text-[var(--muted)] hover:text-[var(--text)] px-2">✕</button>
        </div>

        {hasRounds && hasSurvey ? (
          <div className="flex gap-1 px-5 pt-3 border-b border-[var(--border)]">
            {(['survey', 'rounds'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-transparent text-[var(--muted)]'}`}
              >
                {t === 'survey' ? 'Survey' : 'Ballot rounds'}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? <p className="text-sm text-[var(--muted)]">Loading…</p> : null}
          {error ? <p className="text-sm text-red-500">{error}</p> : null}
          {data && !loading ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--muted)]">
                  {data.responseCount} survey response{data.responseCount !== 1 ? 's' : ''}
                </span>
                {data.poll.anonymous ? (
                  <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-violet-300">
                    Anonymous — voter names hidden from members
                  </span>
                ) : (
                  <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[var(--muted)]">
                    Named responses — text answers show who submitted
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">
                You always see results here as commissioner. Closing a vote does not publish results. {closed ? 'Check only the questions or rounds you want members to see, then save. Unchecked results remain private.' : 'Close the vote before publishing selected results.'}
              </p>
              {(tab === 'survey' || !hasRounds) && hasSurvey ? (
                <div className="space-y-3">
                  {closed && <div className="flex flex-wrap gap-3 text-sm">
                    <button type="button" disabled={saving} onClick={()=>{setQuestionIds(data.questions.filter(q=>q.questionType!=='section_break').map(q=>q.id));setSaved(false)}} className="text-[var(--accent)] underline">Select all questions</button>
                    <button type="button" disabled={saving} onClick={()=>{setQuestionIds([]);setSaved(false)}} className="text-[var(--accent)] underline">Hide all questions</button>
                  </div>}
                  {data.questions.filter(q=>q.questionType!=='section_break').map(q=>{
                    const r=data.formResults.find(fr=>fr.questionId===q.id);
                    return <div key={q.id} className="rounded-xl border border-[var(--border)] p-4 space-y-2">
                      <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{q.text}</p>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={questionIds.includes(q.id)} disabled={!closed || saving} onChange={e=>{setQuestionIds(prev=>toggle(prev,q.id,e.target.checked));setSaved(false)}} className="accent-[var(--accent)]"/> Publish result</label>
                      </div>
                      {q.thresholdType && <p className="text-xs text-[var(--muted)]">Threshold: {q.thresholdType==='admin_defined' ? q.thresholdValue+' votes' : q.thresholdType}</p>}
                      {r ? <FormResultBlock result={r} question={q} pollId={pollId} anonymous={data.poll.anonymous}/> : <p className="text-xs text-[var(--muted)]">No responses.</p>}
                    </div>;
                  })}
                </div>
              ) : null}
              {(tab === 'rounds' || !hasSurvey) && hasRounds ? (
                <div className="space-y-4">
                  {data.rounds.map((round) => (
                    <div key={round.id} className="rounded-xl border border-[var(--border)] p-4 space-y-2">
                      <p className="text-sm font-semibold">
                        Round {round.roundNumber} · {VOTE_TYPE_LABELS[round.voteType] ?? round.voteType}
                      </p>
                      <p className="text-xs text-[var(--muted)]">{round.votes.length} vote{round.votes.length !== 1 ? 's' : ''}</p>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={roundIds.includes(round.id)} disabled={!closed || round.status!=='closed' || saving} onChange={e=>{setRoundIds(prev=>toggle(prev,round.id,e.target.checked));setSaved(false)}} className="accent-[var(--accent)]"/> Publish round result</label>
                      {round.result ? (
                        <pre className="text-xs bg-[var(--surface-strong)] rounded p-2 overflow-x-auto">{JSON.stringify(round.result, null, 2)}</pre>
                      ) : (
                        <p className="text-xs text-[var(--muted)]">Results not computed yet.</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
              {data.proposalLinks.length > 0 && <section className="space-y-3 rounded-xl border border-[var(--border)] p-4">
                <div><h3 className="font-semibold text-sm">Official proposal outcomes</h3><p className="text-xs text-[var(--muted)]">Mark each linked proposal independently. Only outcomes associated with selected results are published to Suggestions. Nothing is inferred from the vote totals.</p></div>
                {data.proposalLinks.map(link => {
                  const permitted=canReleaseDecision(link,questionIds,roundIds);
                  return <div key={link.suggestionId} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2"><a href={'/suggestions/'+link.suggestionId} className="text-sm text-[var(--accent)] underline">{link.label}</a>
                      <select aria-label={'Outcome for '+link.label} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm" value={permitted ? decisions[link.suggestionId] ?? 'unmarked' : 'unmarked'} disabled={!closed || !permitted || saving} onChange={e=>{setDecisions(prev=>({...prev,[link.suggestionId]:e.target.value as ProposalDecision}));setSaved(false)}}>
                        <option value="unmarked">Unmarked</option><option value="passed">Passed</option><option value="failed">Failed</option>
                      </select>
                    </div>
                    {!permitted && <p className="text-xs text-[var(--muted)]">Select its associated result to publish an outcome.</p>}
                  </div>;
                })}
              </section>}
            </>
          ) : null}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border)] space-y-2">
          {saved && <p role="status" className="text-sm text-green-500">Publication settings saved.</p>}
          {closed && <p className="text-xs text-[var(--muted)]">{questionIds.length} question(s) and {roundIds.length} round(s) selected for publication. Unchecking previously published results hides them going forward.</p>}
          <div className="flex flex-wrap justify-between gap-2"><a href={`/api/admin/votes/${pollId}/export`} download className="text-sm text-[var(--accent)] hover:underline">Export CSV</a><div className="flex flex-wrap gap-2"><Button type="button" variant="ghost" onClick={onClose}>Close</Button>{closed && <Button type="button" disabled={saving || loading} onClick={()=>void savePublication()}>{saving ? 'Saving…' : 'Save selected results'}</Button>}</div></div>
        </div>
      </div>
    </div>
  );
}
