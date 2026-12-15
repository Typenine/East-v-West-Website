'use client';
import './wrapped.css';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createWrappedAudio,WRAPPED_TRACK} from './audio';
import SceneView,{Logo,type SceneSnapshot} from './SceneView';
import type {Scene} from '@/lib/wrapped/model';

export default function PublicPresentation({snapshot,scenes,name,music,sound}:{snapshot:SceneSnapshot;scenes:Scene[];name:string;music:boolean;sound:boolean}){
 const [started,setStarted]=useState(false),[index,setIndex]=useState(0),[elapsed,setElapsed]=useState(0),[finished,setFinished]=useState(false),[paused,setPaused]=useState(false),[holding,setHolding]=useState(false),[credits,setCredits]=useState(false),[muted,setMuted]=useState(false),[audioBlocked,setAudioBlocked]=useState(false),[copied,setCopied]=useState(false);
 const audio=useRef<ReturnType<typeof createWrappedAudio>|null>(null);
 const clock=useRef(0),hold=useRef<number|null>(null),held=useRef(false),origin=useRef<{x:number;y:number}|null>(null),audioRequest=useRef(0);
 const story=useRef<HTMLDivElement>(null),canvas=useRef<HTMLDivElement>(null);
 const current=scenes[index],duration=Math.max(3000,(current?.seconds??5)*1000);
 const audioAvailable=music||sound;
 const active=started&&!finished&&!paused&&!holding&&!credits;
 const startAudio=useCallback((force=false)=>{
  if(!audioAvailable||(muted&&!force))return;
  const token=++audioRequest.current;
  try{
   audio.current??=createWrappedAudio();
   const engine=audio.current;
   engine.setVolume(.65);
   // Audio playback starts directly within the first tap (required on mobile).
   const play=music?engine.start():engine.unlock();
   void play.then(()=>{if(token!==audioRequest.current)return;setAudioBlocked(false);}).catch(()=>{if(token===audioRequest.current)setAudioBlocked(true);});
  }catch{setAudioBlocked(true);}
 },[audioAvailable,music,muted]);
 const stopAudio=useCallback(()=>{audioRequest.current++;audio.current?.stop();},[]);
 const move=useCallback((next:number)=>{
  if(!scenes.length)return;
  if(next>=scenes.length){setFinished(true);stopAudio();return;}
  const target=Math.max(0,next);clock.current=0;setElapsed(0);setIndex(target);
  if(sound&&!muted&&!audioBlocked)audio.current?.cue(scenes[target]?.record||scenes[target]?.layout==='award'?'award':'normal');
 },[scenes,sound,muted,audioBlocked,stopAudio]);
 function start(){
  if(!scenes.length)return;
  clock.current=0;setElapsed(0);setIndex(0);setFinished(false);setPaused(false);setHolding(false);setCredits(false);setStarted(true);
  audio.current?.rewind();startAudio();
 }
 useEffect(()=>{
  const html=document.documentElement,body=document.body;
  const oldHtml=html.style.overflow,oldBody=body.style.overflow,oldOverscroll=body.style.overscrollBehavior;
  html.style.overflow='hidden';body.style.overflow='hidden';body.style.overscrollBehavior='none';
  return()=>{html.style.overflow=oldHtml;body.style.overflow=oldBody;body.style.overscrollBehavior=oldOverscroll;stopAudio();audio.current?.close();audio.current=null;if(hold.current!==null)window.clearTimeout(hold.current);};
 },[stopAudio]);
 // Warm each unique logo once so the story does not need to wait for a new image at every transition.
 useEffect(()=>{
  const urls=new Set<string>([snapshot.league.logo]);
  for(const slide of scenes){
   if(slide.brand)urls.add(slide.brand.logo);
   if(slide.opponent)urls.add(slide.opponent.logo);
   slide.rows?.forEach(r=>urls.add(r.brand.logo));
   slide.race?.forEach(r=>urls.add(r.brand.logo));
   slide.tradeSides?.forEach(r=>urls.add(r.brand.logo));
   slide.tradeCards?.forEach(card=>card.sides.forEach(side=>urls.add(side.brand.logo)));
  }
  const images=[...urls].map(url=>{const img=new Image();img.decoding='async';img.src=url;return img;});
  return()=>{images.length=0;};
 },[scenes,snapshot.league.logo]);
 // One clock per scene. A long press, pause, or backgrounded browser freezes the story.
 useEffect(()=>{
  if(!active||!current)return;
  let last=performance.now(),frame=0,done=false,lastPaint=0;
  const tick=(now:number)=>{
   if(done)return;
   if(document.visibilityState==='visible')clock.current+=Math.max(0,now-last);
   last=now;if(now-lastPaint>=50||clock.current>=duration){lastPaint=now;setElapsed(Math.min(duration,clock.current));}
   if(clock.current>=duration){move(index+1);return;}
   frame=requestAnimationFrame(tick);
  };
  const visibility=()=>{last=performance.now();if(document.hidden){stopAudio();}else if(!muted){startAudio();}};
  document.addEventListener('visibilitychange',visibility);
  frame=requestAnimationFrame(tick);
  return()=>{done=true;cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);};
 },[active,current,duration,index,move,muted,startAudio,stopAudio]);
 useEffect(()=>{
  // Fit actual rendered content rather than creating a nested scroll container.
  const root=canvas.current;if(!root)return;
  const art=root.querySelector<HTMLElement>('.ws-art'),main=art?.querySelector<HTMLElement>('.ws-main');
  if(!art||!main)return;
  let frame=0,disposed=false;
  const fit=()=>{
   if(disposed)return;
   art.style.removeProperty('--ws-fit');
   const available=main.clientHeight;
   if(!available)return;
   for(let scale=1;scale>=.52;scale-=.04){
    art.style.setProperty('--ws-fit',String(scale));
    const bounds=main.getBoundingClientRect();
    const outside=Array.from(main.children).some(el=>{const r=el.getBoundingClientRect();return r.top<bounds.top-2||r.bottom>bounds.bottom+2;});
    const overflow=outside||main.scrollHeight>main.clientHeight+1||main.scrollWidth>main.clientWidth+1||Array.from(main.querySelectorAll<HTMLElement>('.ws-trade-card-side,.ws-trade-card,.wrapped-rank,.ws-race-legend')).some(el=>el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2);
    if(!overflow)break;
   }
  };
  const schedule=()=>{if(disposed)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);};
  const observer=new ResizeObserver(schedule);observer.observe(root);schedule();
  void document.fonts?.ready.then(schedule);
  root.addEventListener('load',schedule,true);
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();root.removeEventListener('load',schedule,true);};
 },[started,index,finished]);
 function togglePause(){
  if(paused){setPaused(false);startAudio();}else{setPaused(true);stopAudio();}
 }
 function releaseHold(){if(hold.current!==null)window.clearTimeout(hold.current);hold.current=null;origin.current=null;if(held.current){setHolding(false);if(!paused&&!finished)startAudio();}held.current=false;}
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(!started||finished||credits||event.target instanceof HTMLButtonElement||event.target instanceof HTMLAnchorElement)return;
   if(event.key==='ArrowLeft'){event.preventDefault();move(index-1);}
   if(event.key==='ArrowRight'){event.preventDefault();move(index+1);}
   if(event.key===' '){event.preventDefault();togglePause();}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 });
 async function share(){try{if(navigator.share){await navigator.share({title:snapshot.season+' EvW Wrapped',url:location.href});}else{await navigator.clipboard.writeText(location.href);setCopied(true);}}catch{/* Share canceled or clipboard unavailable. */}}
 return <div className="ws-public-story" role="region" aria-label={snapshot.season+' Wrapped'}><div ref={story} className="ws-public-stage">
  <div ref={canvas} className="ws-public-canvas">{current&&<SceneView key={String(started)+':'+index+':'+current.id} scene={current} snapshot={snapshot}/>}</div>
  {!started?<div className="ws-story-gate">
   <Logo brand={scenes[0]?.brand??snapshot.league} large/>
   <div className="ws-story-intro"><span>EAST V. WEST</span><h1>{snapshot.season}<br/>WRAPPED</h1><p>{name}</p></div>
   <button className="ws-story-start" onClick={start}>View recap <span aria-hidden="true">▸</span></button>
   {music&&<button className="ws-story-credits-link" onClick={()=>setCredits(true)}>Credits</button>}
  </div>:finished?<div className="ws-story-gate ws-story-end">
   <Logo brand={snapshot.league} large/><div className="ws-story-intro"><span>{snapshot.season} WRAPPED</span><h1>THAT&apos;S<br/>A WRAP.</h1><p>{name}</p></div>
   <button className="ws-story-start" onClick={start}>Replay recap</button>
   <button className="ws-story-share" onClick={()=>void share()}>{copied?'Link copied':'Share recap'}</button>
   {music&&<button className="ws-story-credits-link" onClick={()=>setCredits(true)}>Credits</button>}
  </div>:<>
   <div className="ws-story-gesture" onPointerDown={event=>{
    if(!event.isPrimary||event.button!==0)return;
    origin.current={x:event.clientX,y:event.clientY};held.current=false;event.currentTarget.setPointerCapture(event.pointerId);
    hold.current=window.setTimeout(()=>{held.current=true;setHolding(true);stopAudio();},230);
   }} onPointerUp={event=>{
    const wasHeld=held.current,point=origin.current;releaseHold();
    if(wasHeld||!point)return;
    const dx=event.clientX-point.x,dy=event.clientY-point.y;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){move(index+(dx<0?1:-1));return;}
    if(Math.abs(dy)>45)return;
    if(audioBlocked&&!muted)startAudio();
    const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width;
    if(x<.34)move(index-1);else move(index+1);
   }} onPointerCancel={releaseHold} onContextMenu={event=>event.preventDefault()} aria-hidden="true"/>
   <div className="ws-story-progress" aria-label={'Slide '+(index+1)+' of '+scenes.length}>{scenes.map((scene,i)=><button key={scene.id} type="button" aria-label={'Go to slide '+(i+1)} onClick={()=>move(i)}><span style={{width:(i<index?100:i===index?Math.min(100,elapsed/duration*100):0)+'%'}}/></button>)}</div>
   <div className="ws-story-accessible"><button onClick={()=>move(index-1)}>Previous slide</button><button onClick={togglePause}>{paused?'Resume':'Pause'}</button><button onClick={()=>move(index+1)}>Next slide</button><button onClick={()=>{if(muted){setMuted(false);if(!paused&&!holding)startAudio(true);}else{setMuted(true);stopAudio();}}}>{muted?'Unmute':'Mute'}</button>{music&&<button onClick={()=>{setCredits(true);stopAudio();}}>Credits</button>}</div>
   {paused&&<button className="ws-story-paused" aria-label="Resume story" onClick={togglePause}>▸</button>}
  </>}
  {credits&&<div className="ws-story-credit-panel" role="dialog" aria-modal="true" aria-label="Music credits"><h2>Credits</h2><p>Music: <a href={WRAPPED_TRACK.source} target="_blank" rel="noreferrer">{WRAPPED_TRACK.title} by {WRAPPED_TRACK.artist}</a></p><p><a href={WRAPPED_TRACK.license} target="_blank" rel="noreferrer">Creative Commons Attribution 4.0</a></p><button onClick={()=>{setCredits(false);if(started&&!finished&&!paused)startAudio();}}>Close</button></div>}
 </div></div>;
}
