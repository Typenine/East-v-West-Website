import { loadPublishedLogo } from '@/lib/wrapped/store';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){
 const p=new URL(req.url).searchParams,season=p.get('season')??'',key=p.get('edition')??'',revision=Number(p.get('revision')),logo=p.get('logo')??'';
 if(!/^20\d{2}$/.test(season)||!(key==='league'||/^(?:[1-9]|1[0-2])$/.test(key))||!Number.isSafeInteger(revision)||revision<1||!logo.startsWith('/assets/teams/')||logo.length>400)return new Response(null,{status:404});
 try{const data=await loadPublishedLogo(season,key,revision,logo);if(!data)return new Response(null,{status:404});
  const m=data.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);if(!m)return new Response(null,{status:404});
  return new Response(Uint8Array.from(Buffer.from(m[2],'base64')),{headers:{'Content-Type':m[1],'Cache-Control':'public, max-age=86400, immutable','X-Content-Type-Options':'nosniff'}});
 }catch(e){console.error('[wrapped] published logo',e);return new Response(null,{status:503});}
}
