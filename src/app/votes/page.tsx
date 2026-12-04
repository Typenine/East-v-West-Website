'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import SectionHeader from '@/components/ui/SectionHeader';
import { Card, CardContent } from '@/components/ui/Card';
import UpcomingBallot from '@/components/votes/UpcomingBallot';
import { upcomingBallot, type BallotSuggestion } from '@/lib/votes/ballot-queue';
import HistoricalVoteArchive from '@/components/votes/HistoricalVoteArchive';
import type { PollListItem } from '@/lib/votes/types';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300',
  open: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  closed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_COLORS[status] ?? STATUS_COLORS.draft}`}>
      {status}
    </span>
  );
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-[var(--muted)]">
        <span>{value}/{max} voted</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--surface-strong)] overflow-hidden">
        <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function PollCard({ item }: { item: PollListItem }) {
  const { poll, currentRound, roundCount } = item;
  return (
    <Link href={`/votes/${poll.id}`} className="block group">
      <Card className="transition-colors hover:border-[var(--accent)]/50">
        <CardContent className="pt-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold group-hover:text-[var(--accent)] transition-colors">{poll.title}</p>
            <StatusBadge status={poll.status} />
          </div>
          {poll.description && (
            <p className="text-sm text-[var(--muted)] line-clamp-2">{poll.description}</p>
          )}
          {poll.status === 'open' && <ProgressBar value={currentRound ? currentRound.voteCount : item.responseCount} max={poll.eligibilityType === 'team' ? 12 : 14} />}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-[var(--muted)]">{roundCount} round{roundCount !== 1 ? 's' : ''}</span>
            <span className="text-xs text-[var(--muted)]">·</span>
            <span className="text-xs text-[var(--muted)]">{poll.eligibilityType === 'team' ? '12 teams' : '14 members'}</span>
            {poll.deadline && poll.status === 'open' && (
              <>
                <span className="text-xs text-[var(--muted)]">·</span>
                <span className="text-xs text-[var(--muted)]">Target close: {new Date(poll.deadline).toLocaleDateString()}</span>
              </>
            )}
            {poll.linkedSuggestionIds?.length ? (
              <>
                <span className="text-xs text-[var(--muted)]">·</span>
                <span className="text-xs text-[var(--muted)]">{poll.linkedSuggestionIds.length} linked suggestion{poll.linkedSuggestionIds.length !== 1 ? 's' : ''}</span>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function VotesContent() {
  const [items, setItems] = useState<PollListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<BallotSuggestion[]>([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view = search?.get('tab') === 'history' || search?.get('tab') === 'past' ? 'history' : search?.get('tab') === 'upcoming' ? 'upcoming' : 'active';
  useEffect(() => {
    fetch('/api/suggestions', { cache: 'no-store' }).then(async r => { if (!r.ok) throw new Error('Ballot queue unavailable.'); const data = await r.json(); if (!Array.isArray(data)) throw new Error('Ballot queue unavailable.'); setSuggestions(data); }).catch(() => setQueueError('Ballot queue could not be loaded.')).finally(() => setQueueLoading(false));
  }, []);
  const navigate = (tab: string) => {
    const params = new URLSearchParams(search?.toString() || '');
    params.set('tab', tab);
    router.push(pathname + '?' + params.toString(), { scroll: false });
  };

  useEffect(() => {
    fetch('/api/votes', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Votes could not be loaded.');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Votes returned an invalid response.');
        setItems(data);
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Votes could not be loaded.');
      })
      .finally(() => setLoading(false));
  }, []);

  const active = items.filter((item) => item.poll.status === 'open');
  const past = items.filter((item) => item.poll.status === 'closed');
  const queue = upcomingBallot(suggestions, items.map(item => item.poll));

  return (
    <div className="container mx-auto px-4 py-8">
      <SectionHeader
        title="League Votes"
        subtitle="Official polls and voting — log in to cast your ballot"
      />
      <nav aria-label="Voting sections" className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { id: 'upcoming', title: 'Upcoming Ballot', desc: 'Proposals awaiting a vote', count: queueLoading || loading || loadError || queueError ? null : queue.length },
          { id: 'active', title: 'Active Votes', desc: 'Cast your ballot', count: loading || loadError ? null : active.length },
          { id: 'history', title: 'Voting History', desc: 'Search past results and decisions', count: null },
        ].map(tab => <button type="button" key={tab.id} onClick={() => navigate(tab.id)} aria-current={view === tab.id ? 'page' : undefined} className={'min-w-0 rounded-xl border p-4 text-left transition-colors ' + (view === tab.id ? 'border-[var(--accent)] bg-[var(--surface-strong)]' : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]')}>
          <span className="flex items-center justify-between gap-2 font-semibold">{tab.title}{tab.count !== null && <span className="text-sm tabular-nums text-[var(--muted)]">{tab.count}</span>}</span><span className="mt-1 block text-xs text-[var(--muted)]">{tab.desc}</span>
        </button>)}
      </nav>
      {view === 'upcoming' && <UpcomingBallot suggestions={queue} loading={queueLoading || loading} error={queueError || loadError}/>}
      {view === 'active' && (loading ? <p className="py-4 text-[var(--muted)]">Loading votes…</p> : loadError ? <p role="alert" className="py-4 text-red-500">{loadError}</p> : active.length ? <div className="space-y-4">{active.map(item => <PollCard key={item.poll.id} item={item}/>)}</div> : <div className="rounded-xl border border-[var(--border)] p-5"><p>No active votes right now.</p><button type="button" onClick={() => navigate('upcoming')} className="mt-2 text-sm text-[var(--accent)] underline">See upcoming proposals</button><span className="mx-2 text-[var(--muted)]">·</span><button type="button" onClick={() => navigate('history')} className="text-sm text-[var(--accent)] underline">Browse voting history</button></div>)}
      {view === 'history' && <div className="space-y-6"><HistoricalVoteArchive/>{past.length > 0 && <section className="space-y-4"><h2 className="text-lg font-semibold">Completed website votes</h2>{past.map(item => <PollCard key={item.poll.id} item={item}/>)}</section>}{loadError && <p className="text-sm text-red-500">Completed website votes could not be loaded.</p>}</div>}
    </div>
  );
}

export default function VotesPage() { return <Suspense fallback={<p className="p-4">Loading votes…</p>}><VotesContent/></Suspense>; }
