import { cookies } from 'next/headers';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON, getLeagueIdForSeason } from '@/lib/constants/league';
import { LEAGUE_COLORS } from '@/lib/constants/team-colors';
import { getTeamColors, getTeamLogoPath } from '@/lib/utils/team-utils';
import { getLeague, getLeagueMatchups, getTeamsData } from '@/lib/utils/sleeper-api';
import { summarizeTeams, validateWeeks, type Snapshot, type Match } from '@/lib/wrapped/model';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(req: Request) {
  if(!process.env.EVW_ADMIN_SECRET?.trim() || !isAdminCookieValue((await cookies()).get('evw_admin')?.value))return Response.json({error:'Not found'},{status:404,headers:{'Cache-Control':'private, no-store'}});
  const season=new URL(req.url).searchParams.get('season')||CURRENT_SEASON;
  const id=getLeagueIdForSeason(season);
  if(!id||!/^20\d{2}$/.test(season))return Response.json({error:'Invalid season'},{status:400});
  try{
    const [league,teams]=await Promise.all([getLeague(id),getTeamsData(id,{forceFresh:true,timeoutMs:8000,retries:1})]);
    const settings=(league?.settings||{}) as {playoff_week_start?:number;playoff_start_week?:number};
    const regularWeeks=Number(settings.playoff_week_start??settings.playoff_start_week??15)-1;
    if(!Number.isInteger(regularWeeks)||regularWeeks<1||regularWeeks>17||teams.length!==12)throw new Error('Incomplete season setup');
    const throughWeek=season===CURRENT_SEASON?Math.min(regularWeeks,...teams.map(t=>t.wins+t.losses+t.ties)):regularWeeks;
    if(throughWeek<1)throw new Error('No finalized regular-season weeks');
    const matches:Match[]=[];
    for(let start=1;start<=throughWeek;start+=4){
      const weeks=Array.from({length:Math.min(4,throughWeek-start+1)},(_,i)=>start+i);
      const rows=await Promise.all(weeks.map(w=>getLeagueMatchups(id,w,{forceFresh:true,timeoutMs:8000,retries:1})));
      for(let i=0;i<weeks.length;i++){
        const groups=new Map<number,typeof rows[number]>();
        for(const row of rows[i]){
          if(!Number.isInteger(row.matchup_id)||row.matchup_id<1)throw new Error('Invalid matchup group');
          const group=groups.get(row.matchup_id)||[];group.push(row);groups.set(row.matchup_id,group);
        }
        for(const pair of groups.values()){
          if(pair.length!==2)throw new Error('Incomplete matchup in week '+weeks[i]);
          const [a,b]=pair;
          const scoreA=a.custom_points??a.points,scoreB=b.custom_points??b.points;
          if(typeof scoreA!=='number'||typeof scoreB!=='number')throw new Error('Missing score');
          matches.push({week:weeks[i],a:a.roster_id,b:b.roster_id,scoreA,scoreB});
        }
      }
    }
    validateWeeks(matches,teams.map(t=>t.rosterId),throughWeek);
    const brands=teams.map(t=>{const c=getTeamColors(t.teamName);return {id:t.rosterId,brand:{name:t.teamName,logo:getTeamLogoPath(t.teamName),primary:c.primary,secondary:c.secondary,accent:c.tertiary}}});
    const snapshot:Snapshot={version:1,season,throughWeek,regularWeeks,capturedAt:new Date().toISOString(),league:{name:'East v. West',logo:'/assets/teams/East%20v%20West%20Logos/Official%20East%20v.%20West%20Logo.png',primary:LEAGUE_COLORS.primary,secondary:LEAGUE_COLORS.secondary,accent:LEAGUE_COLORS.tertiary},teams:summarizeTeams(brands,matches),matches};
    return Response.json(snapshot,{headers:{'Cache-Control':'private, no-store'}});
  }catch(e){console.error('[wrapped] snapshot unavailable',e);return Response.json({error:e instanceof Error?e.message:'Season data unavailable'},{status:503});}
}
