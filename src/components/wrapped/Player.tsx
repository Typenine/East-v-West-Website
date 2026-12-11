'use client';
import { useEffect,useState } from 'react';
import type { Brand, Scene, Snapshot } from '@/lib/wrapped/model';
import { points } from '@/lib/wrapped/model';
function Logo({brand,large=false}:{brand:Brand;large?:boolean}){return <img src={brand.logo} alt={brand.name} draggable={false} className={large?'wrapped-logo large':'wrapped-logo'}/>;}
export default function Player({snapshot,scenes,onClose}:{snapshot:Snapshot;scenes:Scene[];onClose:()=>void}){
  const [index,setIndex]=useState(0),[playing,setPlaying]=useState(false),[elapsed,setElapsed]=useState(0);
  const scene=scenes[index]; const brand=scene?.brand??snapshot.league;
  const move=(n:number)=>{setIndex(i=>Math.max(0,Math.min(scenes.length-1,i+n)));setElapsed(0);};
  useEffect(()=>{if(!playing||!scene)return;const t=window.setInterval(()=>setElapsed(e=>e+100),100);return()=>window.clearInterval(t);},[playing,scene]);
  useEffect(()=>{if(!scene||elapsed<scene.seconds*1000)return;if(index===scenes.length-1){setPlaying(false);return;}setIndex(i=>i+1);setElapsed(0);},[elapsed,scene,index,scenes.length]);
  useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'){e.preventDefault();move(1);}if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.key==='Escape')onClose();};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f);});
  useEffect(()=>{const old=document.body.style.overflow;const focused=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';document.getElementById('wrapped-preview-exit')?.focus();return()=>{document.body.style.overflow=old;focused?.focus();};},[]);
  if(!scene)return null;
  const max=Math.max(1,...(scene.rows??[]).map(r=>r.value));
  return <div className="wrapped-overlay" role="dialog" aria-label="Wrapped preview" aria-modal="true">
    <div className="wrapped-stage" style={{background:'radial-gradient(ellipse at 90% 15%,'+brand.secondary+' 0%, transparent 55%),linear-gradient(145deg,'+brand.primary+',#08111f 70%)'}}>
      <div className="wrapped-stripes" aria-hidden />
      <div className="wrapped-top"><div className="wrapped-progress">{scenes.map((s,i)=><button key={s.id} aria-label={'Go to scene '+(i+1)} onClick={()=>{setIndex(i);setElapsed(0);}}><span style={{width:(i<index?100:i===index?Math.min(100,elapsed/(scene.seconds*10)):0)+'%'}}/></button>)}</div><div className="wrapped-toolbar"><span>{snapshot.throughWeek<snapshot.regularWeeks?'PREVIEW · WEEK '+snapshot.throughWeek:'REGULAR SEASON'} · {index+1}/{scenes.length}</span><button onClick={()=>{if(!playing&&elapsed>=scene.seconds*1000){setIndex(0);setElapsed(0);}setPlaying(p=>!p);}}>{playing?'Pause':'Autoplay'}</button><button id="wrapped-preview-exit" onClick={onClose}>Exit</button></div></div>
      <div key={index+':'+scene.id} className={'wrapped-scene wrapped-'+scene.type} onClick={e=>{if(window.getSelection()?.toString())return;const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left+rect.width/3)move(-1);else if(index===scenes.length-1){setIndex(0);setElapsed(0);}else move(1);}}>
        <div className="wrapped-brand"><Logo brand={snapshot.league}/><span>EAST V. WEST / {snapshot.season}</span></div>
        {(scene.type==='intro'||scene.type==='outro')&&<Logo brand={brand} large/>}
        <h2>{scene.title}</h2>
        {scene.type==='match'&&scene.opponent&&<div className="wrapped-duel"><Logo brand={brand} large/><strong>VS</strong><Logo brand={scene.opponent} large/></div>}
        {scene.type==='stat'&&brand.name!==snapshot.league.name&&<Logo brand={brand} large/>}
        {scene.value&&<div className="wrapped-number">{scene.value}</div>}
        {scene.rows&&<div className="wrapped-rankings">{scene.rows.map((r,i)=><div key={r.brand.name} className="wrapped-rank" style={{animationDelay:i*120+'ms'}}><Logo brand={r.brand}/><div><div className="wrapped-rank-label"><span>{r.label} {r.brand.name}</span><strong>{points(r.value)}</strong></div><div className="wrapped-track"><div style={{width:Math.max(0,r.value/max*100)+'%',background:r.brand.primary}}/></div></div></div>)}</div>}
        <p>{scene.caption}</p>
      </div>
      <div className="wrapped-controls"><button disabled={index===0} onClick={()=>move(-1)}>‹ Back</button><span>{playing?'Playing':'Tap to advance'}</span><button onClick={()=>{if(index===scenes.length-1){setIndex(0);setElapsed(0);}else move(1);}}>{index===scenes.length-1?'Replay':'Next ›'}</button></div>
    </div>
  </div>;
}
