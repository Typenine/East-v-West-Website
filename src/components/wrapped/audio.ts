// Original, synthesized four-beat sound bed. No external tracks or streaming.
export function createWrappedAudio(){
 const AudioContextCtor=window.AudioContext;if(!AudioContextCtor)return null;
 const context=new AudioContextCtor();const gain=context.createGain();gain.gain.value=.075;gain.connect(context.destination);
 let timer:number|undefined,beat=0;
 const tone=(hz:number,length:number,volume:number,type:OscillatorType='sine')=>{const osc=context.createOscillator(),env=context.createGain();osc.type=type;osc.frequency.value=hz;env.gain.setValueAtTime(volume,context.currentTime);env.gain.exponentialRampToValueAtTime(.001,context.currentTime+length);osc.connect(env);env.connect(gain);osc.start();osc.stop(context.currentTime+length);};
 const tick=()=>{const bass=[55,55,65.406,49][Math.floor(beat/4)%4];tone(bass,.22,.8,'triangle');if(beat%2===0)tone(bass*4,.14,.22,'sine');beat++;};
 return {async start(){await context.resume();if(timer===undefined){tick();timer=window.setInterval(tick,375);}},stop(){if(timer!==undefined){window.clearInterval(timer);timer=undefined;}},cue(){void context.resume().then(()=>tone(330,.12,.25,'triangle')).catch(()=>{});},close(){if(timer!==undefined)window.clearInterval(timer);void context.close().catch(()=>{});}};
}
