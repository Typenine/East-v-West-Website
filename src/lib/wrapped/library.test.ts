import {describe,it,expect} from 'vitest';
import {buildTemplate,generateEdition,TEMPLATES} from './library';
import {summarizeTeams,validateEdition,type Snapshot,type Brand,type Match} from './model';
const brand=(n:number):Brand=>({name:'Team '+n,logo:'/assets/teams/team'+n+'.png',primary:'#123456',secondary:'#654321'});
const ids=Array.from({length:12},(_,i)=>({id:i+1,brand:brand(i+1)}));
const matches:Match[]=Array.from({length:12},(_,i)=>({week:i<6?1:2,a:(i%6)*2+1,b:(i%6)*2+2,scoreA:100+i,scoreB:99+i}));
const snapshot:Snapshot={version:1,season:'2026',throughWeek:2,regularWeeks:14,capturedAt:'2026-12-11',league:brand(0),teams:summarizeTeams(ids,matches),matches};
describe('Expanded Wrapped data and templates',()=>{
 it('builds distinct league and team editions without shared edits',()=>{
   const league=generateEdition(snapshot),team=generateEdition(snapshot,1);
   expect(league[0].brand).toEqual(snapshot.league);expect(team[0].brand).toEqual(brand(1));
   expect(league.find(x=>x.id==='games')?.value).toBe('12');expect(team.find(x=>x.id==='record')?.value).toBe('2–0');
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
   expect(TEMPLATES.length).toBe(48);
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
