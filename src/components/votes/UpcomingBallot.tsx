'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { endorsementCount, proposalTitle, type BallotSuggestion } from '@/lib/votes/ballot-queue';
export default function UpcomingBallot({ suggestions, loading, error, onCreate }: { suggestions: BallotSuggestion[]; loading: boolean; error?: string | null; onCreate?: (suggestions: BallotSuggestion[]) => void }) {
  const [isAdmin,setIsAdmin]=useState(false);
  useEffect(()=>{if(onCreate)return;let active=true;fetch('/api/admin-login',{cache:'no-store',credentials:'include'}).then(r=>r.ok?r.json():null).then(data=>{if(active)setIsAdmin(Boolean(data?.isAdmin));}).catch(()=>{});return()=>{active=false;};},[onCreate]);
  const canAdd=Boolean(onCreate)||isAdmin;
  if (loading) return <p className="py-4 text-sm text-[var(--muted)]">Loading ballot queue…</p>;
  if (error) return <p role="alert" className="py-4 text-sm text-red-500">{error}</p>;
  return <section className="space-y-3">
    <div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-lg font-semibold">Upcoming Ballot</h2><p className="text-sm text-[var(--muted)]">Eligible proposals awaiting an official vote. Endorsements are not votes.</p></div><Link href="/suggestions" className="text-sm text-[var(--accent)] underline">Browse suggestions</Link></div>
    {onCreate && suggestions.length > 1 && <button type="button" onClick={() => onCreate(suggestions)} className="rounded-lg border border-[var(--accent)] px-3 py-2 text-sm text-[var(--accent)]">Create ballot from all eligible proposals</button>}
    {canAdd && suggestions.length > 0 && <Link href="/admin/meetings?importBallot=all" className="inline-block rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white">Add entire upcoming ballot to meeting agenda</Link>}
    {!suggestions.length && <p className="py-4 text-sm text-[var(--muted)]">No proposals awaiting a vote.</p>}
    {suggestions.map(s => <article key={s.id} className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap justify-between gap-2"><Link href={'/suggestions/' + s.id} className="font-semibold hover:text-[var(--accent)]">{proposalTitle(s)}</Link><span className="text-xs text-[var(--muted)]">{endorsementCount(s)}/3 endorsements{s.ballotForced ? ' · Admin-qualified' : ''}</span></div>
      <p className="whitespace-pre-line line-clamp-3 text-sm text-[var(--muted)]">{s.content}</p><div className="flex flex-wrap items-center justify-between gap-2"><Link href={'/suggestions/' + s.id} className="text-sm text-[var(--accent)]">View original proposal</Link>{canAdd && <Link href={'/admin/meetings?importBallot='+encodeURIComponent(s.id)} className="rounded-lg border border-[var(--accent)] px-3 py-1.5 text-sm text-[var(--accent)]">Add to meeting agenda</Link>}{onCreate && <button type="button" onClick={() => onCreate([s])} className="rounded-lg border border-[var(--accent)] px-3 py-1.5 text-sm text-[var(--accent)]">Create vote</button>}</div>
    </article>)}
  </section>;
}
