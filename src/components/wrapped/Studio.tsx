'use client';
import './wrapped.css';
import { useEffect,useRef,useState,useCallback } from 'react';
import { createScenes,editionKey,validateEdition,type Edition,type SavedEdition,type Scene,type Snapshot,type Layout } from '@/lib/wrapped/model';
import { buildTemplate,generateEdition,TEMPLATES,templateUnavailableReason,replaceSceneMetric } from '@/lib/wrapped/library';
import Player from './Player';
import SceneView,{layoutFor} from './SceneView';

const button='rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold disabled:opacity-40';
const primary='rounded-lg bg-[#0b5f98] px-4 py-2 font-bold text-white disabled:opacity-40';
type HistoryItem=Pick<SavedEdition['history'][number],'revision'|'updatedAt'>;
type Workspace={edition:Edition;revision:number;history:HistoryItem[];publishedAt:string|null;dirty:boolean};
type ServerSaved={edition:Edition;revision:number;history:HistoryItem[];publishedAt:string|null;updatedAt:string};
const legacyKey='evw-wrapped-studio-draft-v1';
const api=(season:string,key:string)=>'/api/admin/wrapped/editions?season='+encodeURIComponent(season)+'&edition='+encodeURIComponent(key);
const target=(e:Edition)=>api(e.snapshot.season,editionKey(e.teamId));
const publicPath=(e:Edition)=>'/wrapped/'+e.snapshot.season+(e.teamId===undefined?'':'/'+e.teamId);
const uid=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2);
async function jsonFetch(url:string,body?:unknown){const response=await fetch(url,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error(result.error||'Request failed');return result;}
const msg=(e:unknown)=>e instanceof Error?e.message:'Unexpected error';
const workspace=(saved:ServerSaved):Workspace=>({edition:saved.edition,revision:saved.revision,history:saved.history,publishedAt:saved.publishedAt,dirty:false});
const fresh=(snapshot:Snapshot,teamId?:number):Workspace=>({edition:{snapshot,teamId,scenes:generateEdition(snapshot,teamId)},revision:0,history:[],publishedAt:null,dirty:true});
function downloadJson(e:Edition){const url=URL.createObjectURL(new Blob([JSON.stringify(e,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='evw-wrapped-'+e.snapshot.season+'-'+editionKey(e.teamId)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function layoutChoices(s:Scene):Layout[]{const layouts:Layout[]=s.metric==='weekly'?['grid']:s.rows?['bars','grid','podium']:s.opponent?['duel']:s.series&&s.value?['split','ring','number','award']:s.series?['line','columns','timeline']:s.value?['number','award','record']:['cover','closing','quote'];return [...new Set([layoutFor(s),...layouts])];}
function rebuildSavedScene(x:Scene,s:Snapshot,teamId?:number):Scene{
 const metric=x.metric??x.id,base=buildTemplate(metric,s,teamId);
 if(!base)return x;
 const layout=metric==='weekly'?'grid':layoutChoices(base).includes(layoutFor(x))?layoutFor(x):layoutFor(base);
 const caption=metric==='weekly'&&(x.caption==='Highest team score each week'||x.caption===s.teams.find(t=>t.id===teamId)?.brand.name)?base.caption:x.caption;
 const title=metric==='player'&&x.title==='PLAYER SPOTLIGHT'||metric==='rookie'&&x.title==='ROOKIE IMPACT'?base.title:x.title;
 return {...base,id:x.id,metric,title,caption,layout,seconds:x.seconds,animation:x.animation??base.animation,transition:x.transition??base.transition,note:x.note,color:x.color};
}
export default function Studio({seasons}:{seasons:string[]}){
 const [season,setSeason]=useState(seasons[0]),[state,setState]=useState<Workspace|null>(null),[selected,setSelected]=useState(''),[status,setStatus]=useState('Choose a season to start.'),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[blocked,setBlocked]=useState(false),[preview,setPreview]=useState(false),[previewFrom,setPreviewFrom]=useState(0),[library,setLibrary]=useState(false),[category,setCategory]=useState('All'),[historyOpen,setHistoryOpen]=useState(false),[legacy,setLegacy]=useState(false);
 const stateRef=useRef<Workspace|null>(null),pending=useRef<Promise<boolean>|null>(null),undoRef=useRef<Edition[]>([]),redoRef=useRef<Edition[]>([]),drag=useRef<string|null>(null);
 const put=useCallback((w:Workspace|null)=>{stateRef.current=w;setState(w);},[]);
 useEffect(()=>{try{setLegacy(!!localStorage.getItem(legacyKey));}catch{}},[]);
 const edit=useCallback((e:Edition,remember=true)=>{const w=stateRef.current;if(!w)return;if(remember){undoRef.current=[...undoRef.current,w.edition].slice(-60);redoRef.current=[];}put({...w,edition:e,dirty:true});setStatus('Unsaved changes');},[put]);
 const saveNow=useCallback(async():Promise<boolean>=>{
   if(pending.current){const ok=await pending.current;if(!ok)return false;if(!stateRef.current?.dirty)return true;}
   const w=stateRef.current;if(!w||!w.dirty)return true;
   setSaving(true);setStatus('Saving to your admin workspace…');
   const promise=(async()=>{try{
     const response=await jsonFetch(target(w.edition),{action:'save',revision:w.revision,edition:w.edition});const saved=response.saved as ServerSaved;
     const current=stateRef.current;
     if(current&&target(current.edition)===target(w.edition)){const unchanged=current.edition===w.edition;put({...current,revision:saved.revision,history:saved.history,publishedAt:saved.publishedAt,dirty:!unchanged});setStatus(unchanged?'Saved to server · revision '+saved.revision:'New changes pending');}
     setBlocked(false);return true;
   }catch(e){setStatus('Not saved: '+msg(e)+'. Use Download backup to preserve your edits.');setBlocked(true);return false;}finally{setSaving(false);}})();
   pending.current=promise;const ok=await promise;if(pending.current===promise)pending.current=null;return ok;
 },[put]);
 useEffect(()=>{if(!state?.dirty||blocked||busy||saving)return;const timer=window.setTimeout(()=>void saveNow(),1600);return()=>window.clearTimeout(timer);},[state,blocked,busy,saving,saveNow]);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(stateRef.current?.dirty){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
 const load=async(y:string,key:string,initial?:Edition)=>{
   if(busy)return;setBusy(true);setStatus('Loading edition…');
   try{
     if(stateRef.current?.dirty){if(!await saveNow())return;if(stateRef.current?.dirty)throw new Error('Save outstanding changes before switching editions');}
     const response=await jsonFetch(api(y,key));let w:Workspace;
     if(response.saved){w=workspace(response.saved);if(initial&&window.confirm('Replace this edition with the imported draft?')){w={...w,edition:initial,dirty:true};}}
     else if(initial){w={edition:initial,revision:0,history:[],publishedAt:null,dirty:true};}
     else{const existing=stateRef.current?.edition.snapshot;const snapshot=existing?.season===y?existing:await jsonFetch('/api/admin/wrapped?season='+encodeURIComponent(y)) as Snapshot;w=fresh(snapshot,key==='league'?undefined:Number(key));}
     const original=w.edition;
     let snapshot=original.snapshot,extraFailed=false;
     if(!snapshot.extra?.players||!snapshot.extra?.transactions||!snapshot.extra?.historical){
       setStatus('Loading player, transaction and historical statistics…');
       try{snapshot={...snapshot,extra:{...snapshot.extra,...await jsonFetch('/api/admin/wrapped/extra?season='+snapshot.season+'&throughWeek='+snapshot.throughWeek)}};}catch{extraFailed=true;}
     }
     const scenes=response.saved||initial?original.scenes.map(x=>rebuildSavedScene(x,snapshot,original.teamId)):generateEdition(snapshot,original.teamId);
     const edition={...original,snapshot,scenes};
     w={...w,edition,dirty:w.dirty||JSON.stringify(edition)!==JSON.stringify(original)};
     put(w);undoRef.current=[];redoRef.current=[];setSelected(w.edition.scenes[0]?.id??'');setSeason(y);setBlocked(false);setStatus(extraFailed?'Additional statistics unavailable; retry Load additional data.':w.dirty?'Draft updated · autosaving':'Loaded server revision '+w.revision);
   }catch(e){setStatus('Unable to open edition: '+msg(e));}finally{setBusy(false);}
 };
 const refresh=async(extended:boolean)=>{
   const w=stateRef.current;if(!w||busy)return;
   setBusy(true);setStatus(extended?'Loading additional statistics…':'Refreshing finalized season data…');
   try{
     const next:Snapshot=extended?{...w.edition.snapshot,extra:{...w.edition.snapshot.extra,...await jsonFetch('/api/admin/wrapped/extra?season='+w.edition.snapshot.season+'&throughWeek='+w.edition.snapshot.throughWeek)}}:await jsonFetch('/api/admin/wrapped?season='+w.edition.snapshot.season);
     const s=w.edition.snapshot,teamId=w.edition.teamId;
     if(!extended&&s.extra&&next.throughWeek===s.throughWeek)next.extra=s.extra;
     if(!extended&&s.extra&&next.throughWeek!==s.throughWeek){next.extra=await jsonFetch('/api/admin/wrapped/extra?season='+next.season+'&throughWeek='+next.throughWeek);}
     const scenes=w.edition.scenes.map(x=>{const metric=x.metric??x.id;const old=buildTemplate(metric,s,teamId)??createScenes(s,teamId).find(a=>a.id===metric);const updated=buildTemplate(metric,next,teamId);if(!updated){if(old)throw new Error('The refreshed data cannot rebuild '+x.title+'. Existing draft kept.');return x;}return {...updated,id:x.id,metric,title:old&&x.title===old.title?updated.title:x.title,caption:old&&x.caption===old.caption?updated.caption:x.caption,seconds:x.seconds,layout:metric==='weekly'?'grid':layoutChoices(updated).includes(layoutFor(x))?layoutFor(x):layoutFor(updated),animation:x.animation??updated.animation,transition:x.transition??updated.transition,note:x.note,color:x.color};});
     edit({...w.edition,snapshot:next,scenes});setStatus(extended?'Additional data loaded. New templates are available.':'Snapshot refreshed; scene edits retained.');
   }catch(e){setStatus(msg(e));}finally{setBusy(false);}
 };
 const e=state?.edition,s=e?.snapshot,scene=e?.scenes.find(x=>x.id===selected)??e?.scenes[0];
 const patch=(p:Partial<Scene>)=>{if(!e||!scene)return;edit({...e,scenes:e.scenes.map(x=>x.id===scene.id?{...x,...p}:x)});};
 const insert=(id:string)=>{if(!e||e.scenes.length>=60)return;const template=buildTemplate(id,e.snapshot,e.teamId);if(!template)return;const newScene={...template,id:uid(),metric:id};const i=e.scenes.findIndex(x=>x.id===scene?.id);const scenes=[...e.scenes];scenes.splice(i+1,0,newScene);edit({...e,scenes});setSelected(newScene.id);setLibrary(false);};
 const remove=()=>{if(!e||!scene||e.scenes.length===1)return;const i=e.scenes.findIndex(x=>x.id===scene.id),scenes=e.scenes.filter(x=>x.id!==scene.id);edit({...e,scenes});setSelected(scenes[Math.min(i,scenes.length-1)].id);};
 const duplicate=()=>{if(!e||!scene||e.scenes.length>=60)return;const x={...scene,id:uid()};const scenes=[...e.scenes];scenes.splice(scenes.findIndex(a=>a.id===scene.id)+1,0,x);edit({...e,scenes});setSelected(x.id);};
 const move=(from:string,to:string)=>{if(!e||from===to)return;const items=[...e.scenes],i=items.findIndex(x=>x.id===from),j=items.findIndex(x=>x.id===to);if(i<0||j<0)return;items.splice(j,0,items.splice(i,1)[0]);edit({...e,scenes:items});};
 const undo=()=>{if(!e)return;const past=undoRef.current.pop();if(past){redoRef.current.push(e);edit(past,false);}};
 const redo=()=>{if(!e)return;const next=redoRef.current.pop();if(next){undoRef.current.push(e);edit(next,false);}};
 const changeMetric=(id:string)=>{if(!e||!scene)return;const x=replaceSceneMetric(scene,id,e.snapshot,e.teamId);if(x!==scene)edit({...e,scenes:e.scenes.map(old=>old.id===scene.id?x:old)});};
 const openPreview=(from:number)=>{setPreviewFrom(from);setPreview(true);};
 const restore=async(revision:number)=>{if(!e||!window.confirm('Restore revision '+revision+' as a new draft?'))return;setBusy(true);try{const response=await jsonFetch(target(e)+'&version='+revision);edit(validateEdition(response.edition));setHistoryOpen(false);}catch(err){setStatus(msg(err));}finally{setBusy(false);}};
 const publish=async(action:'publish'|'unpublish')=>{
   const w=stateRef.current;if(!w||busy)return;
   if(!window.confirm(action==='publish'?'Publish this exact edition for league members?':'Unpublish this edition? Its public link will stop working.'))return;
   setBusy(true);try{if(!await saveNow())return;const current=stateRef.current;if(!current||current.dirty)throw new Error('Save all changes first');const response=await jsonFetch(target(current.edition),{action,revision:current.revision});put({...current,publishedAt:response.publishedAt});setStatus(action==='publish'?'Published. Public link is ready.':'Unpublished. Draft preserved.');}catch(err){setStatus(msg(err));}finally{setBusy(false);}
 };
 const generateAll=async()=>{if(!s||busy||!window.confirm('Create missing team drafts for all 12 franchises? Existing team editions will not be replaced.'))return;setBusy(true);try{if(!await saveNow())return;let count=0;for(const team of s.teams){const url=api(s.season,String(team.id));const result=await jsonFetch(url);if(result.saved)continue;await jsonFetch(url,{action:'save',revision:0,edition:{snapshot:s,teamId:team.id,scenes:generateEdition(s,team.id),music:e?.music,sound:e?.sound}});count++;setStatus('Created '+count+' missing team editions…');}setStatus('Team generation complete: '+count+' new drafts. Existing drafts preserved.');}catch(err){setStatus('Generation stopped: '+msg(err)+'. Previously saved editions remain available.');}finally{setBusy(false);}};
 const importEdition=async(raw:string)=>{try{const parsed=validateEdition(JSON.parse(raw));await load(parsed.snapshot.season,editionKey(parsed.teamId),parsed);}catch(err){setStatus('Import failed: '+msg(err));}};
 const filtered=TEMPLATES.filter(t=>category==='All'||t.category===category);
 return <div className="mx-auto max-w-[1500px] px-3 py-6 space-y-4">
 <header className="rounded-2xl p-5 text-white flex flex-wrap items-center justify-between gap-3" style={{background:'linear-gradient(130deg,#08111f,#0b5f98 65%,#be161e)'}}><div><p className="text-xs font-bold tracking-widest">EAST V. WEST / ADMIN</p><h1 className="text-3xl font-black">Wrapped Studio</h1><p className="text-sm">Build, preview and publish season stories.</p></div><div className="flex flex-wrap gap-2">{e&&<><button className="rounded-lg border border-white/50 px-3 py-2" onClick={()=>openPreview(0)}>Preview all</button><button className="rounded-lg bg-white text-[#08111f] px-3 py-2 font-bold" disabled={saving||busy||!state?.dirty} onClick={()=>void saveNow()}>Save now</button></>}</div></header>
 <section className="ws-panel space-y-3"><div className="flex flex-wrap gap-3 items-end"><label className="ws-field">Season<select value={season} disabled={busy} onChange={ev=>setSeason(ev.target.value)}>{seasons.map(y=><option key={y}>{y}</option>)}</select></label><button className={button} disabled={busy} onClick={()=>void load(season,'league')}>Open season</button>{s&&<label className="ws-field">Edition<select disabled={busy} value={editionKey(e?.teamId)} onChange={ev=>void load(s.season,ev.target.value)}><option value="league">League-wide</option>{s.teams.map(t=><option key={t.id} value={t.id}>{t.brand.name}</option>)}</select></label>}{s&&<><button className={button} disabled={busy} onClick={()=>void refresh(false)}>Refresh scores</button><button className={button} disabled={busy} onClick={()=>void refresh(true)}>Load additional data</button><button className={button} disabled={busy} onClick={generateAll}>Generate team drafts</button></>}</div>
 <div className="flex flex-wrap items-center justify-between gap-2"><p role="status" className="text-sm">{status}</p>{s&&<p className="text-xs opacity-80">{s.season} · Week {s.throughWeek}/{s.regularWeeks} · {s.matches.length} matchups · {state?.publishedAt?'Published':'Private draft'}</p>}</div>{s&&s.throughWeek<s.regularWeeks&&<p className="text-sm text-amber-600">Regular season in progress. Publishing is disabled until all weeks are finalized.</p>}{s?.extra?.warnings?.map(w=><p className="text-xs text-amber-600" key={w}>{w}</p>)}
 <div className="flex flex-wrap gap-2">{legacy&&<button className={button} disabled={busy} onClick={()=>{const raw=localStorage.getItem(legacyKey);if(raw)void importEdition(raw);}}>Import previous browser draft</button>}<label className={button+' cursor-pointer'}>Import backup<input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={ev=>{const file=ev.target.files?.[0];if(file)void file.text().then(importEdition);ev.target.value='';}}/></label>{e&&<><button className={button} onClick={()=>downloadJson(e)}>Download backup</button><button className={button} disabled={busy||saving} onClick={()=>setHistoryOpen(v=>!v)}>Version history</button></>}</div>
 {historyOpen&&state&&<div className="border-t border-[var(--border)] pt-3 space-y-2"><h3 className="font-bold">Previous server revisions</h3>{state.history.length?state.history.map(h=><div key={h.revision} className="flex justify-between items-center gap-2 text-sm"><span>Revision {h.revision} · {new Date(h.updatedAt).toLocaleString()}</span><button disabled={busy} className={button} onClick={()=>void restore(h.revision)}>Restore</button></div>):<p className="text-sm">No earlier revisions yet.</p>}</div>}
 </section>
 {e&&scene&&state&&s&&<>
 <div className="ws-workspace">
 <aside className="ws-panel space-y-3"><div className="flex items-center justify-between"><h2 className="font-bold">Scenes</h2><span className="text-xs opacity-80">{e.scenes.length} · {e.scenes.reduce((n,x)=>n+x.seconds,0)}s</span></div><div className="flex gap-2"><button className={button} disabled={!undoRef.current.length||busy} onClick={undo}>Undo</button><button className={button} disabled={!redoRef.current.length||busy} onClick={redo}>Redo</button></div><div className="space-y-2">{e.scenes.map((x,i)=><div key={x.id} draggable={!busy} onDragStart={()=>{drag.current=x.id;}} onDragOver={ev=>ev.preventDefault()} onDrop={ev=>{ev.preventDefault();if(drag.current)move(drag.current,x.id);drag.current=null;}} className="ws-scene-item" data-active={x.id===scene.id}><span className="text-xs opacity-70">{String(i+1).padStart(2,'0')}</span><button disabled={busy} onClick={()=>setSelected(x.id)}><strong className="text-sm">{x.title}</strong><small>{layoutFor(x)} · {x.seconds}s</small></button></div>)}</div><button className={primary+' w-full'} disabled={busy||e.scenes.length>=60} onClick={()=>setLibrary(v=>!v)}>{library?'Close library':'+ Add scene'}</button></aside>
 <section className="ws-panel space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Live preview</h2><button className={button} onClick={()=>openPreview(e.scenes.findIndex(x=>x.id===scene.id))}>Play from here</button></div><div className="ws-mini-canvas"><SceneView key={scene.id+':'+layoutFor(scene)+':'+scene.animation+':'+scene.transition} snapshot={s} scene={scene}/></div><p className="text-xs text-center opacity-75">Same visual renderer as the published presentation.</p></section>
 <aside className="ws-panel space-y-3"><h2 className="font-bold">Scene settings</h2><fieldset disabled={busy} className="space-y-3"><label className="ws-field">Data source<select value={scene.metric??scene.id} onChange={ev=>changeMetric(ev.target.value)}>{!TEMPLATES.some(t=>t.id===(scene.metric??scene.id))&&<option value={scene.metric??scene.id}>Imported scene</option>}{TEMPLATES.map(t=><option disabled={!buildTemplate(t.id,s,e.teamId)} key={t.id} value={t.id}>{t.name}{!buildTemplate(t.id,s,e.teamId)?' · '+templateUnavailableReason(t.id,s,e.teamId):''}</option>)}</select></label><label className="ws-field">Visual layout<select value={layoutFor(scene)} onChange={ev=>patch({layout:ev.target.value as Layout})}>{layoutChoices(scene).map(x=><option key={x}>{x}</option>)}</select></label><label className="ws-field">Title<input value={scene.title} maxLength={100} onChange={ev=>patch({title:ev.target.value})}/></label><label className="ws-field">Caption<textarea rows={3} value={scene.caption} maxLength={300} onChange={ev=>patch({caption:ev.target.value})}/></label><label className="ws-field">Optional note<input value={scene.note??''} maxLength={180} onChange={ev=>patch({note:ev.target.value})}/></label><label className="ws-field">Animation<select value={scene.animation??'pop'} onChange={ev=>patch({animation:ev.target.value as Scene['animation']})}>{['pop','slide','fade','count'].map(x=><option key={x}>{x}</option>)}</select></label><label className="ws-field">Transition<select value={scene.transition??'slide'} onChange={ev=>patch({transition:ev.target.value as Scene['transition']})}>{['slide','fade','zoom'].map(x=><option key={x}>{x}</option>)}</select></label><label className="ws-field">Autoplay seconds<input type="number" min={3} max={30} value={scene.seconds} onChange={ev=>patch({seconds:Math.max(3,Math.min(30,Number(ev.target.value)||3))})}/></label><label className="ws-field">Brand accent override<input type="color" value={scene.color??scene.brand?.primary??s.league.primary} onChange={ev=>patch({color:ev.target.value})}/></label><button className={button} onClick={()=>patch({color:undefined})}>Restore automatic colors</button><div className="flex flex-wrap gap-2"><button className={button} disabled={e.scenes[0].id===scene.id} onClick={()=>move(scene.id,e.scenes[e.scenes.findIndex(x=>x.id===scene.id)-1].id)}>Move up</button><button className={button} disabled={e.scenes[e.scenes.length-1].id===scene.id} onClick={()=>move(scene.id,e.scenes[e.scenes.findIndex(x=>x.id===scene.id)+1].id)}>Move down</button><button className={button} disabled={e.scenes.length>=60} onClick={duplicate}>Duplicate</button><button className={button} disabled={e.scenes.length===1} onClick={remove}>Remove</button></div></fieldset></aside>
 </div>
 {library&&<section className="ws-panel space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><h2 className="font-bold">Scene library · {TEMPLATES.length} templates</h2><label className="ws-field">Category<select value={category} onChange={ev=>setCategory(ev.target.value)}>{['All',...new Set(TEMPLATES.map(t=>t.category))].map(x=><option key={x}>{x}</option>)}</select></label></div><div className="ws-library">{filtered.map(t=>{const ready=!!buildTemplate(t.id,s,e.teamId);return <button disabled={!ready||busy||e.scenes.length>=60} key={t.id} onClick={()=>insert(t.id)}><strong>{t.name}</strong><small>{t.category} · {t.layout}</small><small>{ready?t.description:templateUnavailableReason(t.id,s,e.teamId)}</small></button>;})}</div></section>}
 <section className="ws-panel space-y-3"><h2 className="font-bold">Sound and publication</h2><div className="flex flex-wrap gap-4 text-sm"><label><input type="checkbox" checked={!!e.music} disabled={busy} onChange={ev=>edit({...e,music:ev.target.checked})}/> Original synthesized music</label><label><input type="checkbox" checked={!!e.sound} disabled={busy} onChange={ev=>edit({...e,sound:ev.target.checked})}/> Scene sound effects</label></div><p className="text-xs opacity-75">Sound is opt-in during playback. No paid audio service. Images can be exported from the player.</p><div className="flex flex-wrap items-center gap-2"><button className={primary} disabled={busy||saving||s.throughWeek!==s.regularWeeks} onClick={()=>void publish('publish')}>{state.publishedAt?'Publish revised edition':'Publish edition'}</button>{state.publishedAt&&<><a href={publicPath(e)} target="_blank" rel="noreferrer" className={button}>Open public link</a><button className={button} onClick={()=>{void navigator.clipboard.writeText(location.origin+publicPath(e)).then(()=>setStatus('Public link copied.')).catch(()=>setStatus('Copy the link from Open public link.'));}}>Copy link</button><button className={button} disabled={busy||saving} onClick={()=>void publish('unpublish')}>Unpublish</button></>}</div><p className="text-xs opacity-75">Published editions are frozen. Draft edits do not change the public version until explicitly republished.</p></section>
 </>}
 {preview&&e&&<Player snapshot={e.snapshot} scenes={e.scenes} music={e.music} sound={e.sound} initialIndex={previewFrom} onClose={()=>setPreview(false)}/>}
 </div>;
}
