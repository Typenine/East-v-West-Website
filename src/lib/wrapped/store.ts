import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db/client';
import { firstRowFromExecute, rowsFromExecute } from '@/server/db/execute-rows';
import type { Edition, SavedEdition } from './model';
export type PublishedEdition={edition:Edition;logos:Record<string,string>;publishedAt:string;revision:number};
function parse<T>(v:unknown):T{return (typeof v==='string'?JSON.parse(v):v) as T;}
const iso=(x:unknown)=>x instanceof Date?x.toISOString():String(x);
function saved(r:Record<string,unknown>):SavedEdition{return {revision:Number(r.revision),updatedAt:iso(r.updated_at),edition:parse<Edition>(r.draft),history:parse<SavedEdition['history']>(r.history),publishedAt:r.published_at?iso(r.published_at):null};}
export async function loadDraft(season:string,key:string):Promise<SavedEdition|null>{
 const r=firstRowFromExecute(await getDb().execute(sql`SELECT revision,updated_at,draft,history,published_at FROM wrapped_editions WHERE season=${season} AND edition_key=${key}`));return r?saved(r):null;
}
export async function saveDraft(season:string,key:string,edition:Edition,revision:number):Promise<SavedEdition|null>{
 const json=JSON.stringify(edition);
 const r=firstRowFromExecute(await getDb().execute(revision===0?
 sql`INSERT INTO wrapped_editions(season,edition_key,draft) VALUES(${season},${key},${json}::jsonb) ON CONFLICT DO NOTHING RETURNING revision,updated_at,draft,history,published_at`:
 sql`UPDATE wrapped_editions SET draft=${json}::jsonb, revision=revision+1, updated_at=now(), history=(SELECT COALESCE(jsonb_agg(item ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(jsonb_build_array(jsonb_build_object('revision',revision,'updatedAt',updated_at,'edition',draft)) || history) WITH ORDINALITY AS h(item,ord) WHERE ord<=15) WHERE season=${season} AND edition_key=${key} AND revision=${revision} RETURNING revision,updated_at,draft,history,published_at`));
 return r?saved(r):null;
}
export async function setPublished(season:string,key:string,revision:number,pub:PublishedEdition|null):Promise<boolean>{
 const r=firstRowFromExecute(await getDb().execute(sql`UPDATE wrapped_editions SET published=${pub?JSON.stringify(pub):null}::jsonb,published_at=${pub?.publishedAt??null}::timestamptz WHERE season=${season} AND edition_key=${key} AND revision=${revision} RETURNING revision`));return !!r;
}
export async function loadPublished(season:string,key:string):Promise<Omit<PublishedEdition,'logos'>|null>{
 const r=firstRowFromExecute(await getDb().execute(sql`SELECT published - 'logos' AS published FROM wrapped_editions WHERE season=${season} AND edition_key=${key} AND published_at IS NOT NULL`));return r?.published?parse<Omit<PublishedEdition,'logos'>>(r.published):null;
}
export async function listPublished():Promise<{season:string;key:string;name:string;publishedAt:string}[]>{
 const rows=rowsFromExecute(await getDb().execute(sql`SELECT season,edition_key,published_at,CASE WHEN edition_key='league' THEN 'League Wrapped' ELSE (SELECT t->'brand'->>'name' FROM jsonb_array_elements(published->'edition'->'snapshot'->'teams') t WHERE t->>'id'=edition_key LIMIT 1) END AS name FROM wrapped_editions WHERE published_at IS NOT NULL ORDER BY season DESC,edition_key`));
 return rows.map(r=>({season:String(r.season),key:String(r.edition_key),name:String(r.name??'Team Wrapped'),publishedAt:iso(r.published_at)}));
}

export async function loadPublishedLogo(season:string,key:string,revision:number,logo:string):Promise<string|null>{
 const r=firstRowFromExecute(await getDb().execute(sql`SELECT published->'logos'->>${logo} AS image FROM wrapped_editions WHERE season=${season} AND edition_key=${key} AND published_at IS NOT NULL AND (published->>'revision')::integer=${revision}`));return typeof r?.image==='string'?r.image:null;
}
