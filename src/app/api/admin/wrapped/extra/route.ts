import { cookies } from 'next/headers';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON,getLeagueIdForSeason } from '@/lib/constants/league';
import { getLeague,getTeamsData,getLeagueTransactions,getLeagueMatchups,getAllPlayersCached,getLeagueDrafts,getDraftPicks,getSeasonAwardsUsingLeagueScoring } from '@/lib/utils/sleeper-api';
import { getLeagueStatsDatasetV2 } from '@/lib/stats/league-stats-v2';
import { calculateHistoricalLuck } from '@/lib/fantasy/historical-luck';
import { getTradeValues } from '@/lib/trade-analyzer/values';
import { loadPregameTeamTotals } from '@/lib/fantasy/projection-snapshot-store';
import { loadScheduleWeek } from '@/lib/fantasy/weekly-projection-data';
import { completedBeforeCutoff,type ExtraData } from '@/lib/wrapped/model';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 if(!isAdminCookieValue((await cookies()).get('evw_admin')?.value))return reply({error:'Not found'},404);
 const p=new URL(req.url).searchParams,season=p.get('season')??'',throughWeek=Number(p.get('throughWeek')),id=getLeagueIdForSeason(season);
 if(!id||!Number.isInteger(throughWeek)||throughWeek<1||throughWeek>17)return reply({error:'Invalid snapshot cutoff'},400);
 try{
  const opts={timeoutMs:7000,retries:1};
  const [league,teams]=await Promise.all([getLeague(id,opts),getTeamsData(id,{...opts,forceFresh:true})]);
  const settings=(league?.settings??{}) as {playoff_week_start?:number;playoff_start_week?:number};
  const cutoff=Number(settings.playoff_week_start??settings.playoff_start_week??15)-1;
  const finalized=season===CURRENT_SEASON?Math.min(cutoff,...teams.map(t=>t.wins+t.losses+(t.ties??0))):cutoff;
  if(teams.length!==12||throughWeek>finalized)return reply({error:'Snapshot includes an unfinalized or incomplete week'},409);
  const warnings:string[]=[],extra:ExtraData={warnings,schemaVersion:6};
  const weeks=Array.from({length:throughWeek},(_,i)=>i+1),ids=new Set(teams.map(t=>t.rosterId));
  // Week labels can lag behind the actual NFL schedule. Bound ALL transaction metrics by completion time.
  async function transactionEnd(){
   if(season==='2026'&&throughWeek===14)return Date.parse('2026-12-15T06:00:00Z');
   const schedule=await loadScheduleWeek(season,throughWeek);
   if(!schedule.seasonValidated||!schedule.hasGames)throw new Error('Unable to verify final game date');
   const times=Object.values(schedule.kickoffByTeam).map(Date.parse).filter(Number.isFinite);
   if(!times.length)throw new Error('Missing final game date');
   // End of the final game day in America/Chicago, with DST handled.
   const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
   const parts=fmt.formatToParts(new Date(Math.max(...times)));
   const get=(type:string)=>Number(parts.find(p=>p.type===type)?.value);
   const next=Date.UTC(get('year'),get('month')-1,get('day')+1);
   const offsetFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',timeZoneName:'longOffset'});
   const offset=offsetFmt.formatToParts(new Date(next+6*3600000)).find(p=>p.type==='timeZoneName')?.value.match(/GMT([+-])(\d{2}):(\d{2})/);
   if(!offset)throw new Error('Unable to establish transaction cutoff');
   return next-(offset[1]==='-'?-1:1)*(Number(offset[2])*60+Number(offset[3]))*60000;
  }
  const transactionBatches=(async()=>{
   const end=await transactionEnd();
   const batches=await Promise.all(weeks.map(async w=>({w,rows:await getLeagueTransactions(id!,w,{...opts,forceFresh:true})})));
   const filtered=batches.map(({w,rows})=>{
    if(!Array.isArray(rows))throw new Error('Invalid transaction data');
    return {w,rows:rows.filter(tx=>['complete','completed'].includes(String(tx.status).toLowerCase())&&completedBeforeCutoff(tx,end))};
   });
   extra.transactionCutoff=new Date(end).toISOString();
   return filtered;
  })();
  const playerMetadata=getAllPlayersCached(undefined,{...opts,timeoutMs:15000});
  const statsDataset=getLeagueStatsDatasetV2();
  async function transactions(){
   const batches=await transactionBatches;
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
  const allMatchups=Promise.all(weeks.map(w=>getLeagueMatchups(id!,w,opts)));
  async function players(){
   const [metadata,matchups,drafts]=await Promise.all([playerMetadata,allMatchups,getLeagueDrafts(id!,opts).catch(()=>null)]);
   let draftTeams:Map<string,number>|null=null;const draftSlots=new Map<string,number>();
   if(drafts){try{const picks=await Promise.all(drafts.filter(d=>d.status==='complete'&&String(d.season)===season).map(d=>getDraftPicks(d.draft_id,opts)));draftTeams=new Map(picks.flat().map(x=>[x.player_id,x.roster_id]));for(const p of picks.flat()){const slot=Number((p as typeof p & {pick_no?:number}).pick_no);if(Number.isInteger(slot)&&slot>0)draftSlots.set(p.player_id,slot);}}catch{warnings.push('Draft contribution data unavailable.');}}else warnings.push('Draft contribution data unavailable.');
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
      else result.set(key,{id:pid,name,teamId:row.roster_id,points:score,starts:1,high:score,week:i+1,rookie:Number(meta.rookie_year)===Number(season)||(season===CURRENT_SEASON&&meta.rookie_year==null&&meta.years_exp===0),drafted:draftTeams?.get(pid)===row.roster_id,draftSlot:draftTeams?.get(pid)===row.roster_id?draftSlots.get(pid):undefined});
     }
    }
   }
   return [...result.values()].map(x=>({...x,points:Math.round(x.points*100)/100}));
  }
  async function tradedPlayers(){
   const [batches,metadata,matchups]=await Promise.all([transactionBatches,playerMetadata,allMatchups]);
   const seen=new Set<string>(),traded=new Map<string,{teamIds:Set<number>;count:number;firstWeek:number;firstWeekRecipients:Set<number>}>();
   for(const {w,rows} of batches){
    if(!Array.isArray(rows))throw new Error('Incomplete trade transactions');
    for(const tx of rows){
     if(tx.type!=='trade'||!['complete','completed'].includes(String(tx.status).toLowerCase())||seen.has(tx.transaction_id))continue;
     seen.add(tx.transaction_id);
     for(const [pid,to] of Object.entries(tx.adds??{})){
      if(!ids.has(to))continue;
      const from=tx.drops?.[pid],entry=traded.get(pid)??{teamIds:new Set<number>(),count:0,firstWeek:w,firstWeekRecipients:new Set<number>()};
      if(w===entry.firstWeek)entry.firstWeekRecipients.add(to);
      entry.teamIds.add(to);if(typeof from==='number'&&ids.has(from))entry.teamIds.add(from);
      entry.count++;traded.set(pid,entry);
     }
    }
   }
   const totals=new Map<string,{points:number;postTradePoints:number;lastRosterId:number|null}>();
   for(const [i,rows] of matchups.entries()){
    if(rows.length!==12||new Set(rows.map(r=>r.roster_id)).size!==12||rows.some(r=>!ids.has(r.roster_id)||!r.players_points))throw new Error('Incomplete rostered player scoring');
    const weekSeen=new Set<string>();
    for(const row of rows)for(const [pid,score] of Object.entries(row.players_points??{})){
     const trade=traded.get(pid);if(!trade)continue;
     if(!Number.isFinite(score))throw new Error('Invalid traded player scoring');
     if(weekSeen.has(pid))throw new Error('Duplicate traded player scoring in one week');
     weekSeen.add(pid);
     const prior=totals.get(pid)??{points:0,postTradePoints:0,lastRosterId:null};
     const week=i+1;
     // For the trade week, count points only if the receiving roster actually recorded them.
     const after=week>trade.firstWeek||(week===trade.firstWeek&&trade.firstWeekRecipients.has(row.roster_id));
     totals.set(pid,{points:prior.points+score,postTradePoints:prior.postTradePoints+(after?score:0),lastRosterId:row.roster_id});
    }
   }
   const out:NonNullable<ExtraData['tradedPlayers']>=[];
   for(const [pid,entry] of traded){
    const player=metadata[pid],total=totals.get(pid);
    if(!total)continue;
    if(!player)throw new Error('Missing traded player identity');
    if(!['QB','RB','WR','TE','K'].includes(String(player.position).toUpperCase()))continue;
    const name=[player.first_name,player.last_name].filter(Boolean).join(' ').trim();
    if(!name)throw new Error('Missing traded player name');
    out.push({id:pid,name,points:Math.round(total.points*100)/100,postTradePoints:Math.round(total.postTradePoints*100)/100,firstTradeWeek:entry.firstWeek,lastRosterId:total.lastRosterId,teamIds:[...entry.teamIds],tradeCount:entry.count});
   }
   return out.sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
  }
  async function playerMoments(){
    const [metadata,matchups]=await Promise.all([playerMetadata,allMatchups]);
    const bench:NonNullable<ExtraData['benchHighs']>=[],carry:NonNullable<ExtraData['carryJobs']>=[];
    for(let i=0;i<matchups.length;i++){
      const rows=matchups[i];if(rows.length!==12||new Set(rows.map(r=>r.roster_id)).size!==12)throw new Error('Incomplete player moments');
      for(const row of rows){
        if(!row.players_points||!Array.isArray(row.starters))throw new Error('Incomplete player scoring');
        const starters=new Set(row.starters),total=row.custom_points??row.points;
        for(const [pid,score] of Object.entries(row.players_points)){
          if(!Number.isFinite(score)||score<=0||!metadata[pid])continue;
          const name=[metadata[pid].first_name,metadata[pid].last_name].filter(Boolean).join(' ');if(!name)continue;
          const entry={id:pid,name,teamId:row.roster_id,week:i+1,points:score};
          if(!starters.has(pid)&&(row.players??[]).includes(pid))bench.push(entry);
          if(starters.has(pid)&&total>0)carry.push({...entry,share:score/total*100});
        }
      }
    }
    const topByTeam=<T extends {teamId:number}>(rows:T[],score:(x:T)=>number)=>teams.flatMap(t=>rows.filter(r=>r.teamId===t.rosterId).sort((a,b)=>score(b)-score(a)).slice(0,1));
    return {benchHighs:topByTeam(bench,x=>x.points),carryJobs:topByTeam(carry,x=>x.share)};
  }
  async function waiverReturns(){
    const [batches,metadata,matchups]=await Promise.all([transactionBatches,playerMetadata,allMatchups]);
    const seen=new Set<string>(),out:NonNullable<ExtraData['waiverReturns']>=[];
    for(const {w,rows} of batches)for(const tx of rows){
      if(tx.type!=='waiver'||!['complete','completed'].includes(String(tx.status).toLowerCase())||seen.has(tx.transaction_id))continue;
      seen.add(tx.transaction_id);const adds=Object.entries(tx.adds??{}),bid=Number(tx.settings?.waiver_bid??0);
      if(adds.length!==1||!Number.isFinite(bid)||bid<0)continue;
      const [pid,teamId]=adds[0],p=metadata[pid];if(!p||!ids.has(teamId))continue;
      let points=0;
      for(let i=w-1;i<matchups.length;i++){
        const row=matchups[i].find(r=>r.roster_id===teamId);
        if(!row||!(row.players??[]).includes(pid))break;
        if(row.starters?.includes(pid))points+=row.players_points?.[pid]??0;
      }
      const name=[p.first_name,p.last_name].filter(Boolean).join(' ');if(points>0&&name)out.push({id:pid,name,teamId,week:w,faab:bid,points:Math.round(points*100)/100});
    }
    return out;
  }
  async function history(){
   const data=await statsDataset;
   const years=data.seasons.filter(y=>Number(y)<Number(season));if(!years.length)return [];
   for(const y of years){const rows=data.seasonTeams.filter(t=>t.season===y);if(rows.length!==12||rows.some(t=>t.wins+t.losses+t.ties<13))throw new Error('Incomplete prior season '+y);}
   return data.seasonTeams.filter(t=>years.includes(t.season)).map(t=>({season:t.season,teamName:t.teamName,points:t.pointsFor,wins:t.wins,games:t.wins+t.losses+t.ties}));
  }
  async function awards(){
    const result=await getSeasonAwardsUsingLeagueScoring(season,id!,throughWeek,opts);
    if(result.throughWeek!==throughWeek||!result.mvp.length||!result.roy.length)throw new Error('Official award data unavailable');
    return {mvp:result.mvp,roy:result.roy};
  }
  async function luck(){
    const [data,referenceTeams]=await Promise.all([statsDataset,season===CURRENT_SEASON?Promise.resolve(teams):getTeamsData(getLeagueIdForSeason(CURRENT_SEASON)!,opts)]);
    if(referenceTeams.length!==12)throw new Error('Incomplete current reference records');
    const referenceThroughWeek=Math.min(14,...referenceTeams.map(t=>t.wins+t.losses+(t.ties??0)));
    const report=calculateHistoricalLuck(data.games,season,throughWeek,teams.length,{season:CURRENT_SEASON,throughWeek:referenceThroughWeek});
    return report.teams.map(t=>({teamId:t.rosterId,expected:t.combinedExpected,luck:t.combinedLuck}));
  }
  async function waiverClaims(){
    const [batches,metadata]=await Promise.all([transactionBatches,playerMetadata]);
    const seen=new Set<string>(),claims:NonNullable<ExtraData['waiverClaims']>=[];
    for(const {w,rows} of batches)for(const t of rows){
      if(t.type!=='waiver'||!['complete','completed'].includes(String(t.status).toLowerCase())||seen.has(t.transaction_id))continue;
      seen.add(t.transaction_id);
      const adds=Object.entries(t.adds??{}),bid=Number(t.settings?.waiver_bid??0);
      if(bid<=0)continue;
      // A multi-player transaction does not establish an individual player's bid.
      if(adds.length!==1||!Number.isFinite(bid))continue;
      const [pid,teamId]=adds[0],p=metadata[pid];
      if(!p||!ids.has(teamId))throw new Error('Unresolved paid waiver claim');
      const name=[p.first_name,p.last_name].filter(Boolean).join(' ').trim();
      if(!name)throw new Error('Unresolved waiver player name');
      claims.push({id:t.transaction_id,playerId:pid,name,teamId,week:w,faab:bid});
    }
    return claims;
  }
  async function tradeValues(){
    const [batches,values]=await Promise.all([transactionBatches,getTradeValues()]);
    const seen=new Set<string>(),items:NonNullable<ExtraData['tradeValues']>['items']=[];let eligible=0;
    for(const {w,rows} of batches)for(const t of rows){
      if(t.type!=='trade'||!['complete','completed'].includes(String(t.status).toLowerCase())||seen.has(t.transaction_id))continue;
      seen.add(t.transaction_id);eligible++;
      const playerIds=Object.keys(t.adds??{}),picks=t.draft_picks??[];
      const assets=[...playerIds.map(pid=>values[pid]),...picks.map(p=>values['PICK_'+p.season+'_'+p.round+'_MID'])];
      // Do not rank incomplete trades as if the missing assets were worth zero.
      if(!assets.length||assets.some(a=>!a||!Number.isFinite(a.value)))continue;
      const names=assets.map(a=>a.name);
      const value=assets.reduce((n,a)=>n+a.value,0);
      const tradeTeams=[...new Set(t.roster_ids)].filter(r=>ids.has(r));
      if(tradeTeams.length<2)continue;
      const sides=tradeTeams.map(teamId=>({teamId,assets:[...playerIds.filter(pid=>t.adds?.[pid]===teamId).map(pid=>values[pid].name),...picks.filter(p=>p.owner_id===teamId).map(p=>p.season+' Round '+p.round+' pick'),...(t.waiver_budget??[]).filter(b=>b.receiver===teamId).map(b=>b.amount+' FAAB')].map(n=>n.slice(0,100))}));
      items.push({id:t.transaction_id,week:w,teams:tradeTeams,value,assets:names.join(' / ').slice(0,175),sides});
    }
    return {valuedAt:new Date().toISOString(),eligible,items};
  }
  async function pregameProjections(){
   const normalize=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
   const byName=new Map(teams.map(t=>[normalize(t.teamName),t.rosterId]));
   const batches=await Promise.all(weeks.map(async week=>{
     const schedule=await loadScheduleWeek(season,week);
     if(!schedule.seasonValidated||!schedule.earliestKickoff)return [];
     const rows=await loadPregameTeamTotals(Number(season),week,schedule.earliestKickoff);
     return rows.flatMap(row=>{const teamId=byName.get(normalize(row.team));return teamId===undefined?[]:[{week,teamId,points:row.points}];});
   }));
   const rows=batches.flat();
   // Never combine incomplete archives with a different definition of underdog.
   return new Set(rows.map(r=>r.week+':'+r.teamId)).size===weeks.length*teams.length&&rows.length===weeks.length*teams.length?rows:[];
  }
  const [tx,pl,hi,aw,lu,wa,tr,pm,wr,ph,tp,pg]=await Promise.allSettled([transactions(),players(),history(),awards(),luck(),waiverClaims(),tradeValues(),playerMoments(),waiverReturns(),statsDataset.then(d=>{const prior=d.games.filter(g=>g.gameType==='regular'&&g.season<season);return prior.length?Math.max(...prior.flatMap(g=>[g.scoreA,g.scoreB])):undefined;}),tradedPlayers(),pregameProjections()]);
  extra.pregameProjections=pg.status==='fulfilled'?pg.value:[];
  if(tp.status==='fulfilled')extra.tradedPlayers=tp.value;else warnings.push('Traded-player scoring unavailable; retry additional data.');
  if(pm.status==='fulfilled')Object.assign(extra,pm.value);else warnings.push('Player moment data unavailable.');
  if(wr.status==='fulfilled')extra.waiverReturns=wr.value;else warnings.push('Waiver returns unavailable.');
  if(ph.status==='fulfilled')extra.priorTeamHigh=ph.value;
  if(aw.status==='fulfilled')extra.awards=aw.value;else warnings.push('Official MVP/ROY data unavailable.');
  if(lu.status==='fulfilled')extra.luck=lu.value;else warnings.push('Combined historical and all-play luck unavailable.');
  if(wa.status==='fulfilled')extra.waiverClaims=wa.value;else warnings.push('Paid waiver claim details unavailable.');
  if(tr.status==='fulfilled')extra.tradeValues=tr.value;else warnings.push('Trade Analyzer valuations unavailable.');
  if(tx.status==='fulfilled')extra.transactions=tx.value;else {console.warn('[wrapped] transactions',tx.reason);warnings.push('Transactions incomplete; transaction templates are disabled. Retry additional data.');}
  if(pl.status==='fulfilled')extra.players=pl.value;else {console.warn('[wrapped] players',pl.reason);warnings.push('Starter scoring or player identities incomplete; MVP, ROY and player records are disabled. Retry additional data.');}
  if(hi.status==='fulfilled')extra.historical=hi.value;else {console.warn('[wrapped] history',hi.reason);warnings.push('Historical statistics unavailable; historical comparisons are disabled.');}
  return reply(extra);
 }catch(e){console.error('[wrapped] extra data',e);return reply({error:'Additional statistics could not be loaded'},503);}
}
