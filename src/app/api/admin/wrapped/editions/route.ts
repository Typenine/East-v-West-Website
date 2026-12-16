import { cookies } from 'next/headers';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON,getLeagueIdForSeason } from '@/lib/constants/league';
import { getTeamsData,getLeague } from '@/lib/utils/sleeper-api';
import { editionKey,validateEdition,hasTransactionCutoff,TRANSACTION_METRICS,type Brand,type Edition,type SavedEdition } from '@/lib/wrapped/model';
import { loadDraft,saveDraft,setPublished } from '@/lib/wrapped/store';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const allowed=async()=>isAdminCookieValue((await cookies()).get('evw_admin')?.value);
const valid=(season:string,key:string)=>/^20\d{2}$/.test(season)&&!!getLeagueIdForSeason(season)&&(key==='league'||/^(?:[1-9]|1[0-2])$/.test(key));
const summary=(saved:SavedEdition|null)=>saved?{...saved,history:saved.history.map(({revision,updatedAt})=>({revision,updatedAt}))}:null;
function params(req:Request){const p=new URL(req.url).searchParams;return {season:p.get('season')??'',key:p.get('edition')??'league'};}
async function frozenLogos(e:Edition):Promise<Record<string,string>>{
 const logos=new Set<string>();
 const add=(b?:Brand)=>{if(b)logos.add(b.logo);};add(e.snapshot.league);
 for(const t of e.snapshot.teams)add(t.brand);
 for(const s of e.scenes){add(s.brand);add(s.opponent);s.rows?.forEach(r=>add(r.brand));s.race?.forEach(r=>add(r.brand));s.tradeSides?.forEach(r=>add(r.brand));s.tradeCards?.forEach(card=>card.sides.forEach(side=>add(side.brand)));}
 const result:Record<string,string>={};
 await Promise.all([...logos].map(async logo=>{
  const decoded=decodeURIComponent(logo);
  if(!decoded.startsWith('/assets/teams/East v West Logos/')||decoded.includes('..')||/[?#\\]/.test(decoded))throw new Error('Invalid logo asset');
  const url=new URL(logo,'https://east-v-west-website.vercel.app');
  if(url.origin!=='https://east-v-west-website.vercel.app')throw new Error('Invalid logo origin');
  const r=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Error('Logo unavailable: '+decoded.split('/').pop());
  const mime=r.headers.get('content-type')?.split(';')[0];
  if(!mime||!['image/png','image/jpeg','image/webp'].includes(mime))throw new Error('Unsupported logo format');
  const bytes=await r.arrayBuffer();if(bytes.byteLength>3000000)throw new Error('Logo exceeds 3 MB');
  result[logo]='data:'+mime+';base64,'+Buffer.from(bytes).toString('base64');
 }));
 return result;
}
export async function GET(req:Request){
 if(!await allowed())return reply({error:'Not found'},404);
 const {season,key}=params(req);if(!valid(season,key))return reply({error:'Invalid season or edition'},400);
 try{const saved=await loadDraft(season,key);const version=new URL(req.url).searchParams.get('version');if(version!==null){const old=saved?.history.find(h=>h.revision===Number(version));return old?reply({edition:old.edition}):reply({error:'Version not found'},404);}return reply({saved:summary(saved)});}catch(e){console.error('[wrapped] load draft',e);return reply({error:'Server draft storage unavailable'},503);}
}
export async function POST(req:Request){
 if(!await allowed())return reply({error:'Not found'},404);
 const {season,key}=params(req);if(!valid(season,key))return reply({error:'Invalid season or edition'},400);
 let body:{action?:string;revision?:number;edition?:unknown};
 try{body=await req.json();}catch{return reply({error:'Invalid JSON'},400);}
 if(!Number.isInteger(body.revision)||Number(body.revision)<0)return reply({error:'Invalid revision'},400);
 const revision=Number(body.revision);
 try{
   if(body.action==='save'){
     let e:Edition;try{e=validateEdition(body.edition);}catch(err){return reply({error:err instanceof Error?err.message:'Invalid edition'},400);}
     if(e.snapshot.season!==season||editionKey(e.teamId)!==key)return reply({error:'Edition does not match destination'},400);
     const saved=await saveDraft(season,key,e,revision);
     return saved?reply({saved:summary(saved)}):reply({error:'Draft changed in another tab. Reload the saved edition before editing.'},409);
   }
   if(body.action==='publish'||body.action==='unpublish'){
     const saved=await loadDraft(season,key);
     if(!saved||saved.revision!==revision)return reply({error:'Save the latest draft before publishing'},409);
     if(body.action==='unpublish')return await setPublished(season,key,revision,null)?reply({publishedAt:null}):reply({error:'Draft changed'},409);
     const e=validateEdition(saved.edition);
     if(e.scenes.some(x=>TRANSACTION_METRICS.some(id=>id===(x.metric??x.id)))&&!hasTransactionCutoff(e.snapshot))return reply({error:'Load additional data to verify the regular-season transaction cutoff before publishing.'},409);
     const leagueId=getLeagueIdForSeason(season)!;
     const [league,teams]=await Promise.all([getLeague(leagueId),getTeamsData(leagueId,{forceFresh:true,timeoutMs:8000,retries:1})]);
     const settings=(league?.settings??{}) as {playoff_week_start?:number;playoff_start_week?:number};
     const cutoff=Number(settings.playoff_week_start??settings.playoff_start_week??15)-1;
     const finalized=season!==CURRENT_SEASON||teams.length===12&&teams.every(t=>t.wins+t.losses+(t.ties??0)>=cutoff);
     if(!finalized||e.snapshot.throughWeek!==cutoff||e.snapshot.regularWeeks!==cutoff)return reply({error:'Only a completed regular-season snapshot can be published. Refresh the season data first.'},409);
     const logos=await frozenLogos(e);
     const publishedAt=new Date().toISOString();
     const pub={edition:e,logos,publishedAt,revision};
     return await setPublished(season,key,revision,pub)?reply({publishedAt}):reply({error:'Draft changed while publishing'},409);
   }
   return reply({error:'Unknown action'},400);
 }catch(e){console.error('[wrapped] edition write',e);return reply({error:'Unable to complete request. Draft storage or publication assets are unavailable.'},503);}
}
