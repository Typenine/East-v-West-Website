'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, ChevronUp, Columns3, Eye, EyeOff, GripVertical, History, Plus, RotateCcw, Save, Search, Tag, Undo2, X } from 'lucide-react';

const BOARD_API_URL = '/api/team-prospect-draftboard';
const BOARD_VERSION = '2027-regular-season-v8';
const COMPATIBLE_BOARD_VERSIONS = new Set(['2027-preseason-v2','2027-regular-season-v1','2027-regular-season-v2','2027-regular-season-v3','2027-regular-season-v4','2027-regular-season-v5','2027-regular-season-v6','2027-regular-season-v7', BOARD_VERSION]);


const FLAG_COLORS = {
  unlikely: '#9a7300',
  noFit: '#b42318',
  target: '#067647',
};

const POS_COLORS: Record<string, string> = { QB: '#b42318', RB: '#8a6b00', WR: '#175cd3', TE: '#067647' };
import {type BoardPlayer,type ProspectTrend,baselineFor,rankedLimitFor,metrics,savedOrderFor,savedProspectValue} from './prospect-research-data';
import ProspectResearch from './ProspectResearch';
type BoardTier = { id: string; label: string; startRank: number; color?: string };
type MoveLogEntry = { id: string; playerId: string; playerName: string; fromRank: number; toRank: number; at: number };

type SavedBoard = {
  boardVersion?: string;
  orderIds?: string[];
  tiers?: BoardTier[];
  collapsedTierIds?: string[];
  changeLog?: MoveLogEntry[];
  unlikely?: Record<string, boolean>;
  noFit?: Record<string, boolean>;
  target?: Record<string, boolean>;
  notes?: Record<string, string>;
};

const DEFAULT_TIERS: BoardTier[] = [
  { id:'tier-1', label:'Blue Chip', startRank:1, color:'#7c3aed' },
  { id:'tier-2', label:'Early 1st', startRank:6, color:'#2563eb' },
  { id:'tier-3', label:'Mid / Late 1st', startRank:16, color:'#0891b2' },
  { id:'tier-4', label:'2nd Round', startRank:31, color:'#059669' },
  { id:'tier-5', label:'3rd / 4th Round', startRank:51, color:'#d97706' },
  { id:'watchlist', label:'Watchlist', startRank:76, color:'#64748b' },
];

function cloneTiers(year=2027) { return DEFAULT_TIERS.map((tier) => tier.id==='watchlist'?{...tier,startRank:rankedLimitFor(year)+1}:{...tier}).filter(t=>t.startRank<=baselineFor(year).length); }
function normalizeTiers(tiers: BoardTier[]) {
  const used = new Set<number>();
  return tiers
    .map((tier) => ({ ...tier, startRank:Math.max(1,Math.min(250,Math.round(Number(tier.startRank)||1))), label:tier.label.trim() || 'Untitled Tier', color:/^#[0-9a-fA-F]{6}$/.test(tier.color||'') ? tier.color : '#64748b' }))
    .sort((a,b)=>a.startRank-b.startRank)
    .filter((tier) => { if(used.has(tier.startRank)) return false; used.add(tier.startRank); return true; });
}
function applySavedTiers(saved: SavedBoard | null,year:number) {
  return saved?.tiers?.length ? normalizeTiers(saved.tiers) : cloneTiers(year);
}
function getTierForRank(tiers: BoardTier[], rank: number) {
  const sorted=normalizeTiers(tiers);
  return [...sorted].reverse().find((tier)=>tier.startRank<=rank) || sorted[0];
}

function cloneInitial(year:number) { return baselineFor(year).map((p) => ({ ...p, strengths:[...p.strengths], concerns:[...p.concerns] })); }

function applySavedBoard(saved: SavedBoard | null,year:number): BoardPlayer[] {
  let players = cloneInitial(year);
  if (!saved) return players;
  const order=savedOrderFor(year,saved);
  const canUseSavedOrder=order.length>0&&(year===2027?!!saved.boardVersion&&COMPATIBLE_BOARD_VERSIONS.has(saved.boardVersion):saved.boardVersion==='2028-v1');
  if (canUseSavedOrder) {
    const byId = new Map(players.map((p) => [p.id,p]));
    const ordered = order.map((id) => byId.get(String(id))).filter(Boolean) as BoardPlayer[];
    const seen = new Set(ordered.map((p) => p.id));
    players = [...ordered, ...players.filter((p) => !seen.has(p.id))];
  }
  return players.map((p) => ({ ...p, target:!!savedProspectValue(saved.target,p.id), unlikely:!!savedProspectValue(saved.unlikely,p.id), noFit:!!savedProspectValue(saved.noFit,p.id), userNote:savedProspectValue(saved.notes,p.id) || '' }));
}

function serialize(players: BoardPlayer[], tiers: BoardTier[], changeLog: MoveLogEntry[],year:number) {
  const target:Record<string,boolean> = {}, unlikely:Record<string,boolean> = {}, noFit:Record<string,boolean> = {}, notes:Record<string,string> = {};
  players.forEach((p) => { if(p.target) target[p.id]=true; if(p.unlikely) unlikely[p.id]=true; if(p.noFit) noFit[p.id]=true; if(p.userNote?.trim()) notes[p.id]=p.userNote.trim(); });
  return { boardVersion:year===2028?'2028-v1':BOARD_VERSION, orderIds:players.map((p)=>p.id), tiers:normalizeTiers(tiers), changeLog:changeLog.slice(0,20), target, unlikely, noFit, notes };
}

function Trend({trend}:{trend:ProspectTrend}) {
  if(trend==='up') return <span className="font-bold" style={{color:FLAG_COLORS.target}}>↑ Rising</span>;
  if(trend==='down') return <span className="font-bold" style={{color:FLAG_COLORS.noFit}}>↓ Falling</span>;
  return <span className="text-[var(--muted)]">→ Baseline</span>;
}


function RankEditor({rank,maxRank,onCommit}:{rank:number;maxRank:number;onCommit:(rank:number)=>void}) {
  const [value,setValue]=useState(String(rank));
  useEffect(()=>setValue(String(rank)),[rank]);
  const commit=()=>{ const next=Math.max(1,Math.min(maxRank,Math.round(Number(value)||rank))); setValue(String(next)); onCommit(next); };
  return <input
    aria-label={`Rank ${rank}`}
    inputMode="numeric"
    value={value}
    onChange={(e)=>setValue(e.target.value.replace(/\D/g,'').slice(0,3))}
    onBlur={commit}
    onKeyDown={(e)=>{ if(e.key==='Enter'){ e.currentTarget.blur(); } if(e.key==='Escape'){ setValue(String(rank)); e.currentTarget.blur(); } }}
    className="w-12 rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] px-1.5 py-1.5 text-center text-sm font-black tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--accent)_18%,transparent)]"
  />;
}

function flagStyle(p:BoardPlayer): React.CSSProperties {
  if(p.target) return { background:'color-mix(in srgb, #067647 9%, var(--surface))', borderColor:'color-mix(in srgb, #067647 32%, var(--border))' };
  if(p.unlikely) return { background:'color-mix(in srgb, #9a7300 9%, var(--surface))', borderColor:'color-mix(in srgb, #9a7300 32%, var(--border))' };
  if(p.noFit) return { background:'color-mix(in srgb, #b42318 8%, var(--surface))', borderColor:'color-mix(in srgb, #b42318 30%, var(--border))' };
  return { background:'var(--surface)', borderColor:'var(--border)' };
}

export default function TeamProspectDraftboard(){
 const [year,setYear]=useState(2027);const [view,setView]=useState<'research'|'personal'>('research'); const [unsaved,setUnsaved]=useState(false); const canLeave=()=>!unsaved||window.confirm('Discard unsaved personal board changes?');
 return <div className="space-y-4"><div className="flex flex-wrap gap-2">{[2027,2028].map(y=><button key={y} onClick={()=>{if(y!==year&&canLeave()){setUnsaved(false);setYear(y);}}} className={'rounded-lg border px-4 py-2 text-sm font-bold '+(year===y?'border-[var(--accent)] text-[var(--accent)]':'border-[var(--border)]')}>{y} class</button>)}<button onClick={()=>{if(view!=='research'&&canLeave()){setUnsaved(false);setView('research');}}} className={'rounded-lg border px-4 py-2 text-sm font-bold '+(view==='research'?'border-[var(--accent)] text-[var(--accent)]':'border-[var(--border)]')}>EvW rankings & mock</button><button onClick={()=>setView('personal')} className={'rounded-lg border px-4 py-2 text-sm font-bold '+(view==='personal'?'border-[var(--accent)] text-[var(--accent)]':'border-[var(--border)]')}>My board</button></div>{view==='research'?<ProspectResearch key={year} year={year}/>:<PersonalBoard key={year} year={year} onDirty={setUnsaved}/>}</div>;
}
function PersonalBoard({year,onDirty}:{year:number;onDirty:(dirty:boolean)=>void}) {
  const RANKED_LIMIT=rankedLimitFor(year); const total=baselineFor(year).length;
  const [players,setPlayers] = useState<BoardPlayer[]>(()=>cloneInitial(year));
  const [loading,setLoading] = useState(true);
  const [saveStatus,setSaveStatus] = useState('');
  const [expandedId,setExpandedId] = useState<string|null>(null);
  const [search,setSearch] = useState('');
  const [position,setPosition] = useState('ALL');
  const [poolView,setPoolView] = useState<'ranked'|'watchlist'|'all'|'new'>('ranked');
  const [hideNoFit,setHideNoFit] = useState(false);
  const [tiers,setTiers] = useState<BoardTier[]>(()=>cloneTiers(year));
  const [collapsedTierIds,setCollapsedTierIds] = useState<string[]>([]);
  const [sortMode,setSortMode] = useState<'board'|'position'>('board');
  const [compareIds,setCompareIds] = useState<string[]>([]);
  const [changeLog,setChangeLog] = useState<MoveLogEntry[]>([]);
  const [showChangeLog,setShowChangeLog] = useState(false);
  const [showTierEditor,setShowTierEditor] = useState(false);
  const [draggedId,setDraggedId] = useState<string|null>(null);
  const savedRef=useRef(''); const revisionRef=useRef<string|null>(null); const [loadFailed,setLoadFailed]=useState(false); const [saving,setSaving]=useState(false); const [saveBlocked,setSaveBlocked]=useState(false);
  const moveSettleRef = useRef<ReturnType<typeof setTimeout>|null>(null);
  const pendingMoveRef = useRef<{playerId:string;playerName:string;fromRank:number;toRank:number;beforeOrder:string[]}|null>(null);
  const undoStackRef = useRef<string[][]>([]);

  useEffect(()=>{
    let cancelled=false;
    (async()=>{try{
      const r=await fetch(BOARD_API_URL+'?year='+year,{cache:'no-store'});if(!r.ok)throw Error('load failed');
      const body=await r.json(),saved=(body?.data||null) as SavedBoard|null;if(cancelled)return;
      const next=applySavedBoard(saved,year),nextTiers=applySavedTiers(saved,year).filter(t=>t.startRank<=total),log=(saved?.changeLog||[]).slice(0,20);
      setPlayers(next);setTiers(nextTiers);setChangeLog(log);revisionRef.current=body.revision??null;
      savedRef.current=JSON.stringify(serialize(next,nextTiers,log,year));
      try{setCollapsedTierIds(JSON.parse(sessionStorage.getItem('evw-prospect-collapsed-'+year)||JSON.stringify(saved?.collapsedTierIds||[])));}catch{}
    }catch{if(!cancelled){setLoadFailed(true);setSaveStatus('Load failed; saving disabled to protect your board');}}
    finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};
  },[year]);
  useEffect(()=>{try{sessionStorage.setItem('evw-prospect-collapsed-'+year,JSON.stringify(collapsedTierIds));}catch{}},[year,collapsedTierIds]);
  const serialized=JSON.stringify(serialize(players,tiers,changeLog,year));
  const dirty=!loading&&!loadFailed&&serialized!==savedRef.current;
  useEffect(()=>onDirty(dirty),[dirty,onDirty]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[dirty]);
  async function saveBoard(){
    if(!dirty||saving||loadFailed)return;setSaving(true);setSaveStatus('Saving…');
    try{const r=await fetch(BOARD_API_URL+'?year='+year,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:JSON.parse(serialized),revision:revisionRef.current})});if(!r.ok){setSaveBlocked(true);setSaveStatus(r.status===409?'Board changed elsewhere; reload before saving':'Save failed; retry');return;}const body=await r.json();revisionRef.current=body.revision;savedRef.current=serialized;setSaveBlocked(false);setSaveStatus('Saved');}catch{setSaveBlocked(true);setSaveStatus('Save failed; retry');}finally{setSaving(false);}
  }
  useEffect(()=>{if(!dirty||saving||saveBlocked)return;const t=setTimeout(()=>void saveBoard(),2500);return()=>clearTimeout(t);},[dirty,serialized,saving,saveBlocked]);
  const rankById=useMemo(()=>new Map(players.map((p,i)=>[p.id,i+1])),[players]);
  const positionRankById=useMemo(()=>{ const counts:Record<string,number>={}; return new Map(players.map((p)=>{ counts[p.pos]=(counts[p.pos]||0)+1; return [p.id,counts[p.pos]] as const; })); },[players]);
  const filtered=useMemo(()=>{ const q=search.trim().toLowerCase(); let next=players.filter((p,idx)=>{ if(poolView==='ranked'&&idx>=RANKED_LIMIT&&!q) return false; if(poolView==='watchlist'&&idx<RANKED_LIMIT&&!q) return false; if(poolView==='new'&&p.previousRank!==undefined) return false; if(hideNoFit&&p.noFit) return false; if(position!=='ALL'&&p.pos!==position) return false; return !q || (`${p.name} ${p.college} ${p.pos}`).toLowerCase().includes(q); }); if(sortMode==='position'&&position==='ALL'){ const posOrder:Record<string,number>={QB:0,RB:1,WR:2,TE:3}; next=[...next].sort((a,b)=>(posOrder[a.pos]-posOrder[b.pos])||((positionRankById.get(a.id)||0)-(positionRankById.get(b.id)||0))); } return next; },[players,position,poolView,search,hideNoFit,sortMode,collapsedTierIds,tiers,positionRankById]);

  const flushPendingMove=()=>{ const pending=pendingMoveRef.current; if(!pending) return; if(moveSettleRef.current) clearTimeout(moveSettleRef.current); moveSettleRef.current=null; pendingMoveRef.current=null; if(pending.fromRank===pending.toRank) return; undoStackRef.current=[...undoStackRef.current.slice(-9),pending.beforeOrder]; const now=Date.now(); setChangeLog((current)=>[{id:pending.playerId+'-'+now,playerId:pending.playerId,playerName:pending.playerName,fromRank:pending.fromRank,toRank:pending.toRank,at:now},...current].slice(0,20)); };
  const queueMove=(player:BoardPlayer,fromRank:number,toRank:number,beforeOrder:string[])=>{ const existing=pendingMoveRef.current; if(existing&&existing.playerId!==player.id) flushPendingMove(); if(!pendingMoveRef.current) pendingMoveRef.current={playerId:player.id,playerName:player.name,fromRank,toRank,beforeOrder}; else pendingMoveRef.current={...pendingMoveRef.current,toRank}; if(moveSettleRef.current) clearTimeout(moveSettleRef.current); moveSettleRef.current=setTimeout(flushPendingMove,900); };
  const moveToRank=(id:string,targetRank:number)=>setPlayers((current)=>{ const from=current.findIndex((p)=>p.id===id); if(from<0) return current; const to=Math.max(0,Math.min(current.length-1,targetRank-1)); if(from===to) return current; const next=[...current]; const [player]=next.splice(from,1); next.splice(to,0,player); queueMove(player,from+1,to+1,current.map((p)=>p.id)); return next; });
  const move=(id:string,direction:-1|1)=>{ const rank=rankById.get(id)||1; moveToRank(id,rank+direction); };
  const undoLastMove=()=>{ if(pendingMoveRef.current){ const order=pendingMoveRef.current.beforeOrder; if(moveSettleRef.current) clearTimeout(moveSettleRef.current); pendingMoveRef.current=null; moveSettleRef.current=null; const byId=new Map(players.map((p)=>[p.id,p])); setPlayers(order.map((id)=>byId.get(id)).filter(Boolean) as BoardPlayer[]); return; } const order=undoStackRef.current.pop(); if(!order) return; const byId=new Map(players.map((p)=>[p.id,p])); setPlayers(order.map((id)=>byId.get(id)).filter(Boolean) as BoardPlayer[]); };
  const toggleCompare=(id:string)=>setCompareIds((current)=>current.includes(id)?current.filter((x)=>x!==id):current.length<4?[...current,id]:current);
  const addTier=()=>setTiers((current)=>normalizeTiers([...current,{id:`tier-${Date.now()}`,label:'New Tier',startRank:Math.min(total,(current[current.length-1]?.startRank||1)+5),color:'#64748b'}]));
  const updateTier=(id:string,patch:Partial<BoardTier>)=>setTiers((current)=>normalizeTiers(current.map((tier)=>tier.id===id?{...tier,...patch}:tier)));
  const deleteTier=(id:string)=>setTiers((current)=>current.length<=1?current:current.filter((tier)=>tier.id!==id));
  const tierForRank=(rank:number)=>getTierForRank(tiers,rank);
  const toggleTierCollapsed=(id:string)=>setCollapsedTierIds((current)=>current.includes(id)?current.filter((x)=>x!==id):[...current,id]);
  const setFlag=(id:string,flag:'target'|'unlikely'|'noFit')=>setPlayers((current)=>current.map((p)=>{ if(p.id!==id) return p; const v=!p[flag]; return {...p,target:flag==='target'?v:false,unlikely:flag==='unlikely'?v:false,noFit:flag==='noFit'?v:false}; }));
  const applyBaselineOrder=()=>{if(!window.confirm('Use the latest EvW ranking order? Your notes, flags and tiers will be kept.'))return;const map=new Map(players.map(p=>[p.id,p]));undoStackRef.current.push(players.map(p=>p.id));setPlayers(baselineFor(year).map(p=>map.get(p.id)||p));};
  const reset=()=>{ if(!window.confirm('Reset your personal rankings, tiers, flags and notes to the current EvW baseline?')) return; setPlayers(cloneInitial(year)); setTiers(cloneTiers(year)); setCollapsedTierIds([]); setCompareIds([]); setChangeLog([]); undoStackRef.current=[]; pendingMoveRef.current=null; setExpandedId(null); };

  if(loading) return <div className="rounded-xl border border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">Loading personal prospect board...</div>;

  return <div className="space-y-4">
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-soft)] sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div><div className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">East v. West · Superflex</div><h2 className="mt-1 text-2xl font-black">{year} Personal Prospect Board</h2><p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">Rank all {total} prospects your way. Type a rank, drag a player, or use the arrows. Changes sync after you finish editing; Save changes syncs immediately. Scouting profiles are confidence-labeled so deeper names are not presented with false precision.</p></div>
        <div className="flex flex-wrap items-center gap-2"><button disabled={!dirty||saving||loadFailed} onClick={saveBoard} type="button" className="rounded-lg border border-[var(--accent)] px-3 py-2 text-xs font-bold disabled:opacity-40">{loadFailed?'Not loaded':saving?'Saving…':dirty?'Save changes':'Saved board'}</button>{saveStatus?<span className="text-xs text-[var(--muted)]"><Save className="mr-1 inline h-3.5 w-3.5" />{saveStatus}</span>:null}<span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-bold text-[var(--muted)]">{RANKED_LIMIT} ranked · {Math.max(0,players.length-RANKED_LIMIT)} watchlist</span><button type="button" onClick={undoLastMove} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"><Undo2 className="h-3.5 w-3.5"/> Undo</button><button type="button" onClick={()=>setShowChangeLog((v)=>!v)} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"><History className="h-3.5 w-3.5"/> Changes {changeLog.length?`(${changeLog.length})`:''}</button><button type="button" onClick={applyBaselineOrder} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold">Adopt EvW order</button><button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold hover:bg-white/5"><RotateCcw className="h-3.5 w-3.5" /> Reset</button></div>
      </div>
      <div className="mt-5 flex flex-col gap-3">
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] p-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto">{([['ranked','Top '+RANKED_LIMIT],['watchlist','Watchlist'],['all','All '+total],...(year===2027?[['new','New / unranked'] as const]:[])] as const).map(([value,label])=><button key={value} type="button" onClick={()=>setPoolView(value)} className="whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-black transition" style={poolView===value?{borderColor:'var(--accent)',background:'color-mix(in srgb, var(--accent) 10%, var(--surface))',color:'var(--accent)'}:{borderColor:'transparent',color:'var(--muted)'}}>{label}</button>)}</div>
          <div className="flex flex-wrap gap-1"><button type="button" onClick={()=>setSortMode((v)=>v==='board'?'position':'board')} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-black text-[var(--text)] shadow-sm hover:border-[var(--accent)]">{sortMode==='board'?'Group by position':'Board order'}</button><button type="button" onClick={()=>setShowTierEditor((v)=>!v)} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-black text-[var(--text)] shadow-sm hover:border-[var(--accent)]">{showTierEditor?'Done editing tiers':'Manage tiers'}</button></div>
        </div>{showTierEditor?<div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-soft)]"><div className="mb-2 flex items-center justify-between"><div><div className="text-xs font-black uppercase tracking-wide text-[var(--accent)]">Your tiers</div><div className="text-[11px] text-[var(--muted)]">Each tier begins at the rank you enter. Moving a player automatically places them into the correct tier.</div></div><button type="button" onClick={addTier} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] px-2.5 py-1.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"><Plus className="h-3.5 w-3.5"/> Add tier</button></div><div className="space-y-2">{normalizeTiers(tiers).map((tier)=><div key={tier.id} className="grid grid-cols-[64px_42px_minmax(0,1fr)_36px] items-center gap-2"><input type="number" min={1} max={total} value={tier.startRank} onChange={(e)=>updateTier(tier.id,{startRank:Number(e.target.value)})} className="rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] px-2 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"/><input type="color" value={tier.color||'#64748b'} onChange={(e)=>updateTier(tier.id,{color:e.target.value})} className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-[var(--surface)] p-1"/><input value={tier.label} onChange={(e)=>updateTier(tier.id,{label:e.target.value})} className="rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] px-2 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"/><button type="button" onClick={()=>deleteTier(tier.id)} className="rounded border border-[var(--border)] p-1.5 text-[var(--muted)] hover:text-[#b42318]" aria-label={`Delete ${tier.label}`}><X className="h-3.5 w-3.5"/></button></div>)}</div></div>:null}<div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 sm:flex-row sm:items-center"><label className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--muted)]" /><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search player or college" className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] py-2 pl-9 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]" /></label><div className="flex gap-1 overflow-x-auto">{['ALL','QB','RB','WR','TE'].map((pos)=><button key={pos} type="button" onClick={()=>setPosition(pos)} className="rounded-lg border px-3 py-2 text-xs font-bold" style={position===pos?{borderColor:'var(--accent)',color:'var(--accent)'}:{borderColor:'var(--border)',color:'var(--muted)'}}>{pos}</button>)}<button type="button" onClick={()=>setHideNoFit((v)=>!v)} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--muted)]">{hideNoFit?<Eye className="h-3.5 w-3.5"/>:<EyeOff className="h-3.5 w-3.5"/>}{hideNoFit?'Show no-fit':'Hide no-fit'}</button></div></div><div className="text-[11px] text-[var(--muted)]">Tip: click a rank number and type 1–{total} for the fastest move. Dragging is best for visual reordering.</div></div>
    </div>

    {showChangeLog?<div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-soft)]"><div className="flex items-center justify-between gap-3"><div><div className="text-xs font-black uppercase tracking-wide text-[var(--accent)]">Recent ranking changes</div><div className="mt-1 text-[11px] text-[var(--muted)]">Repeated moves of the same player are combined after you stop adjusting them.</div></div><button type="button" onClick={()=>setChangeLog([])} className="text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]">Clear</button></div><div className="mt-3 space-y-2">{changeLog.length?changeLog.map((entry)=><div key={entry.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-strong)] px-3 py-2 text-xs"><span className="font-bold text-[var(--text)]">{entry.playerName}</span><span className="tabular-nums text-[var(--muted)]">#{entry.fromRank} → #{entry.toRank}</span></div>):<div className="text-sm text-[var(--muted)]">No ranking changes yet.</div>}</div></div>:null}

    {compareIds.length?<div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-soft)]"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs font-black uppercase tracking-wide text-[var(--accent)]">Compare prospects</div><div className="mt-1 text-[11px] text-[var(--muted)]">{compareIds.length<2?'Select at least one more player.':'Compare up to four players without changing board order.'}</div></div><button type="button" onClick={()=>setCompareIds([])} className="text-xs font-bold text-[var(--muted)] hover:text-[var(--text)]">Clear compare</button></div>{compareIds.length>=2?<div className="mt-3 overflow-x-auto"><table className="min-w-[720px] w-full text-left text-xs"><thead><tr className="border-b border-[var(--border)] text-[var(--muted)]"><th className="p-2">Player</th><th className="p-2">Overall</th><th className="p-2">Pos rank</th><th className="p-2">Tier</th><th className="p-2">College</th><th className="p-2">NFL proj.</th><th className="p-2">Trend</th></tr></thead><tbody>{compareIds.map((id)=>{const player=players.find((p)=>p.id===id); if(!player) return null; const rank=rankById.get(id)||0; const tier=tierForRank(rank); return <tr key={id} className="border-b border-[var(--border)] last:border-0"><td className="p-2 font-black">{player.name}</td><td className="p-2">#{rank}</td><td className="p-2">{player.pos}{positionRankById.get(id)||0}</td><td className="p-2">{tier?.label}</td><td className="p-2">{player.college}</td><td className="p-2">{player.draftRange}</td><td className="p-2"><Trend trend={player.trend}/></td></tr>})}</tbody></table></div>:null}</div>:null}

    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="sticky top-0 z-10 hidden grid-cols-[92px_minmax(220px,1.5fr)_110px_170px_130px_110px_128px] gap-2 border-b border-[var(--border)] bg-[var(--surface-strong)] px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--muted)] md:grid"><div>Rank</div><div>Prospect</div><div>Pos / rank</div><div>College</div><div>Proj. NFL</div><div>Trend</div><div></div></div>
      {filtered.map((p,visibleIndex)=>{ const previous=filtered[visibleIndex-1]; const rank=rankById.get(p.id)||0; const tier=tierForRank(rank); const previousTier=previous?tierForRank(rankById.get(previous.id)||0):null; const showTier=sortMode==='board'&&(!previous||previousTier?.id!==tier?.id); const tierCollapsed=!!tier&&collapsedTierIds.includes(tier.id)&&sortMode==='board'&&!search.trim(); const expanded=expandedId===p.id; return <React.Fragment key={p.id}>{showTier&&tier?<button type="button" onClick={()=>toggleTierCollapsed(tier.id)} className="flex w-full items-center gap-2 border-y border-[var(--border)] px-3 py-2 text-left text-[10px] font-black uppercase tracking-[0.14em]" style={{background:'color-mix(in srgb, '+(tier.color||'#64748b')+' 10%, var(--surface-strong))',color:tier.color||'var(--accent)',borderLeft:'4px solid '+(tier.color||'#64748b')}}>{collapsedTierIds.includes(tier.id)?<ChevronRight className="h-3.5 w-3.5"/>:<ChevronDown className="h-3.5 w-3.5"/>}{tier.label} · starts #{tier.startRank}</button>:null}{tierCollapsed?null:<div draggable onDragStart={()=>setDraggedId(p.id)} onDragEnd={()=>setDraggedId(null)} onDragOver={(e)=>e.preventDefault()} onDrop={(e)=>{e.preventDefault(); if(draggedId&&draggedId!==p.id) moveToRank(draggedId,rank); setDraggedId(null);}} style={flagStyle(p)} className={`border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-[color-mix(in_srgb,var(--text)_3%,transparent)] ${draggedId===p.id?'opacity-50':''}`}><div className="grid gap-2 px-3 py-3 md:grid-cols-[92px_minmax(220px,1.5fr)_110px_170px_130px_110px_128px] md:items-center"><div className="flex items-center gap-1"><GripVertical className="h-4 w-4 cursor-grab text-[var(--muted)]" aria-label="Drag to reorder"/><RankEditor rank={rank} maxRank={total} onCommit={(next)=>moveToRank(p.id,next)}/><div className="inline-flex"><button type="button" onClick={()=>move(p.id,-1)} disabled={rank<=1} className="p-0.5 disabled:opacity-20"><ChevronUp className="h-3.5 w-3.5"/></button><button type="button" onClick={()=>move(p.id,1)} disabled={rank>=players.length} className="p-0.5 disabled:opacity-20"><ChevronDown className="h-3.5 w-3.5"/></button></div></div><button type="button" onClick={()=>setExpandedId(expanded?null:p.id)} className="min-w-0 text-left"><div className="flex flex-wrap items-center gap-2"><span className="font-black">{p.name}</span>{p.target?<span className="text-[10px] font-black uppercase text-[#067647]">Target</span>:null}{p.unlikely?<span className="text-[10px] font-black uppercase text-[#9a7300]">Unlikely</span>:null}{p.noFit?<span className="text-[10px] font-black uppercase text-[#b42318]">No Fit</span>:null}</div><div className="mt-0.5 text-xs text-[var(--muted)] md:hidden">{p.college} · {p.draftRange}</div></button><div><span className="rounded px-2 py-1 text-[10px] font-black" style={{background:`${POS_COLORS[p.pos]}22`,color:POS_COLORS[p.pos],border:`1px solid ${POS_COLORS[p.pos]}55`}}>{p.pos}</span><span className="ml-1.5 text-[11px] font-black text-[var(--muted)]">{p.pos}{positionRankById.get(p.id)||0}</span></div><div className="hidden text-xs text-[var(--muted)] md:block">{p.college}</div><div className="hidden text-xs font-semibold md:block">{p.draftRange}</div><div className="hidden text-xs md:block"><Trend trend={p.trend}/></div><div className="flex items-center gap-1 justify-self-start md:justify-self-end"><button type="button" onClick={()=>toggleCompare(p.id)} className="rounded-lg border px-2 py-1 text-xs font-bold" style={compareIds.includes(p.id)?{borderColor:'var(--accent)',color:'var(--accent)',background:'color-mix(in srgb, var(--accent) 10%, var(--surface))'}:{borderColor:'var(--border)',color:'var(--muted)'}} title={compareIds.includes(p.id)?'Remove from compare':'Add to compare'}><Columns3 className="h-3.5 w-3.5"/></button><button type="button" onClick={()=>setExpandedId(expanded?null:p.id)} className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs font-bold">{expanded?'Close':'Scout'}</button></div></div>
        {expanded?<div className="border-t border-[var(--border)] bg-[var(--surface-strong)] px-4 py-4"><div className="mb-3 flex flex-wrap items-center gap-2"><span className="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--muted)]">Scouting confidence</span><span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-black" style={{color:p.scoutingConfidence==='High'?'#067647':p.scoutingConfidence==='Developing'?'#9a7300':'var(--muted)'}}>{p.scoutingConfidence}</span><span className="text-[11px] text-[var(--muted)]">{p.scoutingConfidence==='High'?'Multiple current scouting/data points support the profile.':p.scoutingConfidence==='Developing'?'Useful evidence exists, but the 2026 sample or independent scouting coverage is still developing.':'Watchlist-level evaluation with limited verified scouting evidence; treat traits and projection cautiously.'}</span></div><div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"><div className="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">Historical scouting baseline (not current season totals)</div><div className="mt-1 text-sm font-semibold text-[var(--text)]">{p.statLine}</div>{p.stats?<div className="mt-2"><p className="text-xs">2026 statistics through {p.stats.through}</p><div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">{metrics(p).map(([label,value])=><div key={label}>{label}: {value}</div>)}</div><a href={p.stats.source} target="_blank" rel="noreferrer" className="text-xs underline">Statistics source</a></div>:<p className="mt-2 text-xs text-[var(--muted)]">Current season totals not verified.</p>}</div><div className="mt-3 grid gap-3 md:grid-cols-2"><div className="rounded-xl border border-[var(--border)] p-3"><div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#067647]">Strengths</div><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--muted)]">{p.strengths.map((x)=><li key={x}>{x}</li>)}</ul></div><div className="rounded-xl border border-[var(--border)] p-3"><div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#b42318]">Concerns</div><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--muted)]">{p.concerns.map((x)=><li key={x}>{x}</li>)}</ul></div></div><div className="mt-3 grid gap-3 md:grid-cols-2"><div className="rounded-xl border border-[var(--border)] p-3"><div className="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">Fantasy / Superflex outlook</div><p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{p.fantasy}</p></div><div className="rounded-xl border border-[var(--border)] p-3"><div className="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">2026 watch</div><p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{p.watch}</p></div></div><div className="mt-4 flex flex-wrap items-center gap-2"><label className="text-[10px] font-black uppercase tracking-wide text-[var(--muted)]">Quick move</label><select defaultValue="" onChange={(e)=>{const value=e.target.value;if(value){moveToRank(p.id,Number(value));e.currentTarget.value='';}}} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]"><option value="">Move to…</option><option value="1">Top of board</option>{normalizeTiers(tiers).map((entry)=><option key={entry.id} value={entry.startRank}>{entry.label} (#{entry.startRank})</option>)}<option value={RANKED_LIMIT+1}>Watchlist (#{RANKED_LIMIT+1})</option><option value={total}>Bottom (#{total})</option></select></div><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={()=>setFlag(p.id,'target')} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold" style={{borderColor:'color-mix(in srgb, #067647 38%, var(--border))',color:FLAG_COLORS.target,background:p.target?'color-mix(in srgb, #067647 10%, var(--surface))':'var(--surface)'}}><Check className="h-3.5 w-3.5"/> Target</button><button type="button" onClick={()=>setFlag(p.id,'unlikely')} className="rounded-lg border px-2.5 py-1.5 text-xs font-bold" style={{borderColor:'color-mix(in srgb, #9a7300 38%, var(--border))',color:FLAG_COLORS.unlikely,background:p.unlikely?'color-mix(in srgb, #9a7300 10%, var(--surface))':'var(--surface)'}}>Unlikely</button><button type="button" onClick={()=>setFlag(p.id,'noFit')} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold" style={{borderColor:'color-mix(in srgb, #b42318 35%, var(--border))',color:FLAG_COLORS.noFit,background:p.noFit?'color-mix(in srgb, #b42318 9%, var(--surface))':'var(--surface)'}}><X className="h-3.5 w-3.5"/> No Fit</button></div><div className="mt-4"><label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[var(--muted)]"><Tag className="h-3.5 w-3.5"/> Your note</label><textarea value={p.userNote||''} onChange={(e)=>setPlayers((current)=>current.map((entry)=>entry.id===p.id?{...entry,userNote:e.target.value}:entry))} rows={2} placeholder="Add your scouting note, concern or target range…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"/></div></div>:null}</div>}</React.Fragment>; })}
    </div>
    <p className="text-[11px] leading-relaxed text-[var(--muted)]">Scouting reports refreshed again October 2, 2026 with a tape/profile-focused pass on the highest-evidence prospects. Reports now distinguish specific technical strengths and weaknesses instead of relying on generic traits. Personal rankings, tiers, notes and flags remain unchanged.</p>
  </div>;
}
