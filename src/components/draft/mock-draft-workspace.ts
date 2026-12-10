// Manual mock drafts are local to this browser. No private team board inputs.
export type MockSlot = {round:number;slot:number;ownerTeam:string;originalTeam?:string};
export type Scenario = {id:string;name:string;selections:Record<string,string>;rounds:number;updatedAt:string};
export type Workspace = {version:1;drafts:Scenario[];activeId:string;order:MockSlot[];orderDate:string|null;highlightTeam:string};
export const slotKey=(p:Pick<MockSlot,'round'|'slot'>)=>p.round+'.'+p.slot;
export const overall=(p:Pick<MockSlot,'round'|'slot'>)=>(p.round-1)*12+p.slot;
export const pickLabel=(p:Pick<MockSlot,'round'|'slot'>)=>p.round+'.'+String(p.slot).padStart(2,'0');
export const fallbackOrder=():MockSlot[]=>Array.from({length:48},(_,i)=>({round:Math.floor(i/12)+1,slot:i%12+1,ownerTeam:'Slot '+(i%12+1)}));
export function newScenario(id:string,name:string,updatedAt:string):Scenario{return {id,name,selections:{},rounds:4,updatedAt};}
export function emptyWorkspace():Workspace{return {version:1,drafts:[newScenario('initial','My mock draft','')],activeId:'initial',order:[],orderDate:null,highlightTeam:''};}
export function normalizeOrder(raw:unknown):MockSlot[]{
 if(!Array.isArray(raw))return [];
 const seen=new Set<string>();
 const slots:MockSlot[]=[];
 for(const row of raw){
   if(!row||typeof row!=='object')continue;
   const {round,slot,ownerTeam,originalTeam}=row;
   if(!Number.isInteger(round)||round<1||round>4||!Number.isInteger(slot)||slot<1||slot>12||typeof ownerTeam!=='string'||!ownerTeam.trim())continue;
   const key=slotKey({round,slot});if(seen.has(key))continue;
   seen.add(key);slots.push({round,slot,ownerTeam,...(typeof originalTeam==='string'?{originalTeam}:{})});
 }
 return slots.sort((a,b)=>overall(a)-overall(b));
}
export function readWorkspace(raw:string|null):Workspace{
 if(!raw)return emptyWorkspace();
 const parsed=JSON.parse(raw) as Workspace;
 if(parsed.version!==1||!Array.isArray(parsed.drafts)||!parsed.drafts.length)throw Error('Unknown saved mock format');
 if(parsed.drafts.some(d=>!d||typeof d.id!=='string'||typeof d.name!=='string'||!d.selections||typeof d.selections!=='object'||Array.isArray(d.selections)))throw Error('Invalid saved mock format');
 const drafts=parsed.drafts.map(d=>({...d,rounds:Math.min(4,Math.max(1,Number(d.rounds)||4)),selections:Object.fromEntries(Object.entries(d.selections).filter(([key,id])=>/^[1-4]\.(?:[1-9]|1[0-2])$/.test(key)&&typeof id==='string'&&id))}));
 return {version:1,drafts,activeId:drafts.some(d=>d.id===parsed.activeId)?parsed.activeId:drafts[0].id,order:normalizeOrder(parsed.order),orderDate:typeof parsed.orderDate==='string'?parsed.orderDate:null,highlightTeam:typeof parsed.highlightTeam==='string'?parsed.highlightTeam:''};
}
export function assignPlayer(selections:Record<string,string>,key:string,playerId:string):Record<string,string>{
 if(Object.entries(selections).some(([k,id])=>k!==key&&id===playerId))return selections;
 return {...selections,[key]:playerId};
}
export function clearPick(selections:Record<string,string>,key:string){const next={...selections};delete next[key];return next;}
export function availableBefore(selections:Record<string,string>,order:MockSlot[],at:number){
 const before=order.filter(p=>overall(p)<at);
 return {taken:new Set(before.map(p=>selections[slotKey(p)]).filter(Boolean)),unfilled:before.filter(p=>!selections[slotKey(p)]).length};
}
export function getNextSlot(slots:MockSlot[],selections:Record<string,string>,after=0):MockSlot|undefined{return slots.find(p=>overall(p)>after&&!selections[slotKey(p)])||slots.find(p=>!selections[slotKey(p)]);}
