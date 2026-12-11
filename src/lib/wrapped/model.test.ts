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

import {buildTemplate,replaceSceneMetric} from './library';
describe('Wrapped metric regression',()=>{
 const matches:Match[]=Array.from({length:14},(_,i)=>games.map(m=>({...m,week:i+1,scoreA:m.a===(i%2===0?1:3)?200:m.scoreA}))).flat();
 const snapshot:Snapshot={version:1,season:'2026',throughWeek:14,regularWeeks:14,capturedAt:'',league:brand(0),teams:summarizeTeams(brands,matches),matches};
 it('awards one league-high credit per completed week',()=>{
   const weekly=buildTemplate('weekly',snapshot)!;
   expect(weekly.layout).toBe('grid');
   expect(weekly.rows?.map(r=>r.value)).toEqual([7,7]);
   expect(weekly.rows?.reduce((n,r)=>n+r.value,0)).toBe(14);
   expect(weekly.series).toBeUndefined();
 });
 it('splits tied weekly highs without inflating total',()=>{
   const tied=matches.map(m=>({...m,scoreA:100,scoreB:100}));
   const s={...snapshot,matches:tied,teams:summarizeTeams(brands,tied)};
   const rows=buildTemplate('weekly',s)!.rows!;
   expect(rows).toHaveLength(12);
   expect(rows.reduce((n,r)=>n+r.value,0)).toBeCloseTo(14);
 });
 it('keeps shootouts free of ranking rows',()=>{
   const previous=buildTemplate('allplay',snapshot)!;
   expect(previous.rows?.length).toBeGreaterThan(0);
   const scene=replaceSceneMetric(previous,'shootout',snapshot);
   expect(scene.id).toBe(previous.id);expect(scene.metric).toBe('shootout');
   expect(scene.layout).toBe('duel');expect(scene.rows).toBeUndefined();
   expect(Number(scene.value?.replace(/,/g,''))).toBeCloseTo(scene.series!.reduce((n,r)=>n+r.value,0));
 });
 it('aggregates MVP and rookie starter points across team changes',()=>{
   const s={...snapshot,extra:{players:[
    {id:'p',name:'Player P',teamId:1,points:100,high:50,week:1,starts:3,rookie:true,drafted:true},
    {id:'p',name:'Player P',teamId:2,points:90,high:45,week:4,starts:3,rookie:true,drafted:false},
    {id:'q',name:'Player Q',teamId:3,points:150,high:75,week:2,starts:3,rookie:true,drafted:true}
   ]}};
   expect(buildTemplate('player',s)?.value).toBe('190.00');
   expect(buildTemplate('rookie',s)?.value).toBe('190.00');
   expect(buildTemplate('playerhigh',s)?.value).toBe('75.00');
   expect(buildTemplate('player',s,1)?.value).toBe('100.00');
 });
});
