'use client';
import './wrapped.css';
import Link from 'next/link';
import {useState} from 'react';
import Player from './Player';
import { WRAPPED_TRACK } from './audio';
import SceneView,{type SceneSnapshot} from './SceneView';
import type {Scene} from '@/lib/wrapped/model';
export default function PublicPresentation({snapshot,scenes,name,music,sound}:{snapshot:SceneSnapshot;scenes:Scene[];name:string;music:boolean;sound:boolean}){
 const [open,setOpen]=useState(false),[copied,setCopied]=useState(false);
 return <main className="mx-auto max-w-4xl px-4 py-10 text-center space-y-6">
 <div className="rounded-2xl bg-[#08111f] text-white p-6 space-y-3"><p className="text-xs tracking-widest font-bold text-[#bf9944]">EAST V. WEST · SEASON RECAP</p><h1 className="text-4xl font-black">{snapshot.season} WRAPPED</h1><p className="text-lg">{name}</p><button className="bg-[#0b5f98] text-white rounded-full px-6 py-3 font-bold" onClick={()=>setOpen(true)}>Start recap</button><p className="text-xs opacity-75">{scenes.length} scenes · Select Play{music||sound?' with sound':''}</p></div>
 {music&&<p className="text-xs opacity-75">Music: <a className="underline" href={WRAPPED_TRACK.source} target="_blank" rel="noreferrer">{WRAPPED_TRACK.title} by {WRAPPED_TRACK.artist}</a> · <a className="underline" href={WRAPPED_TRACK.license} target="_blank" rel="noreferrer">CC BY 4.0</a></p>}
 {scenes[0]&&<div className="ws-mini-canvas"><SceneView snapshot={snapshot} scene={scenes[0]}/></div>}
 <div className="flex flex-wrap justify-center gap-3"><button className="rounded-lg border border-[var(--border)] px-4 py-2" onClick={()=>void navigator.clipboard.writeText(location.href).then(()=>setCopied(true)).catch(()=>setCopied(false))}>{copied?'Link copied':'Copy share link'}</button><Link href="/wrapped" className="rounded-lg border border-[var(--border)] px-4 py-2">Wrapped archive</Link></div>
 {open&&<Player snapshot={snapshot} scenes={scenes} music={music} sound={sound} onClose={()=>setOpen(false)}/>}
 </main>;
}
