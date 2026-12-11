'use client';
import { useEffect,useState } from 'react';
import type { Brand, Scene, Snapshot } from '@/lib/wrapped/model';
import { points } from '@/lib/wrapped/model';
export type SceneSnapshot=Pick<Snapshot,'season'|'throughWeek'|'regularWeeks'|'league'>;
export const layoutFor=(s:Scene)=>s.layout??({intro:'cover',stat:'number',ranking:'bars',match:'duel',outro:'closing'} as const)[s.type];
export function Logo({brand,large=false}:{brand:Brand;large?:boolean}){return <img src={brand.logo} alt={brand.name} draggable={false} className={large?'wrapped-logo large':'wrapped-logo'}/>;}
function Counter({value,animate}:{value:string;animate:boolean}){
 const n=Number(value.replace(/,/g,'')),numeric=animate&&Number.isFinite(n)&&!value.includes('–');
 const [shown,setShown]=useState(value);
 useEffect(()=>{if(!numeric||window.matchMedia('(prefers-reduced-motion: reduce)').matches){setShown(value);return;}const start=performance.now();let id=0;const decimals=value.includes('.')?value.split('.')[1].length:0;const tick=(now:number)=>{const progress=Math.min(1,(now-start)/850);const next=n*(1-(1-progress)**3);setShown(next.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}));if(progress<1)id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id);},[value,n,numeric]);
 return <span>{shown}</span>;
}
function SeriesChart({scene,columns=false}:{scene:Scene;columns?:boolean}){
 const data=scene.series??[];const min=Math.min(0,...data.map(x=>x.value)),max=Math.max(1,...data.map(x=>x.value)),scale=(v:number)=>(v-min)/(max-min||1);const xs=data.map((d,i)=>20+(data.length===1?130:i*260/(data.length-1)));const ys=data.map(d=>144-scale(d.value)*116);
 if(!data.length)return null;
 if(columns)return <div className="ws-columns">{data.map((d,i)=><div className="ws-col" key={i}><strong>{data.length<=7?points(d.value):''}</strong><div className="ws-col-track"><i style={{height:Math.max(1,scale(d.value)*100)+'%',animationDelay:i*70+'ms'}}/></div><span>{d.label}</span></div>)}</div>;
 return <svg viewBox="0 0 300 174" className="ws-line" role="img" aria-label={data.map(d=>d.label+': '+points(d.value)).join(', ')}>{[28,67,106,144].map(y=><line key={y} x1="15" x2="285" y1={y} y2={y} stroke="#ffffff24" strokeDasharray="3 4"/>)}<polygon points={['20,144',...xs.map((x,i)=>x+','+ys[i]),'280,144'].join(' ')} fill="var(--ws-accent)" opacity=".15"/><polyline points={xs.map((x,i)=>x+','+ys[i]).join(' ')} stroke="var(--ws-accent)" strokeWidth="4" strokeLinejoin="round" fill="none" pathLength="1" className="ws-line-path"/>{data.map((d,i)=><g key={i}><circle cx={xs[i]} cy={ys[i]} r="3" fill="white"/>{(i===0||i===data.length-1||data.length<=6)&&<text x={xs[i]} y="164" fontSize="8" fill="white" textAnchor="middle">{d.label}</text>}</g>)}</svg>;
}
export default function SceneView({snapshot,scene}:{snapshot:SceneSnapshot;scene:Scene}){
 const brand=scene.brand??snapshot.league, layout=layoutFor(scene), max=Math.max(1,...(scene.rows??[]).map(r=>r.value));
 const style={'--ws-primary':scene.color??brand.primary,'--ws-secondary':brand.secondary,'--ws-accent':brand.accent??brand.secondary} as React.CSSProperties;
 const value=scene.value?<div className="wrapped-number"><Counter value={scene.value} animate={scene.animation==='count'}/></div>:null;
 return <div className={'ws-art ws-layout-'+layout+' ws-animation-'+(scene.animation??'pop')+' ws-transition-'+(scene.transition??'slide')} style={style}>
  <div className="ws-pattern" aria-hidden="true"/><div className="ws-topline"><Logo brand={snapshot.league}/><span>EVW / {snapshot.season}</span><span>{snapshot.throughWeek<snapshot.regularWeeks?'SEASON IN PROGRESS':'REGULAR SEASON'}</span></div>
  <div className="ws-main">
   {(layout==='cover'||layout==='closing'||layout==='award'||layout==='record')&&<div className="ws-emblem"><Logo brand={brand} large/></div>}
   {layout==='award'&&<span className="ws-kicker">SEASON SPOTLIGHT</span>}
   <h2>{scene.title}</h2>
   {layout==='duel'&&scene.opponent&&<div className="wrapped-duel"><div><Logo brand={brand} large/><b>{scene.series?.[0]?points(scene.series[0].value):brand.name}</b></div><strong>VS</strong><div><Logo brand={scene.opponent} large/><b>{scene.series?.[1]?points(scene.series[1].value):scene.opponent.name}</b></div></div>}
   {layout==='ring'?<div className="ws-ring" style={{background:'conic-gradient(var(--ws-accent) '+Math.max(0,Math.min(100,scene.series?.[0]?.value??100))+'%,#ffffff20 0)'}}><div>{value}</div></div>:['columns','line','timeline','bars','grid','podium'].includes(layout)?null:value}
   {scene.rows&&['bars','grid','podium'].includes(layout)&&<div className={'wrapped-rankings ws-'+layout+(scene.metric==='weekly'?' ws-weekly-ranks':'')+(scene.rows.some(r=>r.detail)?' ws-story-ranks':'')}>{scene.rows.map((r,i)=><div key={r.brand.name+':'+i} className="wrapped-rank" style={{animationDelay:i*120+'ms'}}><Logo brand={r.brand}/><div><div className="wrapped-rank-label"><span>{r.label} {r.heading??r.brand.name}</span><strong>{r.display??(scene.metric==='weekly'?r.value.toLocaleString('en-US',{maximumFractionDigits:2}):points(r.value))}</strong></div>{r.detail&&<div className="ws-rank-detail">{r.detail}</div>}{layout==='bars'&&<div className="wrapped-track"><div style={{width:Math.max(0,r.value/max*100)+'%',background:r.brand.primary}}/></div>}</div></div>)}</div>}
   {layout==='line'&&<SeriesChart scene={scene}/>}
   {(layout==='columns'||layout==='timeline')&&<SeriesChart scene={scene} columns/>}
   {layout==='split'&&<div className="ws-split">{scene.series?.map((d,i)=><div key={i}><span>{d.label}</span><strong>{points(d.value)}</strong></div>)}</div>}
   <p>{scene.caption}</p>{scene.note&&<small>{scene.note}</small>}
  </div><div className="ws-bottomline"><span>{brand.name}</span><span>W{snapshot.throughWeek} / {snapshot.regularWeeks}</span></div>
 </div>;
}
