import type { SleeperNFLSeasonPlayerStats } from '@/lib/utils/sleeper-api';

export type WeekStats = Record<string, SleeperNFLSeasonPlayerStats>;

export type TeamStatus = {
  gameId: string;
  opponent?: string;
  isHome: boolean;
  startDate: string;
  state: 'pre' | 'in' | 'post';
  period?: number;
  displayClock?: string;
  possessionTeam?: string;
  scoreFor?: number;
  scoreAgainst?: number;
  isRedZone?: boolean;
};

export type Scoreboard = { teamStatuses: Record<string, TeamStatus> };

// Never narrow the shared week cache in place. Other matchups and exports use it too.
export function selectPlayerStats(stats: WeekStats, playerIds: string[]): WeekStats {
  const selected: WeekStats = {};
  for (const id of playerIds) {
    if (Object.prototype.hasOwnProperty.call(stats, id)) selected[id] = stats[id];
  }
  return selected;
}

export function refreshDelay(board: Scoreboard | null, now: number): number {
  const teams = Object.values(board?.teamStatuses ?? {});
  if (!teams.length) return 30_000;
  const liveOrStarting = teams.some(({ state, startDate }) => {
    if (state === 'in') return true;
    if (state !== 'pre') return false;
    const start = Date.parse(startDate);
    return !Number.isFinite(start) || start - now <= 10 * 60_000;
  });
  return liveOrStarting ? 30_000 : 180_000;
}
