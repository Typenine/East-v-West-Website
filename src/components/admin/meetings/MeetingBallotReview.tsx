'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import CreatePollWizard from '@/components/admin/votes/CreatePollWizard';
import { initialBuilderState, newQuestion, type BuilderState, type AdminPollEntry, type Suggestion } from '@/components/admin/votes/types';
import { upcomingBallot } from '@/lib/votes/ballot-queue';
const PLANNER='https://discord-meeting-app.vercel.app';
type Item={title:string;notes:string;suggestionId:string;disposition:string};
type RecordData={title:string;source:string;agenda:Item[]};
export default function MeetingBallotReview(){
 const [record,setRecord]=useState<RecordData|null>(null),[suggestions,setSuggestions]=useState<Suggestion[]>([]),[polls,setPolls]=useState<AdminPollEntry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[seed,setSeed]=useState<BuilderState|null>(null),[created,setCreated]=useState(false);
 useEffect(()=>{
  const listener=(event:MessageEvent)=>{
   if(event.origin!==PLANNER||event.source!==window.opener||event.data?.type!=='evw-meeting-record')return;
   const r=event.data.record;
   if(!r||typeof r.title!=='string'||!Array.isArray(r.agenda)||r.agenda.length>100||!['league','test'].includes(r.source)){setError('Invalid meeting record.');return;}
   if(r.source!=='league'){setError('Test meeting records cannot create official ballots.');return;}
   setRecord({title:r.title.slice(0,200),source:r.source,agenda:r.agenda.filter((i:Item)=>i&&typeof i.title==='string'&&typeof i.notes==='string'&&typeof i.suggestionId==='string'&&i.disposition==='ballot')});
  };
  window.addEventListener('message',listener);window.opener?.postMessage({type:'evw-ballot-review-ready'},PLANNER);
  let live=true;
  Promise.all([fetch('/api/suggestions',{cache:'no-store'}),fetch('/api/admin/votes',{cache:'no-store'})]).then(async ([a,b])=>{if(!a.ok||!b.ok)throw Error('Could not load current ballot eligibility.');const s=await a.json(),p=await b.json();if(!Array.isArray(s)||!Array.isArray(p))throw Error('Invalid league data.');if(live){setSuggestions(s);setPolls(p);}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;window.removeEventListener('message',listener);};
 },[]);
 const eligible=new Set(upcomingBallot(suggestions,polls.map(p=>p.poll),true).map(s=>s.id));
 const ready=record?.agenda.filter((i,n,a)=>eligible.has(i.suggestionId)&&a.findIndex(x=>x.suggestionId===i.suggestionId)===n)??[];
 function build(){if(!record||!ready.length||loading||error)return;const questions=ready.map(i=>({...newQuestion('yes_no'),text:i.title,description:i.notes,linkedSuggestionId:i.suggestionId,thresholdType:'majority'}));setSeed({...initialBuilderState(),title:record.title+' • Formal ballot',questions:questions as BuilderState['questions']});}
 return <main className="container mx-auto max-w-5xl p-6 space-y-4"><h1 className="text-2xl font-bold">Official ballot review</h1><p className="text-sm text-[var(--muted)]">Only eligible proposals marked for formal voting are included. Review the existing ballot builder before saving or publishing anything.</p>{error&&<p role="alert" className="text-red-500">{error}</p>}{created?<p>Ballot saved. <Link href="/admin/votes" className="underline">Manage ballots</Link>.</p>:seed?<CreatePollWizard suggestions={suggestions} suggestionsLoading={loading} initialState={seed} onCancel={()=>setSeed(null)} onCreated={()=>{setCreated(true);setSeed(null);}}/>:<><p>{loading?'Checking league eligibility…':record?record.title:'Open a completed league meeting from the Discord Meeting App to begin.'}</p>{record&&<><p>{ready.length} eligible proposal(s) · {record.agenda.length-ready.length} excluded (duplicate, already linked or no longer eligible).</p>{ready.map(i=><div key={i.suggestionId} className="rounded border border-[var(--border)] p-3">{i.title}</div>)}<button className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-40" disabled={loading||!!error||!ready.length} onClick={build}>Review draft ballot</button></>}</>}</main>;
}
