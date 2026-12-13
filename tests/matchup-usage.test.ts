import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { refreshDelay, type Scoreboard } from '@/lib/matchups/live';
import { getNFLWeekStats } from '@/lib/utils/sleeper-api';
import { GET } from '@/app/api/nfl-week-stats/route';

vi.mock('@/lib/utils/sleeper-api', () => ({
  getNFLWeekStats: vi.fn(async () => ({
    '100': { pass_yd: 300 }, '101': { rec: 0 }, GB: { sack: 2 },
  })),
  getNFLState: vi.fn(),
}));

describe('Matchup live feeds', () => {
  it('selects starters and bench without mutating the shared week or export', async () => {
    const url = 'https://example.org/api/nfl-week-stats?season=2026&week=14';
    async function stats(suffix: string) {
      const response = await GET(new NextRequest(url + suffix));
      expect(response.status).toBe(200);
      return (await response.json()).stats;
    }
    expect(await stats('&players=101%2C100%2C101%2C404')).toEqual({ '100': { pass_yd: 300 }, '101': { rec: 0 } });
    expect(await stats('&players=GB,toString,__proto__')).toEqual({ GB: { sack: 2 } });
    expect(await stats('')).toEqual({ '100': { pass_yd: 300 }, '101': { rec: 0 }, GB: { sack: 2 } });
    expect(getNFLWeekStats).toHaveBeenCalledTimes(1);
  });

  it('keeps live updates at 30 seconds and slows down between games', () => {
    const now = Date.parse('2026-12-13T17:00:00Z');
    const board = (state: 'in' | 'pre' | 'post', minutes: number): Scoreboard => ({
      teamStatuses: { GB: { state, gameId: '1', isHome: true, startDate: new Date(now + minutes * 60_000).toISOString() } },
    });
    expect(refreshDelay(board('in', -60), now)).toBe(30_000);
    expect(refreshDelay(board('pre', 10), now)).toBe(30_000);
    expect(refreshDelay(board('pre', 45), now)).toBe(180_000);
    expect(refreshDelay(board('post', -300), now)).toBe(180_000);
    expect(refreshDelay(null, now)).toBe(30_000);
  });
});
