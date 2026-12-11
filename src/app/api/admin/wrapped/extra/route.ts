import { cookies } from 'next/headers';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON,getLeagueIdForSeason } from '@/lib/constants/league';
import { getLeague,getTeamsData,getLeagueTransactions,getLeagueMatchups,getAllPlayersCached,getLeagueDrafts,getDraftPicks } from '@/lib/utils/sleeper-api';
import { getLeagueStatsDatasetV2 } from '@/lib/stats/league-stats-v2';
import type { ExtraData } from '@/lib/wrapped/model';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 if(!isAdminCookieValue((await cookies()).get('evw_admin')?.value))return reply({error:'Not found'},404);
 const p=new URL(req.url).searchParams,season=p.get('season')??'',throughWeek=Number(p.get('throughWeek')),id=getLeagueIdForSeason(season);
 if(!id||!Number.isInteger(throughWeek)||throughWeek<1||throughWeek>17)return reply({error:'Invalid snapshot cutoff'},400);
 try{
  const opts={timeoutMs:7000,retries:1};
  const [league,teams]=await Promise.all([getLeague(id,opts),getTeamsData(id,opts)]);
  const settings=(league?.settings??{}) as {playoff_week_start?:number;playoff_start_week?:number};
  const cutoff=Number(settings.playoff_week_start??settings.playoff_start_week??15)-1;
  const finalized=season===CURRENT_SEASON?Math.min(cutoff,...teams.map(t=>t.wins+t.losses+(t.ties??0))):cutoff;
  if(teams.length!==12||throughWeek>finalized)return reply({error:'Snapshot includes an unfinalized or incomplete week'},409);
  const warnings:string[]=[],extra:ExtraData={warnings};
  const weeks=Array.from({length:throughWeek},(_,i)=>i+1),ids=new Set(teams.map(t=>t.rosterId));
  async function transactions(){
   const batches=await Promise.all(weeks.map(async w=>({w,rows:await getLeagueTransactions(id!,w,opts)})));
   const seen=new Set<string>();const out:NonNullable<ExtraData['transactions']>=[];
   for(const {w,rows} of batches){if(!Array.isArray(rows))throw new Error('Invalid transaction data');for(const t of rows){
     if(!['complete','completed'].includes(String(t.status).toLowerCase())||!['trade','waiver','free_agent'].includes(t.type)||seen.has(t.transaction_id))continue;
     if(t.type==='waiver'&&!Object.keys(t.adds??{}).length)continue;
     seen.add(t.transaction_id);
     const rosterIds=[...new Set(t.type==='trade'?t.roster_ids:Object.values(t.adds??{}))].filter(x=>ids.has(x));
     if(!rosterIds.length)continue;
     const bid=Number(t.settings?.waiver_bid??0);
     if(t.type==='waiver'&&(!Number.isFinite(bid)||bid<0))throw new Error('Invalid waiver bid');
     out.push({id:t.transaction_id,week:w,type:t.type,teams:rosterIds,faab:t.type==='waiver'?bid:0});
   }}
   return out;
  }
  async function players(){
   const [metadata,matchups,drafts]=await Promise.all([getAllPlayersCached(undefined,{...opts,timeoutMs:15000}),Promise.all(weeks.map(w=>getLeagueMatchups(id!,w,opts))),getLeagueDrafts(id!,opts).catch(()=>null)]);
   let draftTeams:Map<string,number>|null=null;
   if(drafts){try{const picks=await Promise.all(drafts.filter(d=>d.status==='complete'&&String(d.season)===season).map(d=>getDraftPicks(d.draft_id,opts)));draftTeams=new Map(picks.flat().map(x=>[x.player_id,x.roster_id]));}catch{warnings.push('Draft contribution data unavailable.');}}else warnings.push('Draft contribution data unavailable.');
   const result=new Map<string,NonNullable<ExtraData['players']>[number]>();
   for(let i=0;i<matchups.length;i++){
    const rows=matchups[i];if(rows.length!==12||new Set(rows.map(x=>x.roster_id)).size!==12||rows.some(x=>!ids.has(x.roster_id)))throw new Error('Incomplete player matchup data');
    for(const row of rows){if(!row.starters?.length)throw new Error('Missing starter lineup in week '+(i+1));
     const starterPoints=(row as typeof row & {starters_points?:number[]}).starters_points;
     for(const [slot,pid] of row.starters.entries()){if(!pid||pid==='0')continue;const score=row.players_points?.[pid]??starterPoints?.[slot];if(typeof score!=='number'||!Number.isFinite(score))throw new Error('Missing starter points in week '+(i+1));
      const meta=metadata[pid];if(!meta)throw new Error('Missing player identity');
      const key=row.roster_id+':'+pid,old=result.get(key);
      const name=[meta.first_name,meta.last_name].filter(Boolean).join(' ').trim()||String((meta as typeof meta & {full_name?:string}).full_name??'').trim();
      if(!name)throw new Error('Missing player name');
      if(old){old.points+=score;old.starts++;if(score>old.high){old.high=score;old.week=i+1;}}
      else result.set(key,{id:pid,name,teamId:row.roster_id,points:score,starts:1,high:score,week:i+1,rookie:Number(meta.rookie_year)===Number(season)||(season===CURRENT_SEASON&&meta.rookie_year==null&&meta.years_exp===0),drafted:draftTeams?.get(pid)===row.roster_id});
     }
    }
   }
   return [...result.values()].map(x=>({...x,points:Math.round(x.points*100)/100}));
  }
  async function history(){
   const data=await getLeagueStatsDatasetV2();
   const years=data.seasons.filter(y=>Number(y)<Number(season));if(!years.length)return [];
   for(const y of years){const rows=data.seasonTeams.filter(t=>t.season===y);if(rows.length!==12||rows.some(t=>t.wins+t.losses+t.ties<13))throw new Error('Incomplete prior season '+y);}
   return data.seasonTeams.filter(t=>years.includes(t.season)).map(t=>({season:t.season,teamName:t.teamName,points:t.pointsFor,wins:t.wins,games:t.wins+t.losses+t.ties}));
  }
  const [tx,pl,hi]=await Promise.allSettled([transactions(),players(),history()]);
  if(tx.status==='fulfilled')extra.transactions=tx.value;else {console.warn('[wrapped] transactions',tx.reason);warnings.push('Transactions incomplete; transaction templates are disabled. Retry additional data.');}
  if(pl.status==='fulfilled')extra.players=pl.value;else {console.warn('[wrapped] players',pl.reason);warnings.push('Starter scoring or player identities incomplete; MVP, ROY and player records are disabled. Retry additional data.');}
  if(hi.status==='fulfilled')extra.historical=hi.value;else {console.warn('[wrapped] history',hi.reason);warnings.push('Historical statistics unavailable; historical comparisons are disabled.');}
  return reply(extra);
 }catch(e){console.error('[wrapped] extra data',e);return reply({error:'Additional statistics could not be loaded'},503);}
}
