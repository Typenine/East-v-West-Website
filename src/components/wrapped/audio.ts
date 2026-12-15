// A single licensed recording spans the entire presentation; transitions never restart it.
export const WRAPPED_TRACK = {
 title:'Highlight Reel',artist:'Kevin MacLeod',
 source:'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100205',
 license:'https://creativecommons.org/licenses/by/4.0/',
 // The published MP3 download on the licensed distribution page.
 url:'https://cdn.codexve.cn/incompetech-highlight-reel/audio/highlight-reel.mp3'
} as const;

export function createWrappedAudio(){
 const track=new Audio(WRAPPED_TRACK.url);
 track.preload='none';track.loop=true;track.volume=.5;
 const Ctor=window.AudioContext??(window as typeof window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 let context:AudioContext|undefined,closed=false,volume=.65;
 // The recording is independent of the optional, lightweight scene effects.
 async function unlock(){
  if(closed)throw new Error('Audio closed');
  if(!Ctor)return;
  context??=new Ctor();
  await context.resume();
 }
 return {
  unlock,
  async start(){
   if(closed)throw new Error('Audio closed');
   // Invoke play directly during the user gesture, before awaiting anything.
   const playback=track.play();
   const effects=unlock().catch(()=>{});
   let timeout:number|undefined;
   try{await Promise.race([playback,new Promise<never>((_,reject)=>{timeout=window.setTimeout(()=>reject(new Error('Soundtrack timed out')),8000);})]);}catch(err){track.pause();throw err;}finally{if(timeout!==undefined)window.clearTimeout(timeout);}
   void effects;
   if(closed)track.pause();
  },
  stop(){track.pause();},
  rewind(){try{track.currentTime=0;}catch{}},
  setVolume(value:number){volume=Math.max(0,Math.min(1,value));track.volume=volume*.8;},
  cue(kind:'normal'|'award'='normal'){
   if(closed||!context||context.state!=='running')return;
   const ctx=context,at=ctx.currentTime+.01;
   const notes=kind==='award'?[523.25,659.25]:[440];
   notes.forEach((hz,i)=>{
    const osc=ctx.createOscillator(),gain=ctx.createGain(),start=at+i*.06;
    osc.type='sine';osc.frequency.value=hz;
    gain.gain.setValueAtTime(.0001,start);gain.gain.linearRampToValueAtTime(.035*volume,start+.01);
    gain.gain.exponentialRampToValueAtTime(.0001,start+.12);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.14);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
   });
  },
  close(){closed=true;track.pause();track.removeAttribute('src');track.load();void context?.close().catch(()=>{});}
 };
}
