import {describe,it,expect} from 'vitest';
import {summarizeTeams,validateWeeks,createScenes,type Brand,type Match,type Snapshot} from './model';
const brand=(n:number):Brand=>({name:'Team '+n,logo:'/logo'+n+'.png',primary:'#123456',secondary:'#654321'});
const brands=Array.from({length:12},(_,i)=>({id:i+1,brand:brand(i+1)}));
const games:Match[]=Array.from({length:6},(_,i)=>({week:1,a:i*2+1,b:i*2+2,scoreA:100+i,scoreB:99+i}));
describe('Wrapped regular-season snapshot',()=>{
 it('rejects missing or duplicate games',()=>{expect(()=>validateWeeks(games.slice(1),brands.map(b=>b.id),1)).toThrow();expect(()=>validateWeeks([...games,games[0]],brands.map(b=>b.id),1)).toThrow();expect(()=>validateWeeks(games,brands.map(b=>b.id),2)).toThrow();});
 it('summarizes scores and records',()=>{validateWeeks(games,brands.map(b=>b.id),1);const teams=summarizeTeams(brands,games);expect(teams[0]).toMatchObject({wins:1,losses:0,points:100,against:99,highWeek:1});expect(teams[1]).toMatchObject({wins:0,losses:1,points:99});});
 it('uses the same scene system with team branding',()=>{const s:Snapshot={version:1,season:'2026',throughWeek:1,regularWeeks:14,capturedAt:'',league:brand(0),teams:summarizeTeams(brands,games),matches:games};expect(createScenes(s)[0].brand).toEqual(s.league);expect(createScenes(s,1)[0].brand).toEqual(brands[0].brand);expect(createScenes(s,1).find(x=>x.id==='record')?.value).toBe('1–0');expect(createScenes(s).find(x=>x.id==='games')?.value).toBe('6');});
});
