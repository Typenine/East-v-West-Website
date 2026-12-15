import { cache } from 'react';
import { loadPublished } from './store';
import type { Brand,Scene } from './model';
export const getPublicEdition=cache(async(season:string,key:string)=>{if(!/^20\d{2}$/.test(season)||!(key==='league'||/^(?:[1-9]|1[0-2])$/.test(key)))return null;return loadPublished(season,key);});
export function publicPresentation(p:NonNullable<Awaited<ReturnType<typeof getPublicEdition>>>,season:string,key:string){
 const e=p.edition,s=e.snapshot;
 const brand=(b:Brand):Brand=>({...b,logo:'/api/wrapped/logo?'+new URLSearchParams({season,edition:key,revision:String(p.revision),logo:b.logo}).toString()});
 const scenes:Scene[]=e.scenes.map(x=>({...x,brand:x.brand?brand(x.brand):undefined,opponent:x.opponent?brand(x.opponent):undefined,rows:x.rows?.map(r=>({...r,brand:brand(r.brand)})),race:x.race?.map(r=>({...r,brand:brand(r.brand)})),tradeSides:x.tradeSides?.map(r=>({...r,brand:brand(r.brand)})),tradeCards:x.tradeCards?.map(card=>({...card,sides:card.sides.map(side=>({...side,brand:brand(side.brand)}))}))}));
 return {snapshot:{season:s.season,throughWeek:s.throughWeek,regularWeeks:s.regularWeeks,league:brand(s.league)},scenes,music:!!e.music,sound:!!e.sound,name:e.teamId===undefined?'East v. West':s.teams.find(t=>t.id===e.teamId)?.brand.name??'Team'};
}
