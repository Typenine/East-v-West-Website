import Link from 'next/link';
import { listPublished } from '@/lib/wrapped/store';
export const dynamic='force-dynamic';
export const metadata={title:'Wrapped archive | East v. West'};
export default async function WrappedArchive(){
 const editions=await listPublished().catch(e=>{console.error('[wrapped] archive unavailable',e);return null;});
 return <main className="mx-auto max-w-5xl px-4 py-10 space-y-6"><header className="rounded-2xl bg-[#08111f] p-6 text-white"><p className="text-xs text-[#bf9944] font-bold tracking-widest">EAST V. WEST / HISTORY</p><h1 className="text-4xl font-black">Wrapped archive</h1><p>Published regular-season recaps.</p></header>{editions===null?<p>The archive is temporarily unavailable.</p>:editions.length===0?<p>No editions have been published.</p>:Array.from(new Set(editions.map(e=>e.season))).map(year=><section key={year} className="space-y-3"><h2 className="text-xl font-bold">{year}</h2><div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">{editions.filter(e=>e.season===year).map(e=><Link key={e.key} href={'/wrapped/'+year+(e.key==='league'?'':'/'+e.key)} className="rounded-xl border border-[var(--border)] p-4 font-bold hover:border-[#0b5f98]">{e.name}</Link>)}</div></section>)}</main>;
}
