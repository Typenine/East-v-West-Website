'use client';

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, X, Check } from 'lucide-react';
import { BoardPlayer, BOARD_API_URL, sortByPick, draftPlayersForYear } from './prospect-board-data';
import {savedOrderFor,savedProspectValue} from './prospect-research-data';

const C = {
  bg: '#0B1020',
  panel: '#111727',
  border: '#1E2637',
  primary: '#be161e',
  accent: '#bf9944',
  text: '#E9EDF5',
  textMuted: '#9AA5B1',
  textDim: '#7f8995',
  unlikely: '#d4a839',
  unlikelyBg: 'rgba(212, 168, 57, 0.10)',
  noFit: '#e89a98',
  noFitBg: 'rgba(232, 154, 152, 0.10)',
  target: '#7dd4a8',
  targetBg: 'rgba(125, 212, 168, 0.13)',
};

const POS_COLORS: Record<string, string> = {
  QB: '#c25852', RB: '#c4a020', WR: '#3d7eaa', TE: '#4a8e62', K: '#7b5ea7', FB: '#4a8e62', DEF: '#8b5ebd',
};

type AvailPlayer = { id: string; name: string; pos: string; nfl: string; college?: string | null };

type Props = {
  year?:number;
  availablePlayers: AvailPlayer[];
  draftedPlayerIds: Set<string>;
  draftedPlayerNames?:Set<string>;
  onBoardSaved?:(data:Record<string,unknown>)=>void;
  onAddToQueue?: (player: AvailPlayer) => void;
  onDraft?: (player: AvailPlayer) => void;
  canDraft?: boolean;
  queuedIds?: Set<string>;
  teamColors?: { primary: string; secondary: string } | null;
  teamRoster?: Array<{ pos: string }>;
};

function applySavedBoardData(saved: Record<string, unknown>, baseline:BoardPlayer[],year:number) {
  let next = baseline.map((p) => ({ ...p }));
  const data: Record<string, unknown> = saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};

  if (Array.isArray(data.orderIds)) {
    const orderIds = savedOrderFor(year,data);
    const byId = Object.fromEntries(next.map((p) => [p.id, p]));
    const known = orderIds.map((id) => byId[String(id)]).filter(Boolean);
    const knownSet = new Set(known.map((p: { id: string }) => p.id));
    const missing = next.filter((p) => !knownSet.has(p.id));
    next = [...known, ...sortByPick(missing)];
  }

  if (data.unlikely && typeof data.unlikely === 'object') {
    const unlikelyMap = data.unlikely as Record<string, unknown>;
    next = next.map((p) => ({ ...p, unlikely: !!savedProspectValue(unlikelyMap,p.id) }));
  }
  if (data.noFit && typeof data.noFit === 'object') {
    const noFitMap = data.noFit as Record<string, unknown>;
    next = next.map((p) => ({ ...p, noFit: !!savedProspectValue(noFitMap,p.id) }));
  }
  if (data.target && typeof data.target === 'object') {
    const targetMap = data.target as Record<string, unknown>;
    next = next.map((p) => ({ ...p, target: !!savedProspectValue(targetMap,p.id) }));
  }
  if (data.notes && typeof data.notes === 'object') {
    const notesMap = data.notes as Record<string, unknown>;
    next = next.map((p) => ({ ...p, userNote: String(savedProspectValue(notesMap,p.id) || '') }));
  }

  const customTiers = Array.isArray(data.customTiers)
    ? data.customTiers.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const tierBreaks: Record<string, number> =
    data.tierBreaks && typeof data.tierBreaks === 'object' && !Array.isArray(data.tierBreaks)
      ? Object.fromEntries(Object.entries(data.tierBreaks as Record<string, unknown>).map(([k, v]) => [k, Number(v)]))
      : {};

  return { players: next, customTiers, tierBreaks };
}

function buildBoardData(players: BoardPlayer[], customTiers: string[], tierBreaks: Record<string, number>) {
  const orderIds = players.map((p) => String(p.id));
  const unlikely: Record<string, boolean> = {};
  const noFit: Record<string, boolean> = {};
  const target: Record<string, boolean> = {};
  const notes: Record<string, string> = {};
  players.forEach((p) => {
    const id = String(p.id);
    if (p.unlikely) unlikely[id] = true;
    if (p.noFit) noFit[id] = true;
    if (p.target) target[id] = true;
    if (typeof p.userNote === 'string' && p.userNote.trim()) notes[id] = p.userNote;
  });
  return { orderIds, unlikely, noFit, target, notes, customTiers, tierBreaks };
}

function getFlagColors(p: Record<string, unknown>) {
  if (p.target) return { color: C.target, bg: C.targetBg, border: `${C.target}55` };
  if (p.unlikely) return { color: C.unlikely, bg: C.unlikelyBg, border: `${C.unlikely}55` };
  if (p.noFit) return { color: C.noFit, bg: C.noFitBg, border: `${C.noFit}55` };
  return { color: C.text, bg: C.panel, border: C.border };
}

function calculatePositionNeeds(roster: Array<{ pos: string }>) {
  const IDEAL_COUNTS: Record<string, number> = { QB: 3, RB: 6, WR: 8, TE: 3, K: 1 };
  const current: Record<string, number> = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0 };
  roster.forEach(p => { if (current[p.pos] !== undefined) current[p.pos]++; });

  return Object.keys(IDEAL_COUNTS).map((pos) => {
    const ideal = IDEAL_COUNTS[pos];
    const cur = current[pos];
    const need = Math.max(0, ideal - cur);
    let priority: 'high' | 'medium' | 'low' = 'low';
    if (need >= 2) priority = 'high';
    else if (need === 1) priority = 'medium';
    return { pos, current: cur, ideal, need, priority };
  }).sort((a, b) => b.need - a.need);
}

function norm(value: string | null | undefined) {
  return String(value || '').trim().toLowerCase();
}

function normalizeDefenseName(value: string | null | undefined) {
  return norm(value)
    .replace(/\b(d\/st|dst|defense|def)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function defenseAliases(p: BoardPlayer) {
  const team = norm(p.team);
  return new Set([norm(p.id), team, `def-${team}`, `dst-${team}`, normalizeDefenseName(p.name)].filter(Boolean));
}

function defenseMatches(p: BoardPlayer, ap: AvailPlayer) {
  if (p.pos !== 'DEF' || ap.pos.toUpperCase() !== 'DEF') return false;
  const aliases = defenseAliases(p);
  return aliases.has(norm(ap.id)) || aliases.has(norm(ap.nfl)) || aliases.has(normalizeDefenseName(ap.name));
}

export default function TeamProspectDraftboardCompact({
  year=2027,
  availablePlayers,
  draftedPlayerIds,
  draftedPlayerNames,
  onBoardSaved,
  onAddToQueue,
  onDraft,
  canDraft = false,
  queuedIds = new Set(),
  teamColors,
  teamRoster = [],
}: Props) {
  const [players, setPlayers] = useState<BoardPlayer[]>(()=>draftPlayersForYear(year));
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showDrafted, setShowDrafted] = useState(true);
  const [customTiers, setCustomTiers] = useState<string[]>([]);
  const [tierBreaks, setTierBreaks] = useState<Record<string, number>>({});
  const [rankEditId, setRankEditId] = useState<string | null>(null);
  const [rankEditVal, setRankEditVal] = useState('');
  const savedRef=useRef('');const revisionRef=useRef<string|null>(null);const [loadFailed,setLoadFailed]=useState(false);const [saving,setSaving]=useState(false);const [saveBlocked,setSaveBlocked]=useState(false);

  const availableNameMap = useMemo(() => {
    const map = new Map<string, AvailPlayer>();
    availablePlayers.forEach(p => map.set(norm(p.name), p));
    return map;
  }, [availablePlayers]);
  const normalizedDraftedIds = useMemo(() => new Set(Array.from(draftedPlayerIds).map(id => norm(String(id)))), [draftedPlayerIds]);

  useEffect(()=>{
    let cancelled=false;
    (async()=>{try{const res=await fetch(BOARD_API_URL+'?year='+year,{cache:'no-store'});if(!res.ok)throw Error('Load failed');const body=await res.json();if(cancelled)return;
      const applied=applySavedBoardData(body?.data||{},draftPlayersForYear(year),year);
      setPlayers(applied.players);setCustomTiers(applied.customTiers);setTierBreaks(applied.tierBreaks);
      savedRef.current=JSON.stringify(buildBoardData(applied.players,applied.customTiers,applied.tierBreaks));revisionRef.current=body.revision??null;
    }catch{if(!cancelled){setLoadFailed(true);setSaveStatus('Load failed; saving disabled');}}finally{if(!cancelled)setLoading(false);}})();
    return()=>{cancelled=true;};
  },[year]);
  const serialized=JSON.stringify(buildBoardData(players,customTiers,tierBreaks));
  const dirty=!loading&&!loadFailed&&serialized!==savedRef.current;
  async function saveBoard(){if(!dirty||saving)return;setSaving(true);try{
    const res=await fetch(BOARD_API_URL+'?year='+year,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{...JSON.parse(serialized),...(year===2027?{boardVersion:'2027-regular-season-v8'}:year===2028?{boardVersion:'2028-v1'}:{})},revision:revisionRef.current})});
    if(!res.ok){setSaveBlocked(true);setSaveStatus(res.status===409?'Changed elsewhere; reload':'Save failed');return;}const body=await res.json();revisionRef.current=body.revision;savedRef.current=serialized;setSaveBlocked(false);setSaveStatus('Synced');onBoardSaved?.(JSON.parse(serialized));
  }catch{setSaveBlocked(true);setSaveStatus('Save failed');}finally{setSaving(false);}}
  useEffect(()=>{if(!dirty||saving||saveBlocked)return;const t=setTimeout(()=>void saveBoard(),2500);return()=>clearTimeout(t);},[dirty,serialized,saving,saveBlocked]);
  const isPlayerDrafted = useCallback((p: BoardPlayer) => {
    if (normalizedDraftedIds.has(norm(p.id))||draftedPlayerNames?.has(norm(p.name))) return true;
    if (p.pos === 'DEF') {
      for (const alias of defenseAliases(p)) {
        if (normalizedDraftedIds.has(alias)) return true;
      }
    }
    return false;
  }, [normalizedDraftedIds,draftedPlayerNames]);

  const findAvailablePlayer = useCallback((p: BoardPlayer): AvailPlayer | null => {
    const byId = availablePlayers.find(ap => norm(ap.id) === norm(p.id));
    if (byId) return byId;
    const byName = availableNameMap.get(norm(p.name));
    if (byName) return byName;
    if (p.pos === 'DEF') {
      return availablePlayers.find(ap => defenseMatches(p, ap)) || null;
    }
    return null;
  }, [availablePlayers, availableNameMap]);

  const toggleFlag = (id: string, flag: 'target' | 'unlikely' | 'noFit') => {
    setPlayers((prev) => prev.map((p) => p.id === id ? { ...p, [flag]: !p[flag] } : p));
  };

  const moveByOne = (idx: number, direction: number) => {
    setPlayers((prev) => {
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const arr = [...prev];
      [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
      return arr;
    });
  };

  const moveToRank = (fromIdx: number, targetRank: number) => {
    setPlayers((prev) => {
      const toIdx = targetRank - 1;
      if (toIdx < 0 || toIdx >= prev.length || toIdx === fromIdx) return prev;
      const arr = [...prev];
      const [item] = arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, item);
      return arr;
    });
  };

  const posRankMap: Record<string, number> = useMemo(() => {
    const byPos: Record<string, string[]> = {};
    [...players].sort((a, b) => (Number(a.pick) || 9999) - (Number(b.pick) || 9999))
      .forEach(p => { if (!byPos[p.pos]) byPos[p.pos] = []; byPos[p.pos].push(p.id); });
    const result: Record<string, number> = {};
    for (const ids of Object.values(byPos)) ids.forEach((id, i) => { result[id] = i + 1; });
    return result;
  }, [players]);

  const filteredPlayers = players.filter(p => {
    if (!showDrafted && isPlayerDrafted(p)) return false;
    if (posFilter !== 'ALL' && p.pos !== posFilter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const positionNeeds = calculatePositionNeeds(teamRoster);

  const bestAvailId = useMemo(() => {
    for (const p of players) {
      if (p.target && findAvailablePlayer(p) && !isPlayerDrafted(p)) return p.id;
    }
    return null;
  }, [players, findAvailablePlayer, isPlayerDrafted]);

  if (loading) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: C.textMuted, fontSize: '13px' }}>
        Loading your draft board...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ padding: '10px 12px', background: `${C.primary}14`, border: `1px solid ${C.border}`, borderRadius: '6px' }}>
        <div style={{ fontSize: '10px', letterSpacing: '2px', color: C.accent, fontWeight: 700, marginBottom: '8px' }}>POSITION NEEDS</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {positionNeeds.map(n => (
            <div key={n.pos} style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '4px', background: n.priority === 'high' ? `${C.primary}33` : n.priority === 'medium' ? `${C.unlikely}22` : `${C.border}`, border: `1px solid ${n.priority === 'high' ? C.primary : n.priority === 'medium' ? C.unlikely : C.border}` }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: POS_COLORS[n.pos] || C.text }}>{n.pos}</span>
              <span style={{ fontSize: '10px', color: C.textMuted }}>{n.current}/{n.ideal}</span>
              {n.need > 0 && <span style={{ fontSize: '9px', fontWeight: 700, color: n.priority === 'high' ? C.primary : C.unlikely }}>+{n.need}</span>}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search..."
          style={{ flex: '1 1 120px', minWidth: '100px', padding: '6px 10px', background: C.bg, color: C.text, border: `1px solid ${C.border}`, borderRadius: '4px', fontSize: '12px' }}
        />
        <div style={{ display: 'flex', gap: '4px' }}>
          {(year===2026?['ALL','QB','RB','WR','TE','K','DEF']:['ALL','QB','RB','WR','TE']).map(pos => (
            <button key={pos} onClick={() => setPosFilter(pos)} style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, border: 'none', cursor: 'pointer', background: posFilter === pos ? (pos === 'ALL' ? C.accent : POS_COLORS[pos]) : C.border, color: posFilter === pos ? '#fff' : C.textMuted }}>
              {pos}
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: C.textMuted, cursor: 'pointer' }}>
          <input type="checkbox" checked={showDrafted} onChange={(e) => setShowDrafted(e.target.checked)} style={{ accentColor: C.accent }} />
          Show drafted
        </label>
        <button type="button" onClick={saveBoard} disabled={!dirty||saving} style={{fontSize:'10px',color:C.accent,opacity:dirty?1:.5}}>{loadFailed?'Not loaded':saving?'Saving…':dirty?'Save changes':'Saved'}</button>{saveStatus && <span style={{ fontSize: '10px', color: saveStatus === 'Synced' ? C.target : C.noFit, marginLeft: 'auto' }}>{saveStatus}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: 'min(400px, 50dvh)', overflowY: 'auto' }}>
        {filteredPlayers.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: C.textDim, fontSize: '12px' }}>No players match your filters.</div>
        ) : filteredPlayers.map((p) => {
          const isDrafted = isPlayerDrafted(p);
          const availPlayer = findAvailablePlayer(p);
          const isAvail = !!availPlayer;
          const isQueued = availPlayer ? queuedIds.has(availPlayer.id) : false;
          const flagColors = getFlagColors(p);
          const isExpanded = expandedId === p.id;
          const rankIdx = players.findIndex(pl => pl.id === p.id);
          const rank = rankIdx + 1;

          return (
            <div key={p.id} style={{ background: isDrafted ? `${C.bg}88` : flagColors.bg, border: `1px solid ${isDrafted ? C.border : flagColors.border}`, borderRadius: '4px', opacity: isDrafted ? 0.55 : 1, position: 'relative' }}>
              {isDrafted && (
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: '9px', letterSpacing: '2px', color: C.textDim, fontWeight: 700, background: `${C.bg}cc`, padding: '2px 8px', borderRadius: '3px', zIndex: 2, pointerEvents: 'none' }}>
                  DRAFTED
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '8px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '28px' }}>
                  <button disabled={isDrafted} onClick={() => moveByOne(rankIdx, -1)} style={{ background: 'transparent', border: 'none', color: C.accent, cursor: isDrafted ? 'default' : 'pointer', padding: '8px 6px', opacity: isDrafted ? 0.3 : 1 }}><ChevronUp size={14} /></button>
                  {rankEditId === p.id ? (
                    <input
                      type="number"
                      min={1}
                      max={players.length}
                      value={rankEditVal}
                      autoFocus
                      onChange={(e) => setRankEditVal(e.target.value)}
                      onBlur={() => { const n = parseInt(rankEditVal, 10); if (!isNaN(n) && n >= 1 && n <= players.length) moveToRank(rankIdx, n); setRankEditId(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { const n = parseInt(rankEditVal, 10); if (!isNaN(n) && n >= 1 && n <= players.length) moveToRank(rankIdx, n); setRankEditId(null); } else if (e.key === 'Escape') setRankEditId(null); }}
                      style={{ width: '36px', fontSize: '16px', fontWeight: 700, color: C.accent, background: C.bg, border: `1px solid ${C.accent}`, borderRadius: '3px', textAlign: 'center', padding: '1px 0' }}
                    />
                  ) : (
                    <span onClick={() => { if (!isDrafted) { setRankEditId(p.id); setRankEditVal(String(rank)); } }} title={isDrafted ? undefined : 'Click to jump to rank'} style={{ fontSize: '13px', fontWeight: 700, color: flagColors.color !== C.text ? flagColors.color : C.accent, cursor: isDrafted ? 'default' : 'text' }}>{rank}</span>
                  )}
                  <button disabled={isDrafted} onClick={() => moveByOne(rankIdx, 1)} style={{ background: 'transparent', border: 'none', color: C.accent, cursor: isDrafted ? 'default' : 'pointer', padding: '8px 6px', opacity: isDrafted ? 0.3 : 1 }}><ChevronDown size={14} /></button>
                </div>

                <div onClick={() => setExpandedId(prev => prev === p.id ? null : p.id)} style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '3px', fontSize: '10px', fontWeight: 700, color: 'white', background: POS_COLORS[p.pos] || '#666', opacity: isDrafted ? 0.6 : 1 }}>{p.pos}</span>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: flagColors.color, textDecoration: isDrafted ? 'line-through' : 'none' }}>{p.name}</span>
                    {p.id === bestAvailId && <span style={{ fontSize: '9px', fontWeight: 700, color: C.accent, background: `${C.accent}1a`, padding: '1px 5px', borderRadius: '3px', border: `1px solid ${C.accent}44`, letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>★ TOP</span>}
                    <span style={{ fontSize: '11px', color: C.textMuted }}>{p.team}</span>
                    {posRankMap[p.id] && <span style={{ fontSize: '10px', color: C.textDim }}>· {p.pos}{posRankMap[p.id]}</span>}
                  </div>
                </div>

                <button onClick={() => toggleFlag(p.id, 'target')} title="Target" style={{ background: 'transparent', border: 'none', color: p.target ? C.target : C.textDim, cursor: 'pointer', padding: '8px 4px' }}><Check size={14} /></button>
                <button onClick={() => toggleFlag(p.id, 'unlikely')} title="Monitor" style={{ background: 'transparent', border: 'none', color: p.unlikely ? C.unlikely : C.textDim, cursor: 'pointer', padding: '8px 4px' }}>{p.unlikely ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                <button onClick={() => toggleFlag(p.id, 'noFit')} title="Avoid" style={{ background: 'transparent', border: 'none', color: p.noFit ? C.noFit : C.textDim, cursor: 'pointer', padding: '8px 4px' }}><X size={14} /></button>

                {isAvail && availPlayer && !isDrafted && canDraft && onDraft && (
                  <button onClick={() => onDraft(availPlayer)} title="Draft this player" style={{ padding: '8px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 900, letterSpacing: '0.5px', border: `2px solid ${teamColors?.secondary || C.primary}`, background: `linear-gradient(135deg, ${teamColors?.primary || C.primary}, ${teamColors?.secondary || C.accent})`, color: '#fff', cursor: 'pointer', textTransform: 'uppercase', boxShadow: `0 0 8px ${teamColors?.primary || C.primary}66` }}>
                    DRAFT
                  </button>
                )}
                {isAvail && availPlayer && !isDrafted && onAddToQueue && (
                  <button onClick={() => onAddToQueue(availPlayer)} title={isQueued ? 'In queue' : 'Add to queue'} style={{ padding: '8px 10px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, border: `1px solid ${isQueued ? C.target : (teamColors?.secondary || C.accent)}`, background: isQueued ? `${C.target}22` : 'transparent', color: isQueued ? C.target : (teamColors?.primary || C.accent), cursor: 'pointer' }}>
                    {isQueued ? '✓' : 'Queue'}
                  </button>
                )}
                <button onClick={() => setExpandedId(prev => prev === p.id ? null : p.id)} style={{ background: 'transparent', border: 'none', color: C.accent, cursor: 'pointer', padding: '8px 4px' }}>
                  {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </div>

              {isExpanded && (
                <div style={{ padding: '8px 12px 12px', borderTop: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: '11px', color: C.textMuted, marginBottom: '8px' }}>{p.college} · NFL Pick #{p.pick}</div>
                  {p.s && p.s.length > 0 && (
                    <div style={{ marginBottom: '10px' }}>
                      <div style={{ fontSize: '9px', letterSpacing: '1.5px', color: C.accent, fontWeight: 700, marginBottom: '4px' }}>COLLEGE PRODUCTION</div>
                      <div style={{ fontSize: '11px', color: C.text, lineHeight: '1.5', padding: '6px 8px', background: `${C.bg}66`, borderRadius: '4px', border: `1px solid ${C.border}`, fontFamily: 'monospace' }}>
                        {p.s.map((line, i) => <div key={i} style={{ marginBottom: i < p.s.length - 1 ? '3px' : 0 }}>{line}</div>)}
                      </div>
                    </div>
                  )}
                  {p.userNote && (
                    <div>
                      <div style={{ fontSize: '9px', letterSpacing: '1.5px', color: C.accent, fontWeight: 700, marginBottom: '4px' }}>MY NOTES</div>
                      <div style={{ fontSize: '12px', color: C.text, fontStyle: 'italic', lineHeight: '1.4', padding: '6px 8px', background: `${C.bg}88`, borderRadius: '3px' }}>{p.userNote}</div>
                    </div>
                  )}
                  {!p.userNote && (!p.s || p.s.length === 0) && <div style={{ fontSize: '11px', color: C.textDim, fontStyle: 'italic' }}>No scouting data or notes available.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <a href="/draft?view=team-prospect-draftboard" target="_blank" rel="noopener noreferrer" style={{ display: 'block', textAlign: 'center', padding: '8px', fontSize: '11px', color: C.accent, textDecoration: 'none', border: `1px solid ${C.border}`, borderRadius: '4px', background: `${C.primary}11` }}>
        Open Full Draft Board →
      </a>
    </div>
  );
}
