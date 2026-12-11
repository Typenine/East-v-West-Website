'use client';
import { useEffect,useRef,useState } from 'react';
import type { Scene } from '@/lib/wrapped/model';
import SceneView,{type SceneSnapshot} from './SceneView';
import { createWrappedAudio } from './audio';
import { toPng } from 'html-to-image';
export default function Player({snapshot,scenes,onClose,music=false,sound=false,initialIndex=0}:{snapshot:SceneSnapshot;scenes:Scene[];onClose:()=>void;music?:boolean;sound?:boolean;initialIndex?:number}){
 const [index,setIndex]=useState(initialIndex),[playing,setPlaying]=useState(false),[elapsed,setElapsed]=useState(0),[audio,setAudio]=useState(false),[notice,setNotice]=useState('');
 const art=useRef<HTMLDivElement>(null),audioRef=useRef<ReturnType<typeof createWrappedAudio>>(null),exitRef=useRef<HTMLButtonElement>(null);
 const scene=scenes[index];
 function go(i:number){setIndex(Math.max(0,Math.min(scenes.length-1,i)));setElapsed(0);if(audio&&sound)audioRef.current?.cue();}
 useEffect(()=>{if(!playing||!scene)return;const t=window.setInterval(()=>setElapsed(e=>e+100),100);return()=>window.clearInterval(t);},[playing,scene]);
 useEffect(()=>{if(!playing||!scene||elapsed<scene.seconds*1000)return;if(index===scenes.length-1){setPlaying(false);return;}setIndex(i=>i+1);setElapsed(0);if(audio&&sound)audioRef.current?.cue();},[elapsed,scene,index,scenes.length,playing,audio,sound]);
 useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'){e.preventDefault();go(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();go(index-1);}if(e.key==='Escape')onClose();};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f);});
 useEffect(()=>{const old=document.body.style.overflow;const focused=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';exitRef.current?.focus();return()=>{document.body.style.overflow=old;focused?.focus();audioRef.current?.close();};},[]);
 const toggleAudio=async()=>{if(audio){audioRef.current?.stop();setAudio(false);return;}try{audioRef.current??=createWrappedAudio();if(!audioRef.current)throw new Error('Audio unsupported');if(music)await audioRef.current.start();else audioRef.current.cue();setAudio(true);}catch{setNotice('Audio unavailable on this device.');}};
 const download=async()=>{if(!art.current)return;setPlaying(false);try{const data=await toPng(art.current,{pixelRatio:2,cacheBust:false});const a=document.createElement('a');a.href=data;a.download='evw-'+snapshot.season+'-scene-'+(index+1)+'.png';a.click();setNotice('');}catch{setNotice('Image export failed. Try again after the graphics finish loading.');}};
 if(!scene)return null;
 return <div className="wrapped-overlay" role="dialog" aria-label="Wrapped presentation" aria-modal="true"><div className="wrapped-stage">
 <div className="wrapped-top"><div className="wrapped-progress">{scenes.map((s,i)=><button key={s.id} aria-label={'Go to scene '+(i+1)} onClick={()=>go(i)}><span style={{width:(i<index?100:i===index?(playing?Math.min(100,elapsed/(scene.seconds*10)):100):0)+'%'}}/></button>)}</div><div className="wrapped-toolbar"><span>{snapshot.throughWeek<snapshot.regularWeeks?'PREVIEW · WEEK '+snapshot.throughWeek:'REGULAR SEASON'} · {index+1}/{scenes.length}</span><button onClick={()=>{if(!playing&&elapsed>=scene.seconds*1000)go(0);setPlaying(p=>!p);}}>{playing?'Pause':'Autoplay'}</button>{(music||sound)&&<button onClick={toggleAudio}>{audio?'Mute':'Sound'}</button>}<button ref={exitRef} onClick={onClose}>Exit</button></div></div>
 <div ref={art} className="ws-player-art" onClick={e=>{if(window.getSelection()?.toString())return;const rect=e.currentTarget.getBoundingClientRect();go(e.clientX<rect.left+rect.width/3?index-1:index===scenes.length-1?0:index+1);}}><SceneView key={index+':'+scene.id} scene={scene} snapshot={snapshot}/></div>
 {notice&&<div className="ws-player-notice" role="status">{notice}</div>}
 <div className="wrapped-controls"><button disabled={index===0} onClick={()=>go(index-1)}>‹ Back</button><button onClick={download}>Save image</button><button onClick={()=>go(index===scenes.length-1?0:index+1)}>{index===scenes.length-1?'Replay':'Next ›'}</button></div></div></div>;
}
