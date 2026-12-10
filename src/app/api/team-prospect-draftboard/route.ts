import { NextRequest, NextResponse } from 'next/server';
import {sql} from 'drizzle-orm';
import {getDb} from '@/server/db/client';
import {requireTeamUser} from '@/lib/server/session';
import {canonicalizeTeamName} from '@/lib/server/user-identity';
const headers={'Cache-Control':'private, no-store'};
function boardYear(req:NextRequest){const y=req.nextUrl.searchParams.get('year')||'2026';return ['2026','2027','2028'].includes(y)?y:null;}
function legacyData(data:Record<string,unknown>,year:string){
 const v=typeof data.boardVersion==='string'?data.boardVersion:'';
 if(year==='2027'&&v.startsWith('2027-'))return data;
 if(year==='2026'&&!v&&Array.isArray(data.orderIds))return data;
 return {};
}
export async function GET(req:NextRequest){
 try{
  const year=boardYear(req);if(!year)return NextResponse.json({error:'Invalid draft year'},{status:400,headers});
  const ident=await requireTeamUser();if(!ident)return NextResponse.json({error:'Unauthorized'},{status:401,headers});
  const res=await getDb().execute(sql`SELECT data,updated_at FROM team_prospect_draftboard_state WHERE user_id=${ident.userId} LIMIT 1`);
  const row=(res as unknown as {rows?:Array<{data:Record<string,unknown>;updated_at:string}>}).rows?.[0];
  const root=row?.data||{},boards=(root.boards||{}) as Record<string,{data:Record<string,unknown>;revision:string}>;
  return NextResponse.json({data:boards[year]?.data||legacyData(root,year),revision:boards[year]?.revision||null,updatedAt:row?.updated_at||null,team:canonicalizeTeamName(ident.team)},{headers});
 }catch(e){console.error('Prospect board load failed',e);return NextResponse.json({error:'Failed to load board'},{status:500,headers});}
}
export async function POST(req:NextRequest){
 try{
  const year=boardYear(req);if(!year)return NextResponse.json({error:'Invalid draft year'},{status:400,headers});
  const ident=await requireTeamUser();if(!ident)return NextResponse.json({error:'Unauthorized'},{status:401,headers});
  const body=await req.json().catch(()=>null);
  if(!body?.data||typeof body.data!=='object'||Array.isArray(body.data)||JSON.stringify(body.data).length>150000||!(body.revision===null||typeof body.revision==='string'))return NextResponse.json({error:'Invalid board data'},{status:400,headers});
  const revision=crypto.randomUUID();
  const patch=JSON.stringify(body.data);
  const record=JSON.stringify({boards:{[year]:{data:body.data,revision}}});
  const result=await getDb().execute(sql`
    INSERT INTO team_prospect_draftboard_state(user_id,team,data,updated_at)
    VALUES(${ident.userId},${canonicalizeTeamName(ident.team)},${record}::jsonb,now())
    ON CONFLICT(user_id) DO UPDATE SET
      team=EXCLUDED.team, updated_at=now(),
      data=jsonb_set(team_prospect_draftboard_state.data,'{boards}',
        COALESCE(team_prospect_draftboard_state.data->'boards','{}'::jsonb)||
        jsonb_build_object(${year}::text,jsonb_build_object('revision',${revision}::text,'data',
          COALESCE(team_prospect_draftboard_state.data->'boards'->${year}::text->'data',
            CASE WHEN (${year}='2027' AND team_prospect_draftboard_state.data->>'boardVersion' LIKE '2027-%') OR (${year}='2026' AND NOT (team_prospect_draftboard_state.data ? 'boardVersion')) THEN team_prospect_draftboard_state.data-'boards' ELSE '{}'::jsonb END)
          ||${patch}::jsonb)),true)
    WHERE (team_prospect_draftboard_state.data->'boards'->${year}::text->>'revision') IS NOT DISTINCT FROM ${body.revision}::text
    RETURNING updated_at
  `);
  if(!(result as unknown as {rows?:unknown[]}).rows?.length)return NextResponse.json({error:'Board changed elsewhere'},{status:409,headers});
  return NextResponse.json({revision},{headers});
 }catch(e){console.error('Prospect board save failed',e);return NextResponse.json({error:'Failed to save board'},{status:500,headers});}
}
