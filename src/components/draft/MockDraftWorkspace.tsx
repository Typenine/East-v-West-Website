'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {BoardPlayer} from './prospect-research-data';
import {availableBefore,editScenarioPick,undoScenarioPick,emptyWorkspace,fallbackOrder,getNextSlot,newScenario,normalizeOrder,overall,pickLabel,readWorkspace,slotKey,type MockSlot,type Workspace,type Scenario} from './mock-draft-workspace';
import {getTeamLogoPath} from '@/lib/utils/team-utils';
import Image from 'next/image';

const button='rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold transition hover:bg-[var(--surface-strong)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--accent)]';
const primary='rounded-lg border border-[var(--accent)] bg-[var(--accent)] px-3 py-2 text-xs font-bold text-white transition hover:opacity-85 disabled:opacity-40 disabled:cursor-not-allowed';
const field='min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm';
const positionStyles:Record<string,string>={QB:'bg-violet-500/15 text-violet-600 dark:text-violet-300',RB:'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',WR:'bg-blue-500/15 text-blue-700 dark:text-blue-300',TE:'bg-amber-500/15 text-amber-800 dark:text-amber-300'};
const sameTeam=(a:string,b:string)=>!!b&&a.trim().toLowerCase()===b.trim().toLowerCase();
const now=()=>new Date().toISOString();
function Position({pos}:{pos:string}){return <span className={'inline-flex w-8 shrink-0 items-center justify-center rounded py-1 text-[10px] font-extrabold '+(positionStyles[pos]||'bg-[var(--surface-strong)]')}>{pos}</span>;}
function TeamLogo({team}:{team:string}){const logo=!team||team.startsWith('Slot ')?null:getTeamLogoPath(team);return logo?<Image src={logo} alt="" width={26} height={26} unoptimized className="h-6 w-6 shrink-0 object-contain"/>:null;}
function getLabel(p:BoardPlayer){return p.consensusRanked?'#'+p.baselineRank:'WL';}

export default function MockDraftWorkspace({year,pool}:{year:number;pool:BoardPlayer[]}){
 const key='evw-manual-mocks-v1-'+year;
 const [workspace,setWorkspace]=useState<Workspace>(emptyWorkspace);
 const ref=useRef<Workspace>(workspace),loadError=useRef(false);
 const [ready,setReady]=useState(false),[storageStatus,setStorageStatus]=useState(''),[loadingOrder,setLoadingOrder]=useState(false),[orderStatus,setOrderStatus]=useState('');
 const [selectedKey,setSelectedKey]=useState('1.1'),[round,setRound]=useState(1),[query,setQuery]=useState(''),[position,setPosition]=useState('ALL'),[includeWatchlist,setIncludeWatchlist]=useState(false),[page,setPage]=useState(1),[mode,setMode]=useState<'build'|'compare'>('build'),[watchPick,setWatchPick]=useState(6),[compareQuery,setCompareQuery]=useState('');
 const [nameInput,setNameInput]=useState(''),[nameMode,setNameMode]=useState<'new'|'rename'|'copy'|null>(null);
 const poolRef=useRef<HTMLDivElement>(null);
 const playersById=useMemo(()=>new Map(pool.map(p=>[p.id,p])),[pool]);
 const commit=useCallback((next:Workspace)=>{
   ref.current=next;setWorkspace(next);
   if(loadError.current){setStorageStatus('Saved mock data could not be read. Changes are temporary; original browser data has not been overwritten.');return;}
   try{localStorage.setItem(key,JSON.stringify(next));setStorageStatus('Saved on this device');}catch{setStorageStatus('Not saved: browser storage is unavailable. Keep this tab open.');}
 },[key]);
 const refreshOrder=useCallback(async(signal?:AbortSignal)=>{
   setLoadingOrder(true);setOrderStatus('');
   try{
     const res=await fetch('/api/draft/next-order?season='+year,{cache:'no-store',signal});
     if(!res.ok)throw Error('Order unavailable');
     const body=await res.json();
     if(String(body.season)!==String(year)||!Array.isArray(body.roundsData))throw Error('Wrong class');
     const order=normalizeOrder(body.roundsData.flatMap((r:{picks?:unknown[]})=>Array.isArray(r.picks)?r.picks:[]));
     if(order.length!==48)throw Error('Incomplete order');
     if(signal?.aborted)return;
     commit({...ref.current,order,orderDate:now()});
     setOrderStatus('Projected order updated. All mock selections were kept at their pick numbers.');
   }catch{if(!signal?.aborted)setOrderStatus(ref.current.order.length?'Could not refresh. Your saved order is unchanged.':'League order unavailable. Showing numbered placeholders; refresh to load team owners.');}
   finally{if(!signal?.aborted)setLoadingOrder(false);}
 },[year,commit]);
 useEffect(()=>{
   const controller=new AbortController();
   let initial=emptyWorkspace();
   try{initial=readWorkspace(localStorage.getItem(key));loadError.current=false;setStorageStatus('Saved on this device');}
   catch{loadError.current=true;setStorageStatus('Could not read local storage. Existing data will not be overwritten.');}
   ref.current=initial;setWorkspace(initial);setReady(true);
   const active=initial.drafts.find(d=>d.id===initial.activeId)||initial.drafts[0];
   const slots=(initial.order.length?initial.order:fallbackOrder()).filter(p=>p.round<=active.rounds);
   const first=getNextSlot(slots,active.selections)||slots[0];
   if(first){setSelectedKey(slotKey(first));setRound(first.round);}
   if(!initial.order.length)void refreshOrder(controller.signal);
   return()=>controller.abort();
 },[key,refreshOrder]);
 const draft=workspace.drafts.find(d=>d.id===workspace.activeId)||workspace.drafts[0];
 const undoCount=draft.history?.length||0;
 const lastEdit=draft.history?.[undoCount-1];
 const slots=workspace.order.length?workspace.order:fallbackOrder();
 const shownSlots=slots.filter(p=>p.round<=draft.rounds);
 const selected=shownSlots.find(p=>slotKey(p)===selectedKey)||shownSlots[0];
 const selectedPlayer=selected?playersById.get(draft.selections[slotKey(selected)]):undefined;
 const teams=[...new Set(slots.map(p=>p.ownerTeam))].filter(t=>!t.startsWith('Slot ')).sort();
 const takenIds=new Set(Object.entries(draft.selections).filter(([k])=>k!==(selected?slotKey(selected):'')).map(([,id])=>id));
 const available=pool.filter(p=>!takenIds.has(p.id));
 const filtered=available.filter(p=>(includeWatchlist||!!query.trim()||p.consensusRanked)&&(position==='ALL'||p.pos===position)&&[p.name,p.college,p.pos].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const completed=shownSlots.filter(p=>!!draft.selections[slotKey(p)]).length;
 const ownSlots=shownSlots.filter(p=>sameTeam(p.ownerTeam,workspace.highlightTeam));
 const progress=Math.round(completed/Math.max(1,shownSlots.length)*100);
 function updateDraft(next:Scenario){const current=ref.current;commit({...current,drafts:current.drafts.map(d=>d.id===next.id?{...next,updatedAt:now()}:d)});}
 function selectSlot(p:MockSlot,scroll=false){setSelectedKey(slotKey(p));setRound(p.round);setPage(1);if(scroll&&window.innerWidth<1024)poolRef.current?.scrollIntoView({behavior:'smooth',block:'start'});}
 function selectScenario(id:string){const current=ref.current;const next=current.drafts.find(d=>d.id===id);if(!next)return;commit({...current,activeId:id});const relevant=slots.filter(p=>p.round<=next.rounds);const first=getNextSlot(relevant,next.selections)||relevant[0];if(first)selectSlot(first);setQuery('');setPosition('ALL');setPage(1);}
 function choose(id:string){
   if(!selected)return;
   const current=ref.current.drafts.find(d=>d.id===draft.id)||draft;
   const next=editScenarioPick(current,slotKey(selected),id);
   if(next===current)return;
   updateDraft(next);
   const following=getNextSlot(shownSlots,next.selections,overall(selected));if(following)selectSlot(following);
   setQuery('');setPage(1);
 }
 function removePick(p:MockSlot){
   const current=ref.current.drafts.find(d=>d.id===draft.id)||draft;
   const next=editScenarioPick(current,slotKey(p),null);
   if(next===current)return;
   updateDraft(next);selectSlot(p);setQuery('');
 }
 function undo(){
   const current=ref.current.drafts.find(d=>d.id===draft.id)||draft;
   const previous=undoScenarioPick(current);if(!previous)return;
   const changed=slots.find(p=>slotKey(p)===previous.key);
   updateDraft({...previous.draft,rounds:Math.max(previous.draft.rounds,changed?.round||1)});
   if(changed)selectSlot(changed);setQuery('');
 }
 function setRounds(n:number){updateDraft({...draft,rounds:n});if(round>n){setRound(n);const next=slots.find(p=>p.round===n);if(next)setSelectedKey(slotKey(next));}}
 function openName(kind:'new'|'rename'|'copy'){setNameMode(kind);setNameInput(kind==='rename'?draft.name:kind==='copy'?draft.name+' (copy)':'Mock '+(workspace.drafts.length+1));}
 function submitName(){const name=nameInput.trim().slice(0,70);if(!name||!nameMode)return;
   if(nameMode==='rename'){updateDraft({...draft,name});}
   else{const id=crypto.randomUUID();const fresh=newScenario(id,name,now());const next=nameMode==='copy'?{...fresh,rounds:draft.rounds,selections:{...draft.selections}}:fresh;commit({...ref.current,drafts:[...ref.current.drafts,next],activeId:id});const first=getNextSlot(slots.filter(p=>p.round<=next.rounds),next.selections)||slots[0];if(first)selectSlot(first);}
   setNameMode(null);setMode('build');
 }
 function deleteScenario(){if(workspace.drafts.length<=1||!window.confirm('Delete "'+draft.name+'"? Other mocks will be kept.'))return;const list=workspace.drafts.filter(d=>d.id!==draft.id);commit({...ref.current,drafts:list,activeId:list[0].id});const relevant=slots.filter(p=>p.round<=list[0].rounds);const first=getNextSlot(relevant,list[0].selections)||relevant[0];if(first)selectSlot(first);}
 if(!ready)return <div className="rounded-xl border border-[var(--border)] p-4 text-sm">Opening mock draft workspace…</div>;
 const editedSlot=lastEdit?slots.find(p=>slotKey(p)===lastEdit.key):undefined;
 const editedPlayer=lastEdit?playersById.get(draft.selections[lastEdit.key]||lastEdit.before[lastEdit.key]):undefined;
 const watched=slots.find(p=>overall(p)===watchPick);
 const comparison=workspace.drafts.map(s=>({scenario:s,...availableBefore(s.selections,slots,watchPick),pick:watched?s.selections[slotKey(watched)]:undefined}));
 const comparisonPlayers=(compareQuery.trim()?pool.filter(p=>[p.name,p.college,p.pos].join(' ').toLowerCase().includes(compareQuery.trim().toLowerCase())):pool.filter(p=>p.consensusRanked)).filter(p=>!!compareQuery.trim()||comparison.some(c=>!c.taken.has(p.id))).slice(0,30);
 return <section className="space-y-4">
  <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
   <div className="border-b border-[var(--border)] bg-[var(--surface-strong)] px-4 py-4 sm:px-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
     <div><div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[var(--muted)]">{year} rookie draft · Private workspace</div><h3 className="mt-1 text-xl font-black sm:text-2xl">Mock draft room</h3><p className="mt-1 text-xs text-[var(--muted)]">Your predictions, your selections. Pick for any team; consensus is only a reference.</p></div>
     <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"><span className="font-semibold">{storageStatus}</span><p className="mt-0.5 text-[var(--muted)]">Browser only · no team boards accessed</p></div>
    </div>
   </div>
   <div className="space-y-3 p-4 sm:px-5">
    <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold">Active mock<select aria-label="Active mock" className={field+' mt-1 block w-full'} value={draft.id} onChange={e=>selectScenario(e.target.value)}>{workspace.drafts.map(s=><option value={s.id} key={s.id}>{s.name} ({Object.keys(s.selections).length} picks)</option>)}</select></label><button className={primary} onClick={()=>openName('new')}>+ New mock</button><button className={button} onClick={()=>openName('copy')}>Duplicate</button><button className={button} onClick={()=>openName('rename')}>Rename</button><button className={button} disabled={workspace.drafts.length<=1} onClick={deleteScenario}>Delete</button></div>
    {nameMode&&<form className="flex flex-wrap items-end gap-2 rounded-lg border border-[var(--border)] p-3" onSubmit={e=>{e.preventDefault();submitName();}}><label className="min-w-[160px] flex-1 text-xs font-semibold">Mock name<input autoFocus className={field+' mt-1 block w-full'} maxLength={70} value={nameInput} onChange={e=>setNameInput(e.target.value)}/></label><button className={primary} disabled={!nameInput.trim()} type="submit">{nameMode==='rename'?'Save name':'Create mock'}</button><button type="button" className={button} onClick={()=>setNameMode(null)}>Cancel</button></form>}
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
     <div className="min-w-0"><p className="text-xs font-bold">{workspace.order.length?'Projected EvW draft order':'Illustrative draft slots'} {workspace.orderDate?'· '+new Date(workspace.orderDate).toLocaleDateString():''}</p><p className="text-[11px] text-[var(--muted)]">{orderStatus||(workspace.order.length?'Traded picks included. Order may change until finalized.':'Load the league order to display actual pick ownership.')}</p></div>
     <button className={button} disabled={loadingOrder} onClick={()=>void refreshOrder()}>{loadingOrder?'Loading…':workspace.order.length?'Refresh order':'Load league order'}</button>
    </div>
    <div className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">Highlight my team<select className={field+' mt-1 block max-w-full'} value={workspace.highlightTeam} onChange={e=>commit({...ref.current,highlightTeam:e.target.value})}><option value="">No team selected</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label><div className="min-w-[140px] flex-1"><div className="mb-1 flex justify-between gap-2 text-xs"><span className="font-semibold">{completed} of {shownSlots.length} picks</span><span className="text-[var(--muted)]">{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--surface-strong)]"><div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{width:progress+'%'}}/></div></div></div>
   </div>
  </div>
  <div className="flex gap-2" role="group" aria-label="Mock workspace view"><button aria-pressed={mode==='build'} className={mode==='build'?primary:button} onClick={()=>setMode('build')}>Build mock</button><button aria-pressed={mode==='compare'} className={mode==='compare'?primary:button} onClick={()=>setMode('compare')}>Compare scenarios ({workspace.drafts.length})</button></div>
  {mode==='build'?<>
   {workspace.highlightTeam&&<div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"><TeamLogo team={workspace.highlightTeam}/><span className="text-xs font-bold">My picks</span>{ownSlots.length?ownSlots.map(p=><button key={slotKey(p)} onClick={()=>selectSlot(p,true)} className={button+' '+(slotKey(p)===selectedKey?'border-[var(--accent)] text-[var(--accent)]':'')}>{pickLabel(p)} {draft.selections[slotKey(p)]?'· '+(playersById.get(draft.selections[slotKey(p)])?.name||'Saved player'):''}</button>):<span className="text-xs text-[var(--muted)]">No picks in the selected rounds.</span>}</div>}
   <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
    <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
     <div className="border-b border-[var(--border)] p-3 sm:p-4"><div className="flex items-center justify-between gap-2"><h4 className="font-bold">Draft board</h4><label className="flex items-center gap-2 text-xs">Rounds<select aria-label="Number of rounds" className={field+' py-1'} value={draft.rounds} onChange={e=>setRounds(Number(e.target.value))}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label></div><p className="mt-1 text-xs text-[var(--muted)]">Select any pick, then choose a prospect. Filled picks have a Remove button. You can undo your last change above the player list.</p><div className="mt-3 grid grid-cols-4 gap-1">{[1,2,3,4].slice(0,draft.rounds).map(n=><button className={button+' '+(round===n?'border-[var(--accent)] text-[var(--accent)]':'')} key={n} aria-pressed={round===n} onClick={()=>{setRound(n);const next=slots.find(p=>p.round===n&&!draft.selections[slotKey(p)])||slots.find(p=>p.round===n);if(next)selectSlot(next);}}>R{n} <span className="text-[10px] opacity-70">{slots.filter(p=>p.round===n&&draft.selections[slotKey(p)]).length}/12</span></button>)}</div></div>
     <div className="divide-y divide-[var(--border)]">{shownSlots.filter(p=>p.round===round).map(p=>{const k=slotKey(p),id=draft.selections[k],player=playersById.get(id),active=k===slotKey(selected),mine=sameTeam(p.ownerTeam,workspace.highlightTeam);return <div key={k} className="flex items-stretch"><button type="button" aria-pressed={active} aria-label={pickLabel(p)+' '+p.ownerTeam+(player?' '+player.name:' empty')} onClick={()=>selectSlot(p,true)} className={'flex min-w-0 flex-1 items-center gap-2 border-l-[3px] px-3 py-3 text-left transition hover:bg-[var(--surface-strong)] '+(active?'border-l-[var(--accent)] bg-[var(--surface-strong)]':mine?'border-l-emerald-500':'border-l-transparent')}><span className={'w-9 shrink-0 text-xs font-black tabular-nums '+(active?'text-[var(--accent)]':'')}>{pickLabel(p)}</span><TeamLogo team={p.ownerTeam}/><span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold text-[var(--muted)]">{p.ownerTeam}{mine?' · MY PICK':''}</span><span className={'block truncate text-sm '+(id?'font-bold':'text-[var(--muted)]')}>{player?.name||(id?'Saved player (not in current pool)':'Select prospect')}</span>{p.originalTeam&&!sameTeam(p.originalTeam,p.ownerTeam)&&<span className="block truncate text-[10px] text-[var(--muted)]">via {p.originalTeam}</span>}</span>{player?<Position pos={player.pos}/>:<span className="shrink-0 text-xs text-[var(--muted)]">{active?'Selecting':'+'}</span>}</button>{id&&<div className="flex shrink-0 items-center pr-2"><button type="button" className={button+' text-red-600 dark:text-red-300'} aria-label={'Remove pick '+pickLabel(p)+(player?' '+player.name:'')} onClick={()=>removePick(p)}>Remove</button></div>}</div>;})}</div>
     <div className="flex flex-wrap gap-2 border-t border-[var(--border)] p-3"><button className={button} disabled={!undoCount} onClick={undo}>Undo last selection</button><button className={button} disabled={!draft.selections[slotKey(selected)]} onClick={()=>removePick(selected)}>Clear selected pick</button></div>
    </div>
    <div ref={poolRef} className="min-w-0 scroll-mt-24 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:sticky lg:top-4">
     <div className="border-b border-[var(--border)] bg-[var(--surface-strong)] p-3 sm:p-4"><div className="flex items-center gap-3"><div className="rounded-lg border border-[var(--accent)] px-3 py-2 text-center"><p className="text-[10px] font-bold uppercase text-[var(--muted)]">Pick</p><p className="text-lg font-black text-[var(--accent)]">{selected?pickLabel(selected):'–'}</p></div><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{completed===shownSlots.length?'Mock complete':'Make a selection'}</p><div className="flex items-center gap-2"><TeamLogo team={selected?.ownerTeam||''}/><h4 className="truncate font-bold">{selected?.ownerTeam||'Select a pick'}</h4></div><p className="text-xs text-[var(--muted)]">{selectedPlayer?'Replacing '+selectedPlayer.name:'Choose an available player below.'}</p></div></div></div>
     <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] p-3"><div className="min-w-0 flex-1 text-xs" role="status" aria-live="polite">{editedSlot?<><span className="font-semibold">Last change: {pickLabel(editedSlot)}</span>{editedPlayer?' · '+editedPlayer.name:''}</>:<span className="text-[var(--muted)]">Select or remove a pick to begin undo history.</span>}</div><button type="button" className={button+' border-[var(--accent)] text-[var(--accent)]'} disabled={!undoCount} onClick={undo}>Undo last pick</button>{selected&&draft.selections[slotKey(selected)]&&<button type="button" className={button+' text-red-600 dark:text-red-300'} onClick={()=>removePick(selected)}>Remove current pick</button>}</div>
     <div className="space-y-2 border-b border-[var(--border)] p-3"><div className="flex items-center justify-between"><h4 className="text-sm font-bold">Available prospects</h4><span className="text-xs text-[var(--muted)]">{filtered.length} shown · {available.length} total</span></div><input aria-label="Search available prospects" className={field+' w-full'} placeholder="Search player, school or position…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/><div className="flex flex-wrap gap-1">{['ALL','QB','RB','WR','TE'].map(p=><button key={p} aria-pressed={position===p} className={button+' '+(position===p?'border-[var(--accent)] text-[var(--accent)]':'')} onClick={()=>{setPosition(p);setPage(1);}}>{p==='ALL'?'All':p}</button>)}<button className={button+' '+(includeWatchlist?'border-[var(--accent)] text-[var(--accent)]':'')} aria-pressed={includeWatchlist} onClick={()=>{setIncludeWatchlist(x=>!x);setPage(1);}}>{includeWatchlist?'Watchlist included':'Include watchlist'}</button></div></div>
     <div className="divide-y divide-[var(--border)] max-h-[32rem] overflow-y-auto">{filtered.slice(0,page*20).map(p=><button key={p.id} disabled={selectedPlayer?.id===p.id} aria-label={'Select '+p.name+' at '+(selected?pickLabel(selected):'selected pick')} className="flex w-full items-center gap-2 px-3 py-3 text-left transition hover:bg-[var(--surface-strong)] disabled:opacity-50" onClick={()=>choose(p.id)}><span className="w-8 shrink-0 text-center text-xs font-bold text-[var(--muted)]">{getLabel(p)}</span><Position pos={p.pos}/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{p.name}</span><span className="block truncate text-[11px] text-[var(--muted)]">{p.college} · {p.consensusRanked?'Consensus '+p.averageRank?.toFixed(1):'Watchlist'}</span></span><span className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs font-semibold text-[var(--accent)]">{selectedPlayer?.id===p.id?'Selected':'Pick'}</span></button>)}{!filtered.length&&<p className="p-4 text-sm text-[var(--muted)]">No available prospects match. Try a different filter or include the watchlist.</p>}</div>
     {filtered.length>page*20&&<div className="border-t border-[var(--border)] p-2 text-center"><button className={button} onClick={()=>setPage(n=>n+1)}>Show more prospects ({filtered.length-page*20} remaining)</button></div>}
    </div>
   </div>
   </>:<div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
    <div><h4 className="text-lg font-bold">Who is available at your pick?</h4><p className="mt-1 text-xs text-[var(--muted)]">Compare your saved scenarios. Availability is calculated from your selections before the chosen slot, not a prediction from private boards belonging to other teams.</p></div>
    <label className="block text-xs font-semibold">Target pick<select className={field+' mt-1 block w-full sm:w-auto'} value={watchPick} onChange={e=>setWatchPick(Number(e.target.value))}>{slots.map(p=><option key={slotKey(p)} value={overall(p)}>{pickLabel(p)} · {p.ownerTeam}</option>)}</select></label>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{comparison.map(c=><div key={c.scenario.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] p-3"><p className="truncate font-bold">{c.scenario.name}</p><p className="mt-1 text-[11px] text-[var(--muted)]">{c.unfilled?c.unfilled+' earlier picks unfilled; availability is provisional':'All earlier picks filled'}</p><p className="mt-3 text-[10px] font-bold uppercase text-[var(--muted)]">Projected selection</p><p className="font-semibold">{c.pick?(playersById.get(c.pick)?.name||'Saved prospect'):'Not selected'}</p><p className="mt-3 text-[10px] font-bold uppercase text-[var(--muted)]">Best remaining by consensus</p>{pool.filter(p=>p.consensusRanked&&!c.taken.has(p.id)).slice(0,5).map(p=><div className="mt-1 flex items-center gap-2 text-xs" key={p.id}><span className="w-7 text-[var(--muted)]">#{p.baselineRank}</span><Position pos={p.pos}/><span className="truncate font-medium">{p.name}</span></div>)}</div>)}</div>
    <input aria-label="Find prospect across mocks" className={field+' w-full sm:max-w-sm'} value={compareQuery} placeholder="Find prospect across scenarios…" onChange={e=>setCompareQuery(e.target.value)}/>
    <div className="overflow-x-auto"><table className="w-full min-w-[320px] text-left text-xs"><thead><tr className="border-b border-[var(--border)]"><th className="p-2">Prospect</th>{comparison.map(c=><th key={c.scenario.id} className="min-w-[110px] p-2">{c.scenario.name}</th>)}</tr></thead><tbody>{comparisonPlayers.map(p=><tr className="border-b border-[var(--border)]" key={p.id}><td className="p-2 font-semibold">{p.name}<span className="ml-1 text-[10px] text-[var(--muted)]">{p.pos}</span></td>{comparison.map(c=><td key={c.scenario.id} className="p-2">{c.taken.has(p.id)?<span className="text-[var(--muted)]">Taken</span>:c.unfilled?<span className="text-amber-700 dark:text-amber-300">Possible</span>:<span className="text-emerald-700 dark:text-emerald-300 font-bold">Available</span>}</td>)}</tr>)}</tbody></table>{!comparisonPlayers.length&&<p className="p-3 text-sm text-[var(--muted)]">No matching prospects found.</p>}</div>
    <p className="text-[11px] text-[var(--muted)]">Taken means selected before the target slot. Possible means an earlier slot is unfilled. Available means the player is still on the board after every earlier slot has been filled.</p>
   </div>}
  <p className="text-[11px] text-[var(--muted)]">Mocks are stored only in this browser, by draft class. They do not change the league draft or any personal prospect board. Anyone using this same browser profile can see them; they do not sync across devices. Refreshing order updates team ownership by pick number while preserving selections. Reducing the number of rounds hides, rather than deletes, later picks.</p>
 </section>;
}
