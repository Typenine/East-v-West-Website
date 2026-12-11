import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicEdition,publicPresentation } from '@/lib/wrapped/public';
import PublicPresentation from '@/components/wrapped/PublicPresentation';
export const dynamic='force-dynamic';
type Props={params:Promise<{season:string;edition:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {season,edition}=await params;if(edition==='league')return {title:'Not found',robots:{index:false,follow:false}};
 const p=await getPublicEdition(season,edition);if(!p)return {title:'Not found',robots:{index:false,follow:false}};
 const view=publicPresentation(p,season,edition),title=view.name+' '+season+' Wrapped',description='The official East v. West franchise regular-season recap.';
 const img=p.edition.snapshot.teams.find(t=>t.id===p.edition.teamId)?.brand.logo??'/pwa/east-v-west-logo.png';
 return {title,description,openGraph:{title,description,url:'https://east-v-west-website.vercel.app/wrapped/'+season+'/'+edition,images:[{url:'https://east-v-west-website.vercel.app'+img}]},twitter:{card:'summary',title,description}};
}
export default async function Page({params}:Props){const {season,edition}=await params;if(edition==='league')notFound();const p=await getPublicEdition(season,edition);if(!p)notFound();return <PublicPresentation {...publicPresentation(p,season,edition)}/>;}
