// Original synthesized soundtrack and transition effects; no licensed tracks or paid service.
export function createWrappedAudio(){
 const Ctor=window.AudioContext??(window as typeof window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!Ctor)return null;
 const context=new Ctor(),master=context.createGain(),musicGain=context.createGain(),cueGain=context.createGain();
 const compressor=context.createDynamicsCompressor();
 master.gain.value=.65;musicGain.gain.value=.32;cueGain.gain.value=.45;
 musicGain.connect(master);cueGain.connect(master);master.connect(compressor);compressor.connect(context.destination);
 let timer:number|undefined,step=0,next=0,closed=false,running=false;
 const tone=(at:number,hz:number,length:number,volume:number,type:OscillatorType='sine',bus:GainNode=musicGain)=>{
  const osc=context.createOscillator(),env=context.createGain();osc.type=type;osc.frequency.value=hz;
  env.gain.setValueAtTime(.0001,at);env.gain.linearRampToValueAtTime(volume,at+.008);env.gain.exponentialRampToValueAtTime(.0001,at+length);
  osc.connect(env);env.connect(bus);osc.start(at);osc.stop(at+length+.01);osc.onended=()=>{osc.disconnect();env.disconnect();};
 };
 const drum=(at:number)=>{const osc=context.createOscillator(),env=context.createGain();osc.frequency.setValueAtTime(145,at);osc.frequency.exponentialRampToValueAtTime(48,at+.13);env.gain.setValueAtTime(.38,at);env.gain.exponentialRampToValueAtTime(.0001,at+.17);osc.connect(env);env.connect(musicGain);osc.start(at);osc.stop(at+.18);osc.onended=()=>{osc.disconnect();env.disconnect();};};
 // Four original chord voicings, bass pulse and a bright syncopated motif.
 const chords=[[130.81,155.56,196,233.08],[103.83,130.81,155.56,196],[116.54,146.83,174.61,207.65],[98,123.47,146.83,174.61]];
 const schedule=()=>{if(!running||closed)return;while(next<context.currentTime+.12){
  const chord=chords[Math.floor(step/16)%4],beat=step%8;
  if(beat===0||beat===4)drum(next);
  if(step%2===0)tone(next,chord[0]/2,.22,.28,'triangle');
  if(beat===2||beat===6)tone(next,980,.045,.065,'triangle');
  if([0,3,6].includes(beat))tone(next,chord[[0,2,3][beat===0?0:beat===3?1:2]]*2,.16,.15,'triangle');
  if(step%16===0)chord.forEach(hz=>tone(next,hz,.65,.055,'sine'));
  step++;next+=60/112/2;
 }};
 async function unlock(){if(closed)throw new Error('Audio closed');await context.resume();if(context.state!=='running')throw new Error('Audio blocked by browser');}
 function stop(){running=false;if(timer!==undefined){window.clearInterval(timer);timer=undefined;}musicGain.gain.cancelScheduledValues(context.currentTime);musicGain.gain.setValueAtTime(.0001,context.currentTime);}
 return {
  async unlock(){await unlock();},
  async start(){await unlock();if(running)return;running=true;musicGain.gain.setValueAtTime(.32,context.currentTime);next=context.currentTime+.025;schedule();timer=window.setInterval(schedule,30);},
  stop,
  setVolume(value:number){master.gain.setTargetAtTime(Math.max(0,Math.min(1,value)),context.currentTime,.025);},
  cue(kind:'normal'|'award'='normal'){if(closed||context.state!=='running')return;const at=context.currentTime+.01;const notes=kind==='award'?[392,523.25,659.25]:[440,587.33];notes.forEach((hz,i)=>tone(at+i*.065,hz,.17,.25,'triangle',cueGain));},
  close(){stop();closed=true;void context.close().catch(()=>{});}
 };
}
