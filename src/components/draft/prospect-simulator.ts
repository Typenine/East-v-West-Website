import type {BoardPlayer} from './prospect-research-data';
export type Pick={slot:number;round:number;ownerTeam:string};
export type MockPick=Pick&{player:BoardPlayer};
export function simulate(pool:BoardPlayer[],picks:Pick[],variance:number,preferences:Record<string,string>,random:()=>number=Math.random){
 const remaining=[...pool];return picks.flatMap(pick=>{
  if(!remaining.length)return [];let best=0,score=Infinity;
  remaining.forEach((p,i)=>{const rank=p.baselineRank||i+1;const v=rank+(random()-.5)*variance-(preferences[pick.ownerTeam]===p.pos?Math.min(5,variance+2):0);if(v<score){score=v;best=i;}});
  return [{...pick,player:remaining.splice(best,1)[0]}];
 });
}
