'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { refreshDelay, type Scoreboard, type WeekStats } from '@/lib/matchups/live';

type PlayerBaseline = {
  mean: number;
  stddev: number;
  games: number;
  last3Avg: number;
  decayedMean: number;
};

type BaselinesPayload = {
  season: string;
  players: number;
  modelVersion?: string;
  baselines: Record<string, PlayerBaseline>;
};

type LiveData = {
  baselines: Record<string, PlayerBaseline>;
  board: Scoreboard | null;
  error: string | null;
  statsLive: WeekStats;
  pointsMap: Record<string, number>;
  rosterPoints: Record<number, number>;
};

const LiveContext = createContext<LiveData | null>(null);

export function useMatchupLive() {
  const value = useContext(LiveContext);
  if (!value) throw new Error('Missing MatchupLive provider');
  return value;
}

async function readFeed<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('Feed unavailable');
  return response.json();
}

// Both roster columns and both win probabilities share one set of live feeds.
export default function MatchupLive({ season, week, currentWeek, players, initialStats, children }: {
  season: string;
  week: number;
  currentWeek: number;
  players: string;
  initialStats: WeekStats;
  children: ReactNode;
}) {
  const [data, setData] = useState<LiveData>(() => ({
    baselines: {}, board: null, error: null, statsLive: initialStats, pointsMap: {}, rosterPoints: {},
  }));

  useEffect(() => {
    if (!players) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ season, players, v: 'statline-v3.4-free-context' });
    void readFeed<BaselinesPayload>('/api/player-baselines?' + query, controller.signal)
      .then(({ baselines }) => {
        if (!controller.signal.aborted && baselines) setData(previous => ({ ...previous, baselines }));
      })
      .catch(() => { /* Keep position defaults until projections are available. */ });
    return () => controller.abort();
  }, [season, players]);

  useEffect(() => {
    const query = new URLSearchParams({ season, week: String(week) });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: AbortController | undefined;

    async function refresh() {
      if (document.hidden || active) return;
      const controller = new AbortController();
      active = controller;
      const { signal } = controller;
      const started = Date.now();
      const timeout = setTimeout(() => controller.abort(), 25_000);
      const [board, stats, points] = await Promise.allSettled([
        readFeed<Scoreboard>('/api/nfl-scoreboard?' + query, signal),
        readFeed<{ stats: WeekStats }>('/api/nfl-week-stats?' + query + '&players=' + encodeURIComponent(players), signal),
        readFeed<{ playerPoints: Record<string, number>; rosterPoints: Record<number, number> }>('/api/matchup-points?week=' + week, signal),
      ]);
      clearTimeout(timeout);
      if (active !== controller) return;
      active = undefined;
      const nextBoard = board.status === 'fulfilled' ? board.value : null;
      const nextStats = stats.status === 'fulfilled' ? stats.value?.stats : null;
      const nextPoints = points.status === 'fulfilled' ? points.value?.playerPoints : null;
      const totals = points.status === 'fulfilled' ? points.value?.rosterPoints : null;
      // Keep the last successful result of each feed through partial outages.
      setData(previous => ({
        baselines: previous.baselines,
        board: nextBoard ?? previous.board,
        error: nextBoard ? null : 'Live status unavailable',
        statsLive: nextStats ?? previous.statsLive,
        rosterPoints: totals && Object.keys(totals).length ? totals : previous.rosterPoints,
        pointsMap: nextPoints && Object.keys(nextPoints).length ? nextPoints : previous.pointsMap,
      }));
      const complete = nextBoard && nextStats && totals && Object.keys(totals).length > 0;
      if (week < currentWeek && complete) return;
      const delay = complete ? refreshDelay(nextBoard, Date.now()) : 30_000;
      timer = setTimeout(refresh, Math.max(1_000, delay - (Date.now() - started)));
    }

    function stop() {
      clearTimeout(timer);
      active?.abort();
      active = undefined;
    }
    function onVisibilityChange() {
      stop();
      if (!document.hidden) void refresh();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    void refresh();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    };
  }, [season, week, currentWeek, players]);

  return <LiveContext.Provider value={data}>{children}</LiveContext.Provider>;
}
