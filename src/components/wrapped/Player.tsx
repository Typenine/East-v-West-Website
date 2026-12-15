'use client';
import { useEffect,useRef,useState } from 'react';
import type { Scene } from '@/lib/wrapped/model';
import SceneView,{type SceneSnapshot} from './SceneView';
import { createWrappedAudio, WRAPPED_TRACK } from './audio';
import { toPng } from 'html-to-image';
export default function Player({snapshot,scenes,onClose,music=true,sound=true,initialIndex=0}:{snapshot:SceneSnapshot;scenes:Scene[];onClose:()=>void;music?:boolean;sound?:boolean;initialIndex?:number}){
 const [index,setIndex]=useState(initialIndex),[playing,setPlaying]=useState(false),[elapsed,setElapsed]=useState(0),[audio,setAudio]=useState(false),[muted,setMuted]=useState(false),[audioBusy,setAudioBusy]=useState(false),[volume,setVolume]=useState(65),[notice,setNotice]=useState('');
 const art=useRef<HTMLDivElement>(null),audioRef=useRef<ReturnType<typeof createWrappedAudio>>(null),exitRef=useRef<HTMLButtonElement>(null);
 const scene=scenes[index],audioAvailable=music||sound;
 function go(i:number){setIndex(Math.max(0,Math.min(scenes.length-1,i)));setElapsed(0);if(audio&&sound)audioRef.current?.cue(scenes[Math.max(0,Math.min(scenes.length-1,i))]?.record||scenes[Math.max(0,Math.min(scenes.length-1,i))]?.layout==='award'?'award':'normal');}
 useEffect(()=>{if(!playing||!scene)return;const t=window.setInterval(()=>setElapsed(e=>e+100),100);return()=>window.clearInterval(t);},[playing,scene]);
 useEffect(()=>{if(!playing||!scene||elapsed<scene.seconds*1000)return;if(index===scenes.length-1){setPlaying(false);audioRef.current?.stop();return;}setIndex(i=>i+1);setElapsed(0);if(audio&&sound)audioRef.current?.cue(scenes[index+1]?.record||scenes[index+1]?.layout==='award'?'award':'normal');},[elapsed,scene,index,scenes,playing,audio,sound]);
 useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'){e.preventDefault();go(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();go(index-1);}if(e.key==='Escape')onClose();};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f);});
 useEffect(()=>{const old=document.body.style.overflow;const focused=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';exitRef.current?.focus();return()=>{document.body.style.overflow=old;focused?.focus();audioRef.current?.close();};},[]);
 const enableAudio=async(playMusic=true)=>{
  if(!audioAvailable||audioBusy)return false;
  setAudioBusy(true);
  try{
   audioRef.current??=createWrappedAudio();
   if(!audioRef.current)throw new Error('Audio unsupported');
   audioRef.current.setVolume(volume/100);
   if(music&&playMusic)await audioRef.current.start();else await audioRef.current.unlock();
   if(sound)audioRef.current.cue(scene?.record||scene?.layout==='award'?'award':'normal');
   setAudio(true);setNotice('');return true;
  }catch{setAudio(false);setNotice('Background audio could not load or start. Click Enable audio to retry and check your connection and device volume.');return false;}finally{setAudioBusy(false);}
 };
 const toggleAudio=async()=>{if(audio){audioRef.current?.stop();setMuted(true);setAudio(false);return;}setMuted(false);await enableAudio(true);};
 const togglePlayback=async()=>{
  if(playing){setPlaying(false);audioRef.current?.stop();return;}
  if(!scene)return;
  if(elapsed>=scene.seconds*1000){go(0);audioRef.current?.rewind();}
  // The Play button itself is a user gesture, so the browser can unlock audio.
  if(audioAvailable&&!muted&&(!audio||music))await enableAudio(true);
  setPlaying(true);
 };
 const download=async()=>{if(!art.current)return;setPlaying(false);audioRef.current?.stop();try{const data=await toPng(art.current,{pixelRatio:2});const a=document.createElement('a');a.href=data;a.download='evw-'+snapshot.season+'-scene-'+(index+1)+'.png';a.click();setNotice('');}catch{setNotice('Image export failed. Try again after the graphics finish loading.');}};
 if(!scene)return null;
 return <div className="wrapped-overlay" role="dialog" aria-label="Wrapped presentation" aria-modal="true"><div className="wrapped-stage">
 <div className="wrapped-top"><div className="wrapped-progress">{scenes.map((s,i)=><button key={s.id} aria-label={'Go to scene '+(i+1)} onClick={()=>go(i)}><span style={{width:(i<index?100:i===index?(playing?Math.min(100,elapsed/(scene.seconds*10)):100):0)+'%'}}/></button>)}</div><div className="wrapped-toolbar"><span>{snapshot.throughWeek<snapshot.regularWeeks?'PREVIEW · WEEK '+snapshot.throughWeek:'REGULAR SEASON'} · {index+1}/{scenes.length}</span><button disabled={audioBusy} onClick={()=>void togglePlayback()}>{playing?'Pause':audioAvailable&&!audio&&!muted?'Play with sound':'Play'}</button>{audioAvailable&&<button disabled={audioBusy} aria-pressed={audio} onClick={()=>void toggleAudio()}>{audio?'Mute':'Enable audio'}</button>}<button ref={exitRef} onClick={onClose}>Exit</button></div></div>
 <div ref={art} className="ws-player-art" onClick={e=>{if(window.getSelection()?.toString())return;const rect=e.currentTarget.getBoundingClientRect();go(e.clientX<rect.left+rect.width/3?index-1:index===scenes.length-1?0:index+1);}}><SceneView key={index+':'+scene.id} scene={scene} snapshot={snapshot}/></div>
 {audioAvailable&&<div className="ws-audio-controls"><span>{audio?'Audio enabled':'Audio off'}{music&&<> · <a href={WRAPPED_TRACK.source} target="_blank" rel="noreferrer">{WRAPPED_TRACK.title} · {WRAPPED_TRACK.artist}</a> (<a href={WRAPPED_TRACK.license} target="_blank" rel="noreferrer">CC BY 4.0</a>)</>}</span><label>Volume <input type="range" min={0} max={100} value={volume} aria-label="Audio volume" onChange={e=>{const v=Number(e.target.value);setVolume(v);audioRef.current?.setVolume(v/100);}}/></label></div>}
 {notice&&<div className="ws-player-notice" role="status">{notice}</div>}
 <div className="wrapped-controls"><button disabled={index===0} onClick={()=>go(index-1)}>‹ Back</button><button onClick={download}>Save image</button><button onClick={()=>{if(index===scenes.length-1)audioRef.current?.rewind();go(index===scenes.length-1?0:index+1);}}>{index===scenes.length-1?'Replay':'Next ›'}</button></div></div></div>;
}
