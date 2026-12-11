import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicEdition,publicPresentation } from '@/lib/wrapped/public';
import PublicPresentation from '@/components/wrapped/PublicPresentation';
export const dynamic='force-dynamic';
type Props={params:Promise<{season:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {season}=await params,p=await getPublicEdition(season,'league');
 if(!p)return {title:'Not found',robots:{index:false,follow:false}};
 const title='East v. West '+season+' Wrapped',description='The official regular-season recap. Tap through the year in EvW fantasy football.';
 return {title,description,openGraph:{title,description,url:'https://east-v-west-website.vercel.app/wrapped/'+season,images:[{url:'https://east-v-west-website.vercel.app/pwa/east-v-west-logo.png'}]},twitter:{card:'summary',title,description}};
}
export default async function Page({params}:Props){const {season}=await params,p=await getPublicEdition(season,'league');if(!p)notFound();return <PublicPresentation {...publicPresentation(p,season,'league')}/>;}
