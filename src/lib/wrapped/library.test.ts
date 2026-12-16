import {describe,it,expect} from 'vitest';
import {buildTemplate,generateEdition,TEMPLATES,upgradeSeasonScenes,addStoryAwards,addSeasonRecord} from './library';
import {summarizeTeams,validateEdition,completedBeforeCutoff,hasTransactionCutoff,type Snapshot,type Brand,type Match} from './model';
const brand=(n:number):Brand=>({name:'Team '+n,logo:'/assets/teams/team'+n+'.png',primary:'#123456',secondary:'#654321'});
const ids=Array.from({length:12},(_,i)=>({id:i+1,brand:brand(i+1)}));
const matches:Match[]=Array.from({length:12},(_,i)=>({week:i<6?1:2,a:(i%6)*2+1,b:(i%6)*2+2,scoreA:100+i,scoreB:99+i}));
const snapshot:Snapshot={version:1,season:'2026',throughWeek:2,regularWeeks:14,capturedAt:'2026-12-11',league:brand(0),teams:summarizeTeams(ids,matches),matches};
describe('Expanded Wrapped data and templates',()=>{
 it('builds distinct league and team editions without shared edits',()=>{
   const league=generateEdition(snapshot),team=generateEdition(snapshot,1);
   expect(league[0].brand).toEqual(snapshot.league);expect(team[0].brand).toEqual(brand(1));
   expect(league.find(x=>x.id==='seasonvolume')?.series?.[0].value).toBe(12);expect(league.some(x=>x.id==='games'||x.id==='points')).toBe(false);expect(team.find(x=>x.id==='record')?.value).toBe('2–0');
   team[0].title='Changed';expect(league[0].title).toBe('2026 WRAPPED');
 });
 it('uses real weekly scores and all-play expectations',()=>{
   expect(buildTemplate('journey',snapshot,1)?.rows?.[0].heading).toBe('Week 1 standing');
   expect(buildTemplate('close',snapshot)?.value).toBe('1.00');
   const expected=buildTemplate('allplay',snapshot,12);expect(expected?.rows?.length).toBe(5);
   expect(buildTemplate('podium',snapshot)?.rows?.length).toBe(3);
 });
 it('never substitutes unavailable data with fabricated values',()=>{
   for(const id of ['player','trades','faab','history','draft','bigtrades','expensivewaivers','luckiest','unluckiest'])expect(buildTemplate(id,snapshot)).toBeNull();
   expect(TEMPLATES.length).toBe(58);
 });
 it('validates server editions and rejects duplicate scenes and invalid data',()=>{
   const edition={snapshot,scenes:generateEdition(snapshot)};
   expect(validateEdition(edition)).toBe(edition);
   expect(()=>validateEdition({...edition,teamId:100})).toThrow();
   expect(()=>validateEdition({...edition,scenes:[edition.scenes[0],edition.scenes[0]]})).toThrow();
   expect(()=>validateEdition({...edition,snapshot:{...snapshot,matches:matches.slice(1)}})).toThrow();
 });
});

describe('Story-driven templates',()=>{
 it('uses actual matchup outcomes for heartbreak and robbery',()=>{
   const heartbreak=buildTemplate('heartbreaker',snapshot)!;
   expect(Number(heartbreak.value)).toBe(Math.max(...matches.map(m=>Math.min(m.scoreA,m.scoreB))));
   expect(buildTemplate('robbery',snapshot)?.value).toBe('100.00');
 });
 it('tracks weekly rank positions without changing saved scores',()=>{
   const race=buildTemplate('standingsrace',snapshot)!;
   expect(race.race).toHaveLength(5);
   expect(race.race?.every(r=>r.values.length===2&&r.values.every(n=>n>=1&&n<=12))).toBe(true);
 });
});

it('limits biggest trades to the three highest valuations without changing waiver rankings',()=>{
 const data={...snapshot,extra:{tradeValues:{valuedAt:'2026-12-15',eligible:5,items:[100,500,300,400,200].map((value,i)=>({id:String(i),week:1,teams:[1,2],value,assets:'Player '+i}))},waiverClaims:[1,2,3,4,5].map(i=>({id:String(i),playerId:String(i),name:'Player '+i,teamId:1,week:1,faab:i}))}};
 expect(buildTemplate('bigtrades',data)?.rows?.map(r=>r.value)).toEqual([500,400,300]);
 expect(buildTemplate('bigtrades',data,1)?.rows?.length).toBe(3);
 expect(buildTemplate('expensivewaivers',data)?.rows?.length).toBe(5);
});

it('preserves exact received assets, ranked order and multi-team deals on a single top-trades slide',()=>{
 const tradeValues={valuedAt:'2026-12-15',eligible:4,items:[{id:'a',week:1,teams:[1,2],value:100,assets:'A',sides:[{teamId:1,assets:['A']},{teamId:2,assets:['2027 Round 1 pick']}]},{id:'b',week:2,teams:[3,4,5],value:400,assets:'B',sides:[{teamId:3,assets:['B']},{teamId:4,assets:['10 FAAB']},{teamId:5,assets:['2028 Round 2 pick']}]},{id:'c',week:1,teams:[1,3],value:300,assets:'C',sides:[{teamId:3,assets:['C']},{teamId:1,assets:['D']}]},{id:'d',week:2,teams:[2,4],value:200,assets:'E'}]};
 const data:Snapshot={...snapshot,extra:{tradeValues}};const scene=buildTemplate('bigtrades',data)!;
 expect(scene.tradeCards?.map(c=>c.id)).toEqual(['b','c','d']);expect(scene.tradeCards?.[0].sides.map(s=>s.assets)).toEqual([['B'],['10 FAAB'],['2028 Round 2 pick']]);expect(scene.tradeCards?.[1].sides.map(s=>s.assets)).toEqual([['D'],['C']]);expect(scene.tradeCards?.[2].sides.every(s=>s.assets===null)).toBe(true);
 expect(validateEdition({snapshot:data,scenes:[scene]}).scenes).toHaveLength(1);
});

it('keeps weekly high counts without duplicate ranks and combines the existing season totals',()=>{
 const weekly=buildTemplate('weekly',snapshot)!;expect(weekly.rows?.every(r=>r.label==='')).toBe(true);
 const prior=[buildTemplate('intro',snapshot)!,buildTemplate('games',snapshot)!,buildTemplate('points',snapshot)!,buildTemplate('outro',snapshot)!];
 const updated=upgradeSeasonScenes(prior,snapshot);
 expect(updated.map(x=>x.metric)).toEqual(['intro','seasonvolume','outro']);
 expect(updated[1].series).toEqual([{label:'Games played',value:12},{label:'Points scored',value:snapshot.teams.reduce((n,x)=>n+x.points,0)}]);
 expect(upgradeSeasonScenes(updated,snapshot)).toEqual(updated);
});
it('ranks traded players by full-season scoring and hides duplicate after-trade totals',()=>{
 const p={id:'123',name:'Top Player',points:300,postTradePoints:120,firstTradeWeek:7,teamIds:[1,2],lastRosterId:2,tradeCount:1};
 const s:Snapshot={...snapshot,extra:{tradedPlayers:[p,{...p,id:'456',name:'Other Player',points:200,postTradePoints:200}]}};
 const award=buildTemplate('tradedplayer',s)!;expect(award.value).toBe('300.00');expect(award.series).toEqual([{label:'After trade',value:120}]);
 expect(buildTemplate('tradedplayer',{...s,extra:{tradedPlayers:[{...p,postTradePoints:300}]}})?.series).toBeUndefined();
 expect(buildTemplate('tradedplayer',s,3)).toBeNull();
 expect(upgradeSeasonScenes([buildTemplate('outro',s)!],s,undefined,true).map(x=>x.metric)).toEqual(['tradedplayer','outro']);
});

it('calculates silver, median, close games, cumulative head-to-head points and streaks',()=>{
 const silver=buildTemplate('silver',snapshot)!;expect(silver.rows?.some(r=>r.brand.name==='Team 12'&&r.value===2)).toBe(true);expect(silver.rows?.[0].value).toBe(2);
 const median=buildTemplate('median',snapshot)!;expect(median.rows?.[0].value).toBe(2);
 const cardiac=buildTemplate('cardiac',snapshot)!;expect(cardiac.rows?.[0].value).toBe(2);
 const villain=buildTemplate('villain',snapshot)!;expect(villain.brand?.name).toBe('Team 11');expect(villain.value).toBe('216.00');
 const streak=buildTemplate('streaks',snapshot)!;expect(streak.rows?.map(x=>x.display)).toEqual(['2 W','2 L']);
 expect(buildTemplate('consistency',snapshot)?.rows?.[0].value).toBe(3);
});
it('requires a genuine pregame underdog and never fills missing projections with hindsight',()=>{
 const projections=Array.from({length:2},(_,i)=>ids.map(t=>({week:i+1,teamId:t.id,points:t.id%2===1?90:100}))).flat();
 const data:Snapshot={...snapshot,extra:{pregameProjections:projections}};const upset=buildTemplate('upset',data)!;
 expect(upset.value).toBe('+1.00');expect(upset.note).toContain('Pregame projection:');
 expect(buildTemplate('upset',snapshot)).toBeNull();
 expect(buildTemplate('upset',{...snapshot,extra:{pregameProjections:projections.slice(1)}})).toBeNull();
});
it('adds story slides once and reuses the carry job and consistency metrics',()=>{
 const data:Snapshot={...snapshot,extra:{players:[{id:'123',name:'Player A',teamId:1,points:40,high:40,week:1,starts:1,rookie:false,drafted:false}]}};
 const old=[buildTemplate('consistency',data)!,buildTemplate('outro',data)!];
 const updated=addStoryAwards(old,data);expect(updated.filter(x=>x.metric==='consistency')).toHaveLength(1);expect(updated.find(x=>x.metric==='carryjob')?.title).toBe('THE ONE-MAN ARMY');expect(updated.at(-1)?.metric).toBe('outro');expect(addStoryAwards(updated,data)).toEqual(updated);expect(validateEdition({snapshot:data,scenes:updated}).scenes).toEqual(updated);
});

it('ranks One-Man Army using season totals, not a single week or another franchise’s points',()=>{
 const base={high:60,week:1,starts:2,rookie:false,drafted:false};
 const data:Snapshot={...snapshot,extra:{players:[{...base,id:'123',name:'Season leader',teamId:1,points:100},{...base,id:'456',name:'Single-week leader',teamId:2,points:80},{...base,id:'123',name:'Season leader',teamId:3,points:10}],carryJobs:[{id:'456',name:'Single-week leader',teamId:2,week:1,points:80,share:80}]}};
 const award=buildTemplate('carryjob',data)!;expect(award.playerId).toBe('123');expect(award.brand?.name).toBe('Team 1');expect(award.value).toBe((100/206*100).toFixed(1)+'%');expect(award.note).toContain('100.00 of 206.00 team points');
 expect(buildTemplate('carryjob',data,3)?.value).toBe((10/208*100).toFixed(1)+'%');
 expect(buildTemplate('carryjob',{...snapshot,extra:{carryJobs:data.extra!.carryJobs}})).toBeNull();
});

it('celebrates only a verified new regular-season scoring record',()=>{
 const historical=['2023','2024','2025'].flatMap(season=>ids.map(t=>({season,teamName:t.brand.name,points:t.id===12&&season==='2025'?1986.46:1500+t.id,games:14,wins:7})));
 const data:Snapshot={...snapshot,regularWeeks:2,teams:snapshot.teams.map(t=>({...t,points:t.id===1?2037.30:t.id===2?1994.90:1400})),extra:{historical}};
 const record=buildTemplate('seasonrecord',data)!;expect(record.brand?.name).toBe('Team 1');expect(record.value).toBe('2,037.30');expect(record.note).toContain('Team 12 (2025)');expect(record.note).toContain('50.84');expect(record.record).toBe(true);
 expect(buildTemplate('seasonrecord',data,2)).toBeNull();expect(buildTemplate('seasonrecord',{...data,regularWeeks:14})).toBeNull();expect(buildTemplate('seasonrecord',{...data,extra:{historical:historical.slice(1)}})).toBeNull();
 const scenes=[buildTemplate('intro',data)!,buildTemplate('leader',data)!,buildTemplate('outro',data)!];const next=addSeasonRecord(scenes,data);expect(next.map(x=>x.metric)).toEqual(['intro','leader','seasonrecord','outro']);expect(addSeasonRecord(next,data)).toEqual(next);
});

it('excludes postseason transactions even when Sleeper still reports week fourteen',()=>{
 const cutoff=Date.parse('2026-12-15T06:00:00Z');
 const before=Date.parse('2026-12-09T14:18:04.810Z');
 const tucker=Date.parse('2026-12-15T20:04:48.836Z');
 const williams=Date.parse('2026-12-16T04:28:57.730Z');
 expect(completedBeforeCutoff({created:before,status_updated:before},cutoff)).toBe(true);
 expect(completedBeforeCutoff({created:tucker,status_updated:tucker},cutoff)).toBe(false);
 expect(completedBeforeCutoff({created:williams,status_updated:williams},cutoff)).toBe(false);
 expect(completedBeforeCutoff({created:before,status_updated:cutoff},cutoff)).toBe(false);
 expect(hasTransactionCutoff({...snapshot,extra:{schemaVersion:5}})).toBe(false);
});
