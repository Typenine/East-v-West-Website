import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getConfiguredAdminSecret } from '@/lib/auth/admin';
const { cookieValue, matchups, teams, notFound } = vi.hoisted(() => ({
  cookieValue: { value: undefined as string | undefined },
  teams: vi.fn(),
  matchups: vi.fn(),
  notFound: vi.fn(() => { throw new Error('NOT_FOUND'); }),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => name === 'evw_admin' && cookieValue.value ? { value: cookieValue.value } : undefined }) }));
vi.mock('next/navigation', () => ({ notFound }));
vi.mock('@/components/wrapped/Studio', () => ({ default: () => null }));
vi.mock('@/lib/utils/sleeper-api', () => ({
  getLeague: async () => ({settings:{playoff_week_start:15}}),
  getTeamsData: teams,
  getLeagueMatchups: matchups,
}));
import { GET } from '@/app/api/admin/wrapped/route';
import WrappedStudioPage from '@/app/admin/wrapped/page';
import { CURRENT_SEASON, TEAM_NAMES } from '@/lib/constants/league';

const request = () => new Request('https://example.test/api/admin/wrapped?season='+CURRENT_SEASON);
beforeEach(() => {
  cookieValue.value=undefined;
  vi.clearAllMocks();
  teams.mockResolvedValue(TEAM_NAMES.map((teamName,i)=>({teamName,rosterId:i+1,wins: i%2===0?1:0,losses:i%2===0?0:1,ties:0})));
  matchups.mockResolvedValue(TEAM_NAMES.map((_,i)=>({roster_id:i+1,matchup_id:Math.floor(i/2)+1,points:i%2===0?101:99})));
});
afterEach(()=>vi.unstubAllEnvs());

describe('Wrapped Studio uses the same server-side admin session as the website',()=>{
  it.each(['configured','existing site fallback'])('admits the valid admin session with %s',async(mode)=>{
    vi.stubEnv('EVW_ADMIN_SECRET',mode==='configured'?'test-admin-only-secret':undefined);
    cookieValue.value=getConfiguredAdminSecret()??undefined;
    expect(cookieValue.value).toBeTruthy();
    await expect(WrappedStudioPage()).resolves.toBeTruthy();
    const res=await GET(request());
    expect(res.status).toBe(200);
    const data=await res.json();
    expect(data.throughWeek).toBe(1);
    expect(data.matches).toHaveLength(6);
    expect(data.teams).toHaveLength(12);
    expect(data.teams[0].brand.logo).toContain('/assets/teams/');
  });
  it.each([undefined,'not-an-admin-session'])('rejects unauthorized requests before fetching data (%s)',async(value)=>{
    vi.stubEnv('EVW_ADMIN_SECRET','test-admin-only-secret');
    cookieValue.value=value;
    await expect(WrappedStudioPage()).rejects.toThrow('NOT_FOUND');
    const res=await GET(request());
    expect(res.status).toBe(404);
    expect(teams).not.toHaveBeenCalled();
    expect(matchups).not.toHaveBeenCalled();
  });
});
