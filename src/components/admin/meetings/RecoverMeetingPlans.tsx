'use client';
import {useEffect,useRef,useState} from 'react';
const PLANNER='https://discord-meeting-app.vercel.app';
type Plan={title:string;items:unknown[]};
export default function RecoverMeetingPlans(){
 const [plans,setPlans]=useState<Plan[]>([]),[notice,setNotice]=useState('');
 const popup=useRef<Window|null>(null),selected=useRef<Plan|null>(null);
 useEffect(()=>{
  try{const data=JSON.parse(localStorage.getItem('evw-meeting-studio-v1')||'{}');setPlans([data.active,...(Array.isArray(data.saved)?data.saved:[])].filter((p:Plan)=>p&&typeof p.title==='string'&&Array.isArray(p.items)&&p.items.length));}catch{setNotice('Could not read the old browser drafts. No data was removed.');}
  const listener=(e:MessageEvent)=>{if(e.origin!==PLANNER||e.source!==popup.current)return;if(e.data?.type==='evw-planner-ready'&&selected.current)popup.current?.postMessage({type:'evw-meeting-plan',plan:selected.current},PLANNER);if(e.data?.type==='evw-plan-saved')setNotice('Saved in shared library: '+String(e.data.title));};
  window.addEventListener('message',listener);return()=>window.removeEventListener('message',listener);
 },[]);
 return <main className="container mx-auto max-w-2xl p-6 space-y-4"><h1 className="text-2xl font-bold">Recover previous meeting plans</h1><p>This recovery page only transfers plans saved in the old EvW Meeting Studio in this browser. All editing and future meeting preparation happen on the Discord Meeting App. Nothing is deleted from your browser.</p>{notice&&<p role="status">{notice}</p>}{!plans.length&&<p>No previous plans found in this browser.</p>}{plans.map((p,i)=><div className="flex items-center justify-between gap-3 rounded border border-[var(--border)] p-3" key={i}><span>{p.title} · {p.items.length} items</span><button className="rounded bg-blue-700 px-3 py-2 text-white" onClick={()=>{selected.current=p;popup.current=window.open(PLANNER+'/?handoff=save','evw-recover-planner','popup,width=1120,height=850');if(!popup.current)setNotice('Allow popups to transfer the plan.');}}>Transfer plan</button></div>)}<a className="underline" href={PLANNER}>Open meeting planner</a></main>;
}
