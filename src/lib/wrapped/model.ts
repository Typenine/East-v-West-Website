export type Brand = { name: string; logo: string; primary: string; secondary: string; accent?: string };
export type Team = { id: number; brand: Brand; wins: number; losses: number; ties: number; points: number; against: number; high: number; highWeek: number };
export type Match = { week: number; a: number; b: number; scoreA: number; scoreB: number };
export type Snapshot = { version: 1; season: string; throughWeek: number; regularWeeks: number; capturedAt: string; league: Brand; teams: Team[]; matches: Match[] };
export type Scene = { id: string; type: 'intro'|'stat'|'ranking'|'match'|'outro'; title: string; caption: string; seconds: number; value?: string; rows?: { brand: Brand; label: string; value: number }[]; brand?: Brand; opponent?: Brand };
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
