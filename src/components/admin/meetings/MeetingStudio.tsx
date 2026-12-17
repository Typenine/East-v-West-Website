'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import SectionHeader from '@/components/ui/SectionHeader';
import CreatePollWizard from '@/components/admin/votes/CreatePollWizard';
import { initialBuilderState, newQuestion, type BuilderState, type AdminPollEntry, type Suggestion } from '@/components/admin/votes/types';
import { upcomingBallot, endorsementCount, proposalTitle } from '@/lib/votes/ballot-queue';

type Vote = {question:string;options:string[]};
type Item = {id:string;title:string;duration:number;category:string;notes:string;suggestionId:string|null;disposition:string;preparedVote:Vote|null;onBallot:boolean};
type MeetingResult = {question:string;options:string[];tally:Record<string,number>;total:number};
type Draft = {id:string;title:string;items:Item[];source?:'league'|'test';results?:MeetingResult[]};
const STORAGE='evw-meeting-studio-v1';
const makeItem=(title=''):Item=>({id:crypto.randomUUID(),title,duration:300,category:'General',notes:'',suggestionId:null,disposition:'pending',preparedVote:null,onBallot:false});
const fresh=():Draft=>({id:crypto.randomUUID(),title:'EvW League Meeting',items:[]});
const field='w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]';
const btn='rounded-md border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed';
const primary=btn+' bg-blue-700 text-white border-blue-600 hover:bg-blue-600';
const card='rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3';
function normalize(value:unknown):Draft {
  if(!value||typeof value!=='object')throw new Error('Invalid meeting file.');
  const v=value as Record<string,unknown>;
  const raw=Array.isArray(v.items)?v.items:Array.isArray(v.agenda)?v.agenda:null;
  if(!raw||raw.length>100)throw new Error('Invalid agenda (maximum 100 items).');
  const items=raw.map((entry):Item=>{
    if(!entry||typeof entry!=='object')throw new Error('Invalid agenda item.');
    const x=entry as Record<string,unknown>;
    const text=(key:string,max:number)=>typeof x[key]==='string'?(x[key] as string).slice(0,max):'';
    const d=Number(x.duration??x.durationSec??300);
    const pv=x.preparedVote as Partial<Vote>|null|undefined;
    const preparedVote=pv&&typeof pv.question==='string'&&Array.isArray(pv.options)?{question:pv.question.slice(0,300),options:pv.options.filter(o=>typeof o==='string').slice(0,10).map(o=>o.slice(0,100))}:null;
    return {id:crypto.randomUUID(),title:text('title',200),duration:Number.isFinite(d)?Math.min(86400,Math.max(0,Math.floor(d))):300,category:text('category',100),notes:text('notes',4000),suggestionId:typeof x.suggestionId==='string'&&/^[0-9a-f-]{36}$/i.test(x.suggestionId)?x.suggestionId:null,disposition:['pending','ballot','clarify','tabled','discussed'].includes(String(x.disposition))?String(x.disposition):'pending',preparedVote,onBallot:Boolean(x.onBallot)};
  });
  const results:MeetingResult[]=Array.isArray(v.results)?v.results.slice(0,100).flatMap((entry:unknown)=>{if(!entry||typeof entry!=='object')return [];const q=entry as Partial<MeetingResult>;if(typeof q.question!=='string'||!Array.isArray(q.options)||!q.options.every(o=>typeof o==='string')||!q.tally||typeof q.tally!=='object')return [];const options=q.options.slice(0,10).map(o=>o.slice(0,100));const tally=Object.fromEntries(options.map((_,i)=>[String(i),Math.max(0,Math.min(12,Math.floor(Number(q.tally?.[String(i)])||0)))]));return [{question:q.question.slice(0,300),options,tally,total:Object.values(tally).reduce((a,b)=>a+b,0)}];}):[];
  return {id:crypto.randomUUID(),title:typeof v.title==='string'?v.title.slice(0,200):'EvW League Meeting',items,source:v.source==='test'?'test':v.source==='league'?'league':undefined,results};
}
function proposalItem(s:Suggestion,onBallot:boolean):Item {
  return {...makeItem(proposalTitle(s).slice(0,200)),duration:600,category:(s.category||'Proposal').slice(0,100),notes:s.content.slice(0,4000),suggestionId:s.id,onBallot,preparedVote:{question:'Advance this proposal to a formal ballot?',options:['Yes','No','Abstain']}};
}
function download(draft:Draft) {
  const blob=new Blob([JSON.stringify({version:1,title:draft.title,items:draft.items,source:draft.source},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='evw-meeting-agenda.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function MeetingStudio(){
  const [draft,setDraft]=useState<Draft|null>(null);
  const [saved,setSaved]=useState<Draft[]>([]);
  const [undo,setUndo]=useState<Draft[]>([]);
  const [suggestions,setSuggestions]=useState<Suggestion[]>([]);
  const [polls,setPolls]=useState<AdminPollEntry[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [filter,setFilter]=useState('eligible');
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [expanded,setExpanded]=useState<string[]>([]);
  const [seed,setSeed]=useState<BuilderState|null>(null);
  const [drag,setDrag]=useState<string|null>(null);
  const [pasteOpen,setPasteOpen]=useState(false);
  const [pastedRecord,setPastedRecord]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const handoffDone=useRef(false);
  const [hydrated,setHydrated]=useState(false);
  useEffect(()=>{try{const data=JSON.parse(localStorage.getItem(STORAGE)||'{}');const active=data.active?normalize(data.active):fresh();setDraft(active);setSaved(Array.isArray(data.saved)?data.saved.slice(0,30).map((x:unknown)=>normalize(x)):[]);}catch{setDraft(fresh());}setHydrated(true);},[]);
  useEffect(()=>{if(hydrated&&draft){try{localStorage.setItem(STORAGE,JSON.stringify({active:draft,saved}));}catch{setError('Browser storage is full or unavailable. Export your agenda to keep a copy.');}}},[hydrated,draft,saved]);
  async function reload(){
    setLoading(true);setError('');
    try {const [s,p]=await Promise.all([fetch('/api/suggestions',{cache:'no-store'}),fetch('/api/admin/votes',{cache:'no-store'})]);if(!s.ok||!p.ok)throw new Error('Could not load the league suggestions and ballot queue.');const a=await s.json(),b=await p.json();if(!Array.isArray(a)||!Array.isArray(b))throw new Error('Invalid league data.');setSuggestions(a.filter((x:Suggestion)=>!x.status||x.status==='open'));setPolls(b);}catch(e){setError(e instanceof Error?e.message:'Unable to load league data.');}finally{setLoading(false);}
  }
  useEffect(()=>{void reload();},[]);
  useEffect(()=>{
    if(!hydrated||!draft||loading||error||handoffDone.current)return;
    const url=new URL(window.location.href);
    const requested=url.searchParams.get('importBallot');
    if(!requested)return;
    const ballot=upcomingBallot(suggestions,polls.map(x=>x.poll));
    const seen=new Set(draft.items.map(i=>i.suggestionId));
    const items=ballot.filter(s=>(requested==='all'||s.id===requested)&&!seen.has(s.id)).map(s=>proposalItem(s,true));
    if(draft.items.length+items.length>100){setError('Adding these proposals would exceed the 100-item agenda limit.');return;}
    handoffDone.current=true;
    if(items.length){setUndo(old=>[...old.slice(-29),draft]);setDraft({...draft,items:[...draft.items,...items]});}
    setNotice(items.length?'Added '+items.length+' ballot proposal(s).':'No new ballot proposals to add.');
    url.searchParams.delete('importBallot');
    window.history.replaceState(null,'',url.pathname+url.search+url.hash);
  },[draft,hydrated,loading,error,suggestions,polls]);
  if(!draft)return <div className="p-6">Loading Meeting Studio…</div>;
  const queue=upcomingBallot(suggestions,polls.map(x=>x.poll),true);
  const memberQueue=upcomingBallot(suggestions,polls.map(x=>x.poll));
  const memberEligible=new Set(memberQueue.map(s=>s.id));
  const eligible=new Set(queue.map(x=>x.id));
  const imported=new Set(draft.items.map(x=>x.suggestionId));
  const available=suggestions.filter(s=>!imported.has(s.id)&&(filter!=='eligible'||eligible.has(s.id))&&[proposalTitle(s),s.category,s.content,s.proposerTeam].join(' ').toLowerCase().includes(search.toLowerCase()));
  const total=draft.items.reduce((sum,i)=>sum+i.duration,0);
  const marked=draft.items.filter(x=>x.disposition==='ballot'&&x.suggestionId);
  const ready=draft.source==='test'?[]:marked.filter(x=>eligible.has(x.suggestionId!));
  function commit(next:Draft){setUndo(old=>[...old.slice(-29),draft!]);setDraft(next);}
  function edit(id:string,patch:Partial<Item>){commit({...draft!,items:draft!.items.map(x=>x.id===id?{...x,...patch}:x)});}
  function move(id:string,target:number){const list=[...draft!.items],idx=list.findIndex(x=>x.id===id);if(idx<0||target<0||target>=list.length||idx===target)return;const [item]=list.splice(idx,1);list.splice(target,0,item);commit({...draft!,items:list});}
  function add(title=''){if(draft!.items.length>=100)return;const i=makeItem(title);commit({...draft!,items:[...draft!.items,i]});setExpanded(old=>[...old,i.id]);}
  function importSuggestions(ids:string[]){const byId=new Map(suggestions.map(s=>[s.id,s]));const seen=new Set(imported);const items:Item[]=[];for(const id of ids){const s=byId.get(id);if(!s||seen.has(id))continue;seen.add(id);items.push(proposalItem(s,memberEligible.has(id)));}if(draft!.items.length+items.length>100){setError('Adding these proposals would exceed the 100-item agenda limit.');return;}if(items.length)commit({...draft!,items:[...draft!.items,...items]});setSelected([]);setNotice(items.length?'Added '+items.length+' proposal(s) to the agenda.':'No new proposals to add.');}
  function saveTemplate(){if(!draft!.title.trim())return;setSaved(old=>[...old.filter(x=>x.title!==draft!.title),{...draft!,id:crypto.randomUUID()}].slice(-30));setNotice('Saved in this browser.');}
  function exportAgenda(){if(!draft!.title.trim()||draft!.items.some(i=>!i.title.trim()||i.preparedVote&&(!i.preparedVote.question.trim()||i.preparedVote.options.length<2||i.preparedVote.options.some(o=>!o.trim())||new Set(i.preparedVote.options.map(o=>o.trim())).size!==i.preparedVote.options.length))){setError('Give every item a title and every prepared vote a question and at least two distinct choices.');return;}download(draft!);setNotice('Agenda exported. Import this file in the Discord Activity Manage panel.');}
  function prepareBallot(){if(loading||!ready.length)return;const questions=ready.map(i=>({...newQuestion('yes_no'),text:i.title,description:i.notes,linkedSuggestionId:i.suggestionId!,thresholdType:'majority'}));setSeed({...initialBuilderState(),title:draft!.title+' • Formal ballot',questions:questions as BuilderState['questions']});}
  return <div className="container mx-auto max-w-7xl px-4 py-6 space-y-4">
    <SectionHeader title="Meeting Studio"/>
    <div className="flex flex-wrap items-center gap-2"><p className="flex-1 text-sm text-[var(--muted)]">Prepare league meetings here, run them in Discord, then bring approved proposals back to the official ballot builder.</p><Link className={btn} href="/admin/votes">Votes Admin</Link><Link className={btn} href="/admin/suggestions">Suggestions</Link></div>
    {error&&<p role="alert" className="rounded border border-red-500/50 bg-red-500/10 p-3 text-sm">{error}</p>}{notice&&<p role="status" className="rounded border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">{notice}</p>}
    {seed?<div className={card}><h2 className="text-xl font-semibold">Review formal ballot</h2><p className="text-sm text-[var(--muted)]">The existing ballot builder handles thresholds, eligibility and publication. Save as a draft until you are ready to publish.</p><CreatePollWizard suggestions={suggestions} suggestionsLoading={loading} initialState={seed} onCancel={()=>setSeed(null)} onCreated={()=>{setSeed(null);setNotice('Ballot saved. Manage it in Votes Admin.');void reload();}}/></div>:
    <>
    <section className={card}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase text-[var(--muted)]">Agenda preparation</p><p className="text-2xl font-bold tabular-nums">{Math.floor(total/3600)}h {Math.floor(total%3600/60)}m <span className="text-sm font-normal text-[var(--muted)]">· {draft.items.length} items</span></p></div><div className="flex flex-wrap gap-2"><button className={btn} onClick={()=>{if(confirm('Start a new agenda? Export or save the current agenda first.'))commit(fresh());}}>New</button><button className={btn} disabled={!undo.length} onClick={()=>{const prior=undo[undo.length-1];if(prior){setDraft(prior);setUndo(old=>old.slice(0,-1));}}}>Undo</button><button className={btn} onClick={saveTemplate}>Save template</button><button className={primary} disabled={loading||!!error} onClick={()=>importSuggestions(memberQueue.map(s=>s.id))}>Import Upcoming Ballot</button><button className={btn} onClick={exportAgenda}>Export to Discord</button><button className={btn} onClick={()=>file.current?.click()}>Import agenda / meeting record</button><button className={btn} onClick={()=>setPasteOpen(v=>!v)}>Paste meeting record</button><input type="file" hidden ref={file} accept=".json,application/json" onChange={async e=>{try{const f=e.target.files?.[0];if(!f)return;if(f.size>1000000)throw new Error('Meeting file is too large.');const next=normalize(JSON.parse(await f.text()));commit(next);setNotice('Meeting file loaded. Review any items marked for the ballot.');}catch(err){setError(err instanceof Error?err.message:'Invalid file.');}finally{e.target.value='';}}}/></div></div>
    {pasteOpen&&<section className="space-y-2 rounded-lg border border-[var(--border)] p-3"><h3 className="font-semibold">Import copied meeting record</h3><p className="text-sm text-[var(--muted)]">In Discord, select Export meeting record, then Copy meeting record. Paste the contents below. This loads the record into your current studio; Undo restores your previous agenda.</p><textarea className={field+' font-mono'} rows={7} value={pastedRecord} onChange={e=>setPastedRecord(e.target.value)} placeholder="Paste copied meeting record here" aria-label="Meeting record JSON" maxLength={1000000}/><div className="flex flex-wrap gap-2"><button className={primary} disabled={!pastedRecord.trim()} onClick={()=>{try{setError('');const next=normalize(JSON.parse(pastedRecord));commit(next);setPastedRecord('');setPasteOpen(false);setNotice('Meeting record imported. Review completed votes and proposal dispositions.');}catch(err){setError(err instanceof Error?err.message:'Invalid meeting record.');}}}>Import pasted record</button><button className={btn} onClick={()=>{setPasteOpen(false);setPastedRecord('');}}>Cancel</button></div></section>}
    <label className="block text-sm font-medium">Meeting name<input className={field} value={draft.title} maxLength={200} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    {saved.length>0&&<div className="flex flex-wrap gap-2"><span className="self-center text-xs text-[var(--muted)]">Saved templates (this browser)</span>{saved.map(t=><div key={t.id} className="flex"><button className={btn} onClick={()=>{if(confirm('Load saved template?'))commit({...t,id:crypto.randomUUID(),items:t.items.map(i=>({...i,id:crypto.randomUUID()}))});}}>{t.title}</button><button className={btn} aria-label={'Delete '+t.title} onClick={()=>setSaved(old=>old.filter(x=>x.id!==t.id))}>×</button></div>)}</div>}</section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className={card}><div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Agenda</h2><button className={primary} onClick={()=>add()} disabled={draft.items.length>=100}>+ Add item</button></div><div className="flex flex-wrap gap-2">{['Opening remarks','League finances','Rule changes','Open discussion','Adjournment'].map(t=><button key={t} className={btn} onClick={()=>add(t)}>{t}</button>)}</div>
      {!draft.items.length&&<p className="py-5 text-center text-sm text-[var(--muted)]">Add an item or import a league proposal.</p>}
      {draft.items.map((item,index)=>{const open=expanded.includes(item.id);return <article key={item.id} className="rounded-lg border border-[var(--border)] p-3 space-y-2" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)move(drag,index);setDrag(null);}}><div className="flex items-center gap-2"><button type="button" className="cursor-grab text-[var(--muted)] px-1" draggable onDragStart={e=>{setDrag(item.id);e.dataTransfer.setData('text/plain',item.id);}} onDragEnd={()=>setDrag(null)} title="Drag to reorder">⠿</button><span className="text-xs tabular-nums text-[var(--muted)]">{index+1}</span><input aria-label={'Item '+(index+1)+' title'} className={field+' min-w-0 flex-1'} value={item.title} placeholder="Agenda item" maxLength={200} onChange={e=>edit(item.id,{title:e.target.value})}/><label className="flex items-center gap-1 text-xs"><input aria-label="Minutes" type="number" min={0} max={1440} step="0.5" className={field+' !w-20'} value={item.duration/60} onChange={e=>edit(item.id,{duration:Math.round(Math.min(1440,Math.max(0,Number(e.target.value)||0))*60)})}/>min</label></div>
      <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-[var(--muted)]">{item.suggestionId?'Linked proposal':'Manual item'}{item.preparedVote?' · Prepared vote':''}</span><button className={btn} onClick={()=>setExpanded(old=>open?old.filter(id=>id!==item.id):[...old,item.id])}>{open?'Hide details':'Details'}</button><button className={btn} disabled={index===0} onClick={()=>move(item.id,index-1)}>Up</button><button className={btn} disabled={index===draft.items.length-1} onClick={()=>move(item.id,index+1)}>Down</button><button className={btn} disabled={draft.items.length>=100||!!item.suggestionId} onClick={()=>{const items=[...draft.items];items.splice(index+1,0,{...item,id:crypto.randomUUID()});commit({...draft,items});}}>Duplicate</button><button className={btn} onClick={()=>commit({...draft,items:draft.items.filter(x=>x.id!==item.id)})}>Remove</button></div>
      {open&&<div className="space-y-2"><label className="block text-sm">Category / section<input className={field} value={item.category} maxLength={100} onChange={e=>edit(item.id,{category:e.target.value})}/></label><label className="block text-sm">Discussion notes<textarea className={field} rows={3} value={item.notes} maxLength={4000} onChange={e=>edit(item.id,{notes:e.target.value})}/></label>{item.suggestionId&&<label className="block text-sm">Meeting disposition<select className={field} value={item.disposition} onChange={e=>edit(item.id,{disposition:e.target.value})}><option value="pending">Pending</option><option value="ballot">Advance to formal ballot</option><option value="clarify">Needs clarification</option><option value="tabled">Tabled</option><option value="discussed">Discussed</option></select></label>}
      {!item.preparedVote?<button className={btn} onClick={()=>edit(item.id,{preparedVote:{question:item.title,options:['Yes','No','Abstain']}})}>+ Prepare meeting vote</button>:<div className="rounded-md border border-[var(--border)] p-3 space-y-2"><div className="flex justify-between"><h3 className="font-semibold">Prepared meeting vote</h3><button className={btn} onClick={()=>edit(item.id,{preparedVote:null})}>Remove vote</button></div><input className={field} value={item.preparedVote.question} maxLength={300} placeholder="Question" onChange={e=>edit(item.id,{preparedVote:{...item.preparedVote!,question:e.target.value}})}/><div className="flex flex-wrap gap-2">{[['Yes','No','Abstain'],['Yes','No'],['','']].map((opts,i)=><button className={btn} key={i} onClick={()=>edit(item.id,{preparedVote:{...item.preparedVote!,options:opts}})}>{i===2?'Custom choices':opts.join(' / ')}</button>)}</div>{item.preparedVote.options.map((choice,i)=><div className="flex gap-2" key={i}><input className={field} value={choice} maxLength={100} placeholder={'Choice '+(i+1)} onChange={e=>edit(item.id,{preparedVote:{...item.preparedVote!,options:item.preparedVote!.options.map((o,j)=>j===i?e.target.value:o)}})}/><button className={btn} disabled={item.preparedVote!.options.length<=2} onClick={()=>edit(item.id,{preparedVote:{...item.preparedVote!,options:item.preparedVote!.options.filter((_,j)=>j!==i)}})}>Remove</button></div>)}<button className={btn} disabled={item.preparedVote.options.length>=10} onClick={()=>edit(item.id,{preparedVote:{...item.preparedVote!,options:[...item.preparedVote!.options,'']}})}>+ Choice</button><p className="text-xs text-[var(--muted)]">One vote per team; individual choices discarded when the vote closes.</p></div>}</div>}</article>;})}</section>
      <aside className="space-y-4"><section className={card}><div className="flex items-center justify-between"><h2 className="text-xl font-semibold">League suggestions</h2><button className={btn} disabled={loading} onClick={()=>void reload()}>Refresh</button></div><input className={field} placeholder="Search title, team or category" value={search} onChange={e=>setSearch(e.target.value)}/><select className={field} value={filter} onChange={e=>{setFilter(e.target.value);setSelected([]);}}><option value="eligible">Ballot eligible ({queue.length})</option><option value="all">All active suggestions</option></select><div className="flex flex-wrap gap-2"><button className={btn} disabled={loading} onClick={()=>setSelected(available.map(s=>s.id))}>Select visible</button><button className={primary} disabled={loading||!selected.length} onClick={()=>importSuggestions(selected)}>Import {selected.length} selected</button></div><div className="max-h-[65vh] overflow-auto space-y-2">{loading?<p>Loading league proposals…</p>:available.map(s=><label key={s.id} className="flex items-start gap-3 rounded-lg border border-[var(--border)] p-3"><input type="checkbox" className="mt-1" checked={selected.includes(s.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,s.id]:old.filter(id=>id!==s.id))}/><span className="min-w-0"><strong className="block text-sm">{proposalTitle(s)}</strong><span className="block text-xs text-[var(--muted)]">{s.category||'Proposal'} · {s.proposerTeam||'League'} · {endorsementCount(s)} endorsements</span><span className={'text-xs '+(eligible.has(s.id)?'text-emerald-400':'text-[var(--muted)]')}>{eligible.has(s.id)?'Ballot eligible':'Discussion only'}</span></span></label>)}{!loading&&!available.length&&<p className="text-sm text-[var(--muted)]">No matching proposals to import.</p>}</div></section>
      <section className={card}><h2 className="text-xl font-semibold">Formal ballot handoff</h2>{draft.source==='test'&&<p className="rounded border border-amber-500/50 bg-amber-500/10 p-2 text-sm">Test-server record: official ballot creation is disabled.</p>}<p className="text-sm text-[var(--muted)]">Import the meeting record after your Discord meeting. Only proposals you marked for a formal ballot and that are still eligible will be offered to the official builder.</p><p className="text-sm">{ready.length} eligible · {marked.length-ready.length} blocked or already scheduled</p>{marked.map(i=><div key={i.id} className="flex justify-between gap-2 text-sm"><span>{i.title}</span><span className={eligible.has(i.suggestionId!)?'text-emerald-400':'text-amber-400'}>{draft.source!=='test'&&eligible.has(i.suggestionId!)?'Ready':'Review'}</span></div>)}<button className={primary} disabled={loading||!ready.length} onClick={prepareBallot}>Review formal draft ballot</button></section>{!!draft.results?.length&&<section className={card}><h2 className="text-xl font-semibold">Meeting vote results</h2>{draft.results.map((v,i)=><div key={i} className="rounded border border-[var(--border)] p-3"><p className="font-medium">{v.question}</p>{v.options.map((o,j)=><div key={j} className="flex justify-between text-sm"><span>{o}</span><span>{v.tally[String(j)]}</span></div>)}<p className="text-xs text-[var(--muted)]">{v.total} votes</p></div>)}</section>}</aside>
    </div></>}
  </div>;
}
