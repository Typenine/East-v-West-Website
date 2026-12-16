export type Brand = { name: string; logo: string; primary: string; secondary: string; accent?: string };
export type Team = { id: number; brand: Brand; wins: number; losses: number; ties: number; points: number; against: number; high: number; highWeek: number };
export type Match = { week: number; a: number; b: number; scoreA: number; scoreB: number };
export type Snapshot = { version: 1; season: string; throughWeek: number; regularWeeks: number; capturedAt: string; league: Brand; teams: Team[]; matches: Match[]; extra?: ExtraData };
export type TradeCard = { id:string; rank:number; week:number; value:number; sides:{brand:Brand;assets:string[]|null}[] };
export type Scene = { id: string; type: 'intro'|'stat'|'ranking'|'match'|'outro'; title: string; caption: string; seconds: number; value?: string; rows?: { brand: Brand; label: string; value: number; heading?:string; detail?:string; display?:string }[]; brand?: Brand; opponent?: Brand; layout?: Layout; animation?: 'pop'|'slide'|'fade'|'count'; transition?: 'slide'|'fade'|'zoom'; series?: {label:string;value:number}[]; note?: string; metric?: string; color?: string; playerId?:string; record?:boolean; race?:{brand:Brand;values:number[]}[]; tradeSides?:{brand:Brand;assets:string[]}[]; tradeCards?:TradeCard[] };
export const points = (n: number) => n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export function summarizeTeams(brands: {id:number;brand:Brand}[], matches: Match[]): Team[] {
  const result = brands.map(b => ({...b,wins:0,losses:0,ties:0,points:0,against:0,high:-Infinity,highWeek:0}));
  const byId = new Map(result.map(t => [t.id,t]));
  for (const m of matches) {
    const a = byId.get(m.a), b = byId.get(m.b);
    if (!a || !b || a===b || !Number.isFinite(m.scoreA) || !Number.isFinite(m.scoreB)) throw new Error('Invalid matchup');
    for (const [team, score, against] of [[a,m.scoreA,m.scoreB],[b,m.scoreB,m.scoreA]] as const) {
      team.points += score; team.against += against;
      if(score>against) team.wins++; else if(score<against) team.losses++; else team.ties++;
      if(score>team.high){team.high=score;team.highWeek=m.week;}
    }
  }
  return result.map(t=>({...t,points:Math.round(t.points*100)/100,against:Math.round(t.against*100)/100,high:Number.isFinite(t.high)?t.high:0}));
}
export function validateWeeks(matches: Match[], ids: number[], throughWeek: number) {
  if(ids.length!==12 || new Set(ids).size!==12 || throughWeek<1 || !Number.isInteger(throughWeek)) throw new Error('Incomplete league roster or schedule');
  const allowed = new Set(ids);
  if(matches.some(m=>!Number.isInteger(m.week)||m.week<1||m.week>throughWeek||!allowed.has(m.a)||!allowed.has(m.b)||m.a===m.b||!Number.isFinite(m.scoreA)||!Number.isFinite(m.scoreB))) throw new Error('Invalid regular-season game');
  for(let w=1;w<=throughWeek;w++){
    const seen=new Set<number>();
    for(const m of matches.filter(m=>m.week===w)){if(seen.has(m.a)||seen.has(m.b))throw new Error('Duplicate matchup in week '+w);seen.add(m.a);seen.add(m.b);}
    if(seen.size!==ids.length)throw new Error('Incomplete week '+w);
  }
}
export function createScenes(s: Snapshot, teamId?: number): Scene[] {
  const team=s.teams.find(t=>t.id===teamId), brand=team?.brand??s.league;
  const sorted=[...s.teams].sort((a,b)=>b.points-a.points||a.brand.name.localeCompare(b.brand.name));
  const scoring=sorted[0];
  const games=s.matches.filter(m=>!team||m.a===team.id||m.b===team.id);
  const closest=[...games].sort((a,b)=>Math.abs(a.scoreA-a.scoreB)-Math.abs(b.scoreA-b.scoreB)||a.week-b.week)[0];
  const a=s.teams.find(t=>t.id===closest?.a), b=s.teams.find(t=>t.id===closest?.b);
  const scenes:Scene[]=[
    {id:'intro',type:'intro',title:s.season+' WRAPPED',caption:team?team.brand.name:'East v. West • Regular season',seconds:5,brand},
    team?{id:'record',type:'stat',title:'YOUR RECORD',value:team.wins+'–'+team.losses+(team.ties?'–'+team.ties:''),caption:'Through week '+s.throughWeek,seconds:6,brand}:
    {id:'games',type:'stat',title:'THE REGULAR SEASON',value:String(s.matches.length),caption:'Matchups across '+s.teams.length+' franchises',seconds:6,brand},
    team?{id:'points',type:'stat',title:'POINTS ON THE BOARD',value:points(team.points),caption:'Total regular-season points',seconds:6,brand}:
    {id:'points',type:'stat',title:'POINTS ON THE BOARD',value:points(s.teams.reduce((n,t)=>n+t.points,0)),caption:'Total points scored across the league',seconds:6,brand},
    team?{id:'high',type:'stat',title:'YOUR BIGGEST WEEK',value:points(team.high),caption:'Week '+team.highWeek,seconds:6,brand}:
    {id:'leader',type:'stat',title:'SCORING LEADER',value:points(scoring.points),caption:scoring.brand.name,seconds:6,brand:scoring.brand},
    {id:'ranking',type:'ranking',title:team?'WHERE YOU STACK UP':'THE SCORING RACE',caption:team?'Your scoring rank: #'+(sorted.findIndex(t=>t.id===team.id)+1):'Top five in points scored',seconds:9,brand,rows:(team&&!sorted.slice(0,5).some(t=>t.id===team.id)?[...sorted.slice(0,4),team]:sorted.slice(0,5)).map(t=>({brand:t.brand,label:'#'+(sorted.findIndex(x=>x.id===t.id)+1),value:t.points}))},
    ...(closest&&a&&b?[{id:'close',type:'match' as const,title:'DOWN TO THE WIRE',value:points(Math.abs(closest.scoreA-closest.scoreB)),caption:'Week '+closest.week+' • '+points(closest.scoreA)+' / '+points(closest.scoreB)+' points',seconds:8,brand:a.brand,opponent:b.brand}]:[]),
    {id:'outro',type:'outro',title:'THAT’S A WRAP',caption:'East v. West • '+s.season,seconds:5,brand}
  ];
  return scenes;
}

export type Layout = 'cover'|'number'|'bars'|'duel'|'line'|'columns'|'award'|'podium'|'grid'|'timeline'|'ring'|'split'|'quote'|'record'|'closing';
export type ExtraData = {
  schemaVersion?: 2|3|4|5|6;
  transactionCutoff?:string;
  pregameProjections?: {week:number;teamId:number;points:number}[];
  tradedPlayers?: {id:string;name:string;points:number;postTradePoints:number;firstTradeWeek:number;teamIds:number[];lastRosterId:number|null;tradeCount:number}[];
  benchHighs?:{id:string;name:string;teamId:number;week:number;points:number}[];
  carryJobs?:{id:string;name:string;teamId:number;week:number;points:number;share:number}[];
  priorTeamHigh?:number;
  waiverReturns?:{id:string;name:string;teamId:number;week:number;faab:number;points:number}[];
  awards?: {mvp:{playerId:string;name:string;points:number;rosterId:number|null}[];roy:{playerId:string;name:string;points:number;rosterId:number|null}[]};
  luck?: {teamId:number;expected:number;luck:number}[];
  tradeValues?: {valuedAt:string;eligible:number;items:{id:string;week:number;teams:number[];value:number;assets:string;sides?:{teamId:number;assets:string[]}[]}[]};
  waiverClaims?: {id:string;playerId:string;name:string;teamId:number;week:number;faab:number}[];
  transactions?: {id:string;week:number;type:'trade'|'waiver'|'free_agent';teams:number[];faab:number}[];
  players?: {id:string;name:string;teamId:number;points:number;high:number;week:number;starts:number;rookie:boolean;drafted:boolean;draftSlot?:number}[];
  historical?: {season:string;teamName:string;points:number;wins:number;games:number}[];
  warnings?: string[];
};
export type Edition = { snapshot:Snapshot; teamId?:number; scenes:Scene[]; music?:boolean; sound?:boolean; storyAwardsVersion?:1; seasonRecordVersion?:1 };
export type SavedEdition = { revision:number; updatedAt:string; edition:Edition; history:{revision:number;updatedAt:string;edition:Edition}[]; publishedAt:string|null };
export const editionKey=(teamId?:number)=>teamId===undefined?'league':String(teamId);
export function validateEdition(value:unknown): Edition {
  if(!value||typeof value!=='object')throw new Error('Invalid edition');
  const d=value as Edition;const s=d.snapshot;
  if(!s||s.version!==1||!/^20\d{2}$/.test(s.season)||!Array.isArray(s.teams)||!Array.isArray(s.matches)||!Number.isInteger(s.regularWeeks)||s.regularWeeks>17||s.throughWeek>s.regularWeeks)throw new Error('Invalid snapshot');
  validateWeeks(s.matches,s.teams.map(t=>t.id),s.throughWeek);
  if(d.teamId!==undefined&&!s.teams.some(t=>t.id===d.teamId))throw new Error('Unknown franchise');
  const brands=[s.league,...s.teams.map(t=>t.brand)];
  const validBrand=(b:Brand)=>!!b&&typeof b.name==='string'&&typeof b.logo==='string'&&b.logo.startsWith('/assets/teams/')&&!b.logo.includes('..')&&/^#[0-9a-f]{6}$/i.test(b.primary)&&/^#[0-9a-f]{6}$/i.test(b.secondary)&&(!b.accent||/^#[0-9a-f]{6}$/i.test(b.accent));
  if(brands.some(b=>!validBrand(b)))throw new Error('Invalid team branding');
  if(!Array.isArray(d.scenes)||!d.scenes.length||d.scenes.length>60||new Set(d.scenes.map(x=>x.id)).size!==d.scenes.length)throw new Error('Use 1–60 unique scenes');
  const allowedBrand=(b:Brand)=>validBrand(b)&&brands.some(x=>x.logo===b.logo&&x.name===b.name);
  for(const x of d.scenes){
    if(typeof x.id!=='string'||x.id.length>100||!['intro','stat','ranking','match','outro'].includes(x.type)||typeof x.title!=='string'||x.title.length>100||typeof x.caption!=='string'||x.caption.length>300||!Number.isFinite(x.seconds)||x.seconds<3||x.seconds>30)throw new Error('Invalid scene settings');
    if(x.value!==undefined&&(typeof x.value!=='string'||x.value.length>100))throw new Error('Invalid scene value');
    if((x.brand&&!allowedBrand(x.brand))||(x.opponent&&!allowedBrand(x.opponent)))throw new Error('Invalid scene branding');
    if(x.rows&&(!Array.isArray(x.rows)||x.rows.length>12||x.rows.some(r=>!allowedBrand(r.brand)||typeof r.label!=='string'||r.label.length>100||!Number.isFinite(r.value)||[r.heading,r.detail,r.display].some(v=>v!==undefined&&(typeof v!=='string'||v.length>180)))))throw new Error('Invalid ranking');
    if(x.series&&(!Array.isArray(x.series)||x.series.length>24||x.series.some(r=>typeof r.label!=='string'||r.label.length>100||!Number.isFinite(r.value))))throw new Error('Invalid chart');
    if(x.playerId!==undefined&&!/^\d{1,12}$/.test(x.playerId))throw new Error('Invalid player headshot');
    if(x.race&&(!Array.isArray(x.race)||x.race.length>12||x.race.some(r=>!allowedBrand(r.brand)||!Array.isArray(r.values)||r.values.length>17||r.values.some(v=>!Number.isInteger(v)||v<1||v>12))))throw new Error('Invalid standings race');
    if(x.tradeSides&&(!Array.isArray(x.tradeSides)||x.tradeSides.length!==2||x.tradeSides.some(r=>!allowedBrand(r.brand)||!Array.isArray(r.assets)||r.assets.length>12||r.assets.some(a=>typeof a!=='string'||a.length>100))))throw new Error('Invalid trade graphic');
    if(x.tradeCards!==undefined&&(!Array.isArray(x.tradeCards)||x.tradeCards.length<1||x.tradeCards.length>3||x.tradeCards.some((card,i)=>!card||typeof card.id!=='string'||card.id.length>100||card.rank!==i+1||!Number.isInteger(card.week)||card.week<1||card.week>s.throughWeek||!Number.isFinite(card.value)||card.value<0||!Array.isArray(card.sides)||card.sides.length<2||card.sides.length>12||new Set(card.sides.map(side=>side.brand?.logo)).size!==card.sides.length||card.sides.some(side=>!allowedBrand(side.brand)||(side.assets!==null&&(!Array.isArray(side.assets)||side.assets.length>100||side.assets.some(a=>typeof a!=='string'||a.length>100)))))))throw new Error('Invalid top trade cards');
    if(x.color&&!/^#[0-9a-f]{6}$/i.test(x.color))throw new Error('Invalid color');
  }
  if(JSON.stringify(d).length>700000)throw new Error('Edition is too large');
  return d;
}

// Every transaction-derived slide must come from a verified, date-bounded dataset.
export const TRANSACTION_METRICS=['trades','waivers','faab','bigtrades','expensivewaivers','waiversteal','tradedplayer','tradefeature','tradefrenzy','quiet'] as const;
export function hasTransactionCutoff(s:Snapshot):boolean{
 const extra=s.extra;
 return !!extra&&extra.schemaVersion===6&&typeof extra.transactionCutoff==='string'&&Number.isFinite(Date.parse(extra.transactionCutoff))&&Array.isArray(extra.transactions)&&Array.isArray(extra.waiverClaims)&&Array.isArray(extra.waiverReturns)&&Array.isArray(extra.tradedPlayers)&&!!extra.tradeValues;
}
export function completedBeforeCutoff(tx:{created:number;status_updated:number},cutoff:number):boolean{
 if(!Number.isFinite(tx.created)||tx.created<=0||!Number.isFinite(cutoff))throw new Error('Missing transaction date');
 const completed=Number.isFinite(tx.status_updated)&&tx.status_updated>0?Math.max(tx.created,tx.status_updated):tx.created;
 return completed<cutoff;
}
