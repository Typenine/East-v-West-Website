import { points, type Scene, type Snapshot, type Brand, type Layout } from './model';
export type Template = { id:string; name:string; category:string; layout:Layout; description:string };
export const TEMPLATES:Template[]=[
 {id:'intro',name:'Opening lockup',category:'Story',layout:'cover',description:'League or franchise logo and title'},
 {id:'points',name:'Big number',category:'Performance',layout:'number',description:'Total points scored'},
 {id:'games',name:'Season volume',category:'Performance',layout:'ring',description:'Completed matchups or games'},
 {id:'leader',name:'Scoring crown',category:'Performance',layout:'award',description:'Top scoring franchise'},
 {id:'ranking',name:'Scoring ladder',category:'Performance',layout:'bars',description:'Top five in points'},
 {id:'podium',name:'Top three',category:'Performance',layout:'podium',description:'Scoring podium'},
 {id:'wins',name:'Win leaders',category:'Performance',layout:'grid',description:'Regular-season wins, not playoff seeds'},
 {id:'record',name:'Record card',category:'Performance',layout:'record',description:'Team record or league-wide win leader'},
 {id:'high',name:'Highest scoring team week',category:'Performance',layout:'award',description:'Highest single team score'},
 {id:'close',name:'Photo finish',category:'Matchups',layout:'duel',description:'Closest game'},
 {id:'blowout',name:'Biggest margin',category:'Matchups',layout:'duel',description:'Largest point differential'},
 {id:'shootout',name:'Shootout',category:'Matchups',layout:'duel',description:'Highest combined score'},
 {id:'journey',name:'Season journey',category:'Analytics',layout:'grid',description:'Opening, midpoint, turning point and latest standings milestones'},
 {id:'weekly',name:'Weekly highs',category:'Analytics',layout:'grid',description:'Number of weeks each franchise led the league in scoring'},
 {id:'allplay',name:'All-play advantage',category:'Analytics',layout:'bars',description:'Expected wins from weekly all-play records'},
 {id:'luck',name:'Against the odds',category:'Analytics',layout:'split',description:'Actual wins minus all-play expected wins (not combined luck model)'},
 {id:'consistency',name:'Consistency',category:'Analytics',layout:'bars',description:'Lowest standard deviation of weekly scores'},
 {id:'rivalry',name:'Rivalry spotlight',category:'Matchups',layout:'grid',description:'Rivalry sweeps and swept teams across weeks 3 and 14'},
 {id:'trades',name:'Trade activity',category:'Transactions',layout:'number',description:'Completed trades during weeks 1 through cutoff'},
 {id:'waivers',name:'Waiver wire',category:'Transactions',layout:'number',description:'Completed waiver claims'},
 {id:'faab',name:'FAAB spend',category:'Transactions',layout:'bars',description:'Successful waiver bids, excluding transfers and penalties'},
 {id:'player',name:'MVP',category:'Players',layout:'award',description:'Official league MVP (all rostered points); team edition starter MVP'},
 {id:'playerhigh',name:'Highest scoring player week',category:'Players',layout:'award',description:'Highest starter score in one game'},
 {id:'rookie',name:'Rookie of the year',category:'Draft',layout:'award',description:'Official league ROY (all rostered points); team edition rookie starter contribution'},
 {id:'draft',name:'Draft return',category:'Draft',layout:'award',description:'Most starter points from this season’s draft picks for original drafting team'},
 {id:'history',name:'Across the years',category:'History',layout:'columns',description:'Completed prior regular-season totals'},
 {id:'quote',name:'Editorial interlude',category:'Story',layout:'quote',description:'Custom text, no fabricated statistic'},
 {id:'bigtrades',name:'Biggest trades',category:'Transactions',layout:'grid',description:'Top five trades by current Trade Analyzer asset value'},
 {id:'expensivewaivers',name:'Most expensive waiver pickups',category:'Transactions',layout:'grid',description:'Top five distinct players by largest successful FAAB bid'},
 {id:'luckiest',name:'Luckiest team',category:'Analytics',layout:'split',description:'Most wins above the combined historical and all-play expectation'},
 {id:'unluckiest',name:'Unluckiest team',category:'Analytics',layout:'split',description:'Most wins below the combined historical and all-play expectation'},
 {id:'outro',name:'Closing lockup',category:'Story',layout:'closing',description:'Closing title and branding'},
];
const signed=(n:number)=>(n>=0?'+':'')+points(n);
export function buildTemplate(id:string,s:Snapshot,teamId?:number):Scene|null{
 const t=s.teams.find(x=>x.id===teamId), brand=t?.brand??s.league, meta=TEMPLATES.find(x=>x.id===id);
 if(!meta)return null;
 const scene:Scene={id,type:'stat',layout:meta.layout,title:meta.name.toUpperCase(),caption:'',seconds:6,brand,metric:id,animation:'pop',transition:'slide'};
 const team=(id:number)=>s.teams.find(x=>x.id===id)!;
 const games=s.matches.filter(m=>!t||m.a===t.id||m.b===t.id);
 const teamRows=s.teams.map(x=>({team:x,series:s.matches.filter(m=>m.a===x.id||m.b===x.id).sort((a,b)=>a.week-b.week).map(m=>({week:m.week,value:m.a===x.id?m.scoreA:m.scoreB}))}));
 const rank=(items:{brand:Brand;label:string;value:number}[],caption:string)=>({...scene,type:'ranking' as const,rows:items.slice(0,5),caption,seconds:9});
 const scoreRank=[...s.teams].sort((a,b)=>b.points-a.points||a.brand.name.localeCompare(b.brand.name));
 const winRank=[...s.teams].sort((a,b)=>b.wins-a.wins||b.points-a.points);
 const rows=scoreRank.map((x,i)=>({brand:x.brand,label:'#'+(i+1),value:x.points}));
 const selectedRows=(r:typeof rows)=>t&&!r.slice(0,5).some(x=>x.brand.name===t.brand.name)?[...r.slice(0,4),r.find(x=>x.brand.name===t.brand.name)!]:r.slice(0,5);
 const allplay=teamRows.map(x=>({team:x.team,expected:x.series.reduce((sum,g)=>{const opponents=teamRows.filter(y=>y.team.id!==x.team.id).map(y=>y.series.find(z=>z.week===g.week)?.value).filter((v):v is number=>v!==undefined);return sum+(opponents.reduce((n,v)=>n+(g.value>v?1:g.value===v?0.5:0),0)/Math.max(1,opponents.length));},0)}));
 const weekly=Array.from({length:s.throughWeek},(_,i)=>{const values=teamRows.filter(x=>!t||x.team.id===t.id).map(x=>x.series.find(y=>y.week===i+1)?.value).filter((v):v is number=>v!==undefined);return {label:'W'+(i+1),value:values.reduce((n,v)=>n+v,0)/Math.max(1,values.length)}});
 if(id==='intro'||id==='outro')return {...scene,type:id,title:id==='intro'?s.season+' WRAPPED':'THAT’S A WRAP',caption:brand.name+' · Regular season',seconds:5};
 if(id==='quote')return {...scene,title:'A SEASON TO REMEMBER',caption:'Add your own commentary.',value:undefined};
 if(id==='points')return {...scene,title:'POINTS ON THE BOARD',value:points(t?t.points:s.teams.reduce((n,x)=>n+x.points,0)),caption:t?'Your regular-season points':'Total regular-season points',animation:'count'};
 if(id==='games')return {...scene,title:'THE REGULAR SEASON',value:String(games.length),caption:'Through week '+s.throughWeek,animation:'count',series:[{label:'Weeks complete',value:s.throughWeek/s.regularWeeks*100}]};
 if(id==='leader')return {...scene,title:'SCORING LEADER',value:points(scoreRank[0].points),caption:scoreRank[0].brand.name,brand:scoreRank[0].brand};
 if(id==='ranking')return rank(selectedRows(rows),t?'Your scoring rank: #'+(scoreRank.findIndex(x=>x.id===t.id)+1):'Regular-season points');
 if(id==='podium')return {...rank(rows.slice(0,3),'Top three by points scored'),title:'THE SCORING PODIUM'};
 if(id==='wins')return rank(selectedRows(winRank.map((x,i)=>({brand:x.brand,label:'#'+(i+1),value:x.wins}))), 'Regular-season wins; points break ties');
 if(id==='record'){const x=t??winRank[0];return {...scene,brand:x.brand,title:'THE RECORD',value:x.wins+'–'+x.losses+(x.ties?'–'+x.ties:''),caption:x.brand.name+' · Through week '+s.throughWeek};}
 if(id==='high'){const x=t??[...s.teams].sort((a,b)=>b.high-a.high)[0];return {...scene,brand:x.brand,title:'BIGGEST WEEK',value:points(x.high),caption:x.brand.name+' · Week '+x.highWeek};}
 if(['close','blowout','shootout'].includes(id)){
   const candidates=games;
   const m=[...candidates].sort((a,b)=>id==='close'?Math.abs(a.scoreA-a.scoreB)-Math.abs(b.scoreA-b.scoreB):id==='shootout'?(b.scoreA+b.scoreB)-(a.scoreA+a.scoreB):Math.abs(b.scoreA-b.scoreB)-Math.abs(a.scoreA-a.scoreB))[0];
   if(!m)return null;
   return {...scene,type:'match',brand:team(m.a).brand,opponent:team(m.b).brand,title:meta.name.toUpperCase(),value:points(id==='shootout'?m.scoreA+m.scoreB:Math.abs(m.scoreA-m.scoreB)),caption:'Week '+m.week+' · '+(id==='shootout'?'Combined points':'Point margin'),series:[{label:team(m.a).brand.name,value:m.scoreA},{label:team(m.b).brand.name,value:m.scoreB}],seconds:8};
 }
 if(id==='journey'){
   const ladder=(week:number)=>s.teams.map(x=>{
     const gs=s.matches.filter(m=>m.week<=week&&(m.a===x.id||m.b===x.id));
     const result=gs.map(m=>({score:m.a===x.id?m.scoreA:m.scoreB,opp:m.a===x.id?m.scoreB:m.scoreA}));
     return {team:x,wins:result.filter(g=>g.score>g.opp).length,ties:result.filter(g=>g.score===g.opp).length,losses:result.filter(g=>g.score<g.opp).length,points:result.reduce((n,g)=>n+g.score,0)};
   }).sort((a,b)=>(b.wins+b.ties*.5)-(a.wins+a.ties*.5)||b.points-a.points||a.team.id-b.team.id);
   const format=(x:ReturnType<typeof ladder>[number])=>x.wins+'–'+x.losses+(x.ties?'–'+x.ties:'');
   const milestones=[...new Set([1,Math.ceil(s.throughWeek/2),s.throughWeek])];
   const entries=milestones.map(w=>{
     const ranks=ladder(w),x=t?ranks.find(r=>r.team.id===t.id)!:ranks[0],pos=ranks.indexOf(x)+1;
     return {brand:x.team.brand,label:'W'+w,value:pos,heading:t?'Week '+w+' standing':w===1?'Opening leader':w===s.throughWeek?'Latest leader':'Midseason leader',detail:x.team.brand.name+' · '+format(x),display:'#'+pos};
   });
   if(s.throughWeek>1){
     const halfway=Math.ceil(s.throughWeek/2),mid=ladder(halfway),end=ladder(s.throughWeek);
     const movers=end.map((x,i)=>({x,i,gain:mid.findIndex(y=>y.team.id===x.team.id)-i})).sort((a,b)=>b.gain-a.gain);
     const m=t?movers.find(y=>y.x.team.id===t.id)!:movers[0];
     if(t||m.gain>0)entries.push({brand:m.x.team.brand,label:'W'+halfway+'–'+s.throughWeek,value:m.gain,heading:t?'Second-half rank change':'Biggest second-half climb',detail:m.x.team.brand.name,display:m.gain>0?'+'+m.gain:String(m.gain)});
     const streaks=s.teams.filter(x=>!t||x.id===t.id).map(x=>{
       let run=0,best=0,endWeek=0;
       for(const m of s.matches.filter(m=>m.a===x.id||m.b===x.id).sort((a,b)=>a.week-b.week)){
         if((m.a===x.id?m.scoreA-m.scoreB:m.scoreB-m.scoreA)>0)run++;else run=0;
         if(run>best){best=run;endWeek=m.week;}
       }
       return {x,best,endWeek};
     }).sort((a,b)=>b.best-a.best||a.endWeek-b.endWeek);
     const st=streaks[0];
     if(st?.best)entries.push({brand:st.x.brand,label:'W'+(st.endWeek-st.best+1)+'–'+st.endWeek,value:st.best,heading:'Longest winning streak',detail:st.x.brand.name,display:st.best+' W'});
   }
   return {...scene,type:'ranking',title:'THE SEASON JOURNEY',caption:'Standings, momentum and turning points · through W'+s.throughWeek,rows:entries,seconds:12};
 }
 if(id==='rivalry'){
   if(s.season!=='2026'||s.throughWeek<14)return null;
   const first=s.matches.filter(m=>m.week===3),last=s.matches.filter(m=>m.week===14);
   if(first.length!==6||last.length!==6)return null;
   const result=first.flatMap(m=>{
     const second=last.find(n=>(n.a===m.a&&n.b===m.b)||(n.a===m.b&&n.b===m.a));
     if(!second)return [];
     const d1=m.scoreA-m.scoreB,d2=(second.a===m.a?1:-1)*(second.scoreA-second.scoreB);
     if(!d1||!d2||Math.sign(d1)!==Math.sign(d2))return [];
     const winner=team(d1>0?m.a:m.b),loser=team(d1>0?m.b:m.a);
     if(t&&t.id!==winner.id&&t.id!==loser.id)return [];
     return [{brand:winner.brand,label:'',value:2,heading:winner.brand.name,detail:loser.brand.name+' · 0–2',display:'2–0'}];
   });
   return {...scene,type:'ranking',title:'RIVALRY SWEEPS',caption:result.length?'Week 3 + Week 14 · Same rival, two wins':'No rivalry sweeps in this edition',rows:result,seconds:9};
 }
 if(id==='weekly'){
   const counts=new Map(s.teams.map(x=>[x.id,0]));
   for(let w=1;w<=s.throughWeek;w++){
     const scores=teamRows.map(x=>({id:x.team.id,value:x.series.find(y=>y.week===w)?.value})).filter((x):x is {id:number;value:number}=>x.value!==undefined);
     if(!scores.length)continue;
     const max=Math.max(...scores.map(x=>Math.round(x.value*100)));
     const leaders=scores.filter(x=>Math.round(x.value*100)===max);
     for(const leader of leaders)counts.set(leader.id,(counts.get(leader.id)??0)+1/leaders.length);
   }
   const leaders=s.teams.map(x=>({brand:x.brand,label:'',value:counts.get(x.id)??0})).sort((a,b)=>b.value-a.value||a.brand.name.localeCompare(b.brand.name));
   return {...scene,type:'ranking',title:'WEEKLY HIGHS',rows:selectedRows(leaders.map((x,i)=>({...x,label:'#'+(i+1)}))),caption:'Top five · '+s.throughWeek+' completed weeks · Ties split',seconds:9};
 }
 if(id==='allplay')return rank(selectedRows([...allplay].sort((a,b)=>b.expected-a.expected).map((x,i)=>({brand:x.team.brand,label:'#'+(i+1),value:x.expected}))),'All-play expected wins');
 if(id==='luck'){const a=t?allplay.find(x=>x.team.id===t.id)!:[...allplay].sort((a,b)=>(b.team.wins+b.team.ties*.5-b.expected)-(a.team.wins+a.team.ties*.5-a.expected))[0];return {...scene,brand:a.team.brand,value:signed(a.team.wins+a.team.ties*.5-a.expected),caption:'Actual minus all-play expected wins · '+a.team.brand.name,series:[{label:'Actual',value:a.team.wins+a.team.ties*.5},{label:'Expected',value:a.expected}]};}
 if(id==='luckiest'||id==='unluckiest'){
   if(!s.extra?.luck||s.extra.luck.length!==s.teams.length)return null;
   const x=[...s.extra.luck].filter(a=>!t||a.teamId===t.id).sort((a,b)=>id==='luckiest'?b.luck-a.luck:a.luck-b.luck)[0];
   if(!x)return null;
   const franchise=team(x.teamId);
   return {...scene,brand:franchise.brand,title:t?'YOUR SCHEDULE LUCK':id==='luckiest'?'LUCKIEST TEAM':'UNLUCKIEST TEAM',value:signed(x.luck),caption:franchise.brand.name+' · Wins above/below expectation',note:'50% historical · 50% all-play',series:[{label:'Actual wins',value:franchise.wins+franchise.ties*.5},{label:'Expected wins',value:x.expected}]};
 }
 if(id==='bigtrades'){
   const data=s.extra?.tradeValues;if(!data)return null;
   const items=data.items.filter(x=>!t||x.teams.includes(t.id)).sort((a,b)=>b.value-a.value||a.week-b.week);
   if(!items.length)return null;
   return {...scene,type:'ranking',title:'BIGGEST TRADES',rows:items.slice(0,5).map((x,i)=>({brand:team(x.teams[0]).brand,label:'#'+(i+1),value:x.value,heading:x.teams.map(id=>team(id).brand.name).join(' / ').slice(0,175),detail:'W'+x.week+' · '+x.assets.slice(0,145),display:Math.round(x.value).toLocaleString('en-US')})),caption:'Current analyzer values · Both sides combined · Mid-round pick estimates',note:data.items.length+' of '+data.eligible+' trades valued league-wide',seconds:12};
 }
 if(id==='expensivewaivers'){
   if(!s.extra?.waiverClaims)return null;
   const unique=new Map<string,NonNullable<NonNullable<Snapshot['extra']>['waiverClaims']>[number]>();
   for(const x of s.extra.waiverClaims.filter(x=>!t||x.teamId===t.id).sort((a,b)=>b.faab-a.faab||a.week-b.week))if(!unique.has(x.playerId))unique.set(x.playerId,x);
   const items=[...unique.values()].slice(0,5);if(!items.length)return null;
   return {...scene,type:'ranking',title:'BIGGEST WAIVER BIDS',rows:items.map((x,i)=>({brand:team(x.teamId).brand,label:'#'+(i+1),value:x.faab,heading:x.name,detail:team(x.teamId).brand.name+' · W'+x.week,display:'return rank(selectedRows(teamRows.map(x=>{const mean=x.series.reduce((n,g)=>n+g.value,0)/x.series.length;return {brand:x.team.brand,label:'SD',value:Math.sqrt(x.series.reduce((n,g)=>n+(g.value-mean)**2,0)/x.series.length)};}).sort((a,b)=>a.value-b.value)),'Lowest weekly score standard deviation');
 if(id==='trades'||id==='waivers'||id==='faab'){
   if(!s.extra?.transactions)return null;
   const tx=s.extra.transactions.filter(x=>!t||x.teams.includes(t.id));
   if(id==='faab')return rank(selectedRows(s.teams.map(x=>({brand:x.brand,label:'$',value:s.extra!.transactions!.filter(v=>v.type==='waiver'&&v.teams.includes(x.id)).reduce((n,v)=>n+v.faab,0)})).sort((a,b)=>b.value-a.value)),'Successful waiver bids · Weeks 1–'+s.throughWeek);
   return {...scene,value:String(tx.filter(x=>x.type===(id==='trades'?'trade':'waiver')).length),caption:'Completed '+(id==='trades'?'trades':'waiver claims')+' · Weeks 1–'+s.throughWeek,animation:'count'};
 }
 if(!t&&(id==='player'||id==='rookie')){
   const winners=s.extra?.awards?.[id==='player'?'mvp':'roy'];if(!winners?.length)return null;
   const winner=winners[0],owner=winner.rosterId===null?undefined:s.teams.find(x=>x.id===winner.rosterId);
   return {...scene,brand:winners.length>1?s.league:owner?.brand??s.league,title:id==='player'?'MVP':'ROOKIE OF THE YEAR',value:points(winner.points),caption:winners.map(w=>w.name).join(' & ').slice(0,250)+(winners.length>1?' · Co-winners':owner?' · '+owner.brand.name:''),note:'Official EvW awards · All rostered points, including bench'};
 }
 if(['player','playerhigh','rookie','draft'].includes(id)){
   if(!s.extra?.players)return null;
   const eligible=s.extra.players.filter(x=>(!t||x.teamId===t.id)&&(id!=='rookie'||x.rookie)&&(id!=='draft'||x.drafted));
   // League MVP and ROY follow the player across fantasy-team changes.
   const grouped=new Map<string,typeof eligible>();
   for(const p of eligible){const g=grouped.get(p.id)??[];g.push(p);grouped.set(p.id,g);}
   const candidates=!t&&['player','rookie'].includes(id)?[...grouped.values()].map(g=>{
     const main=[...g].sort((a,b)=>b.points-a.points||a.teamId-b.teamId)[0];
     return {...main,points:g.reduce((n,p)=>n+p.points,0),teamCount:g.length};
   }):eligible.map(p=>({...p,teamCount:1}));
   const p=candidates.sort((a,b)=>(id==='playerhigh'?b.high-a.high:b.points-a.points)||a.name.localeCompare(b.name)||a.teamId-b.teamId)[0];
   if(!p)return null;
   return {...scene,brand:team(p.teamId).brand,title:id==='player'?'MVP':id==='rookie'?'ROOKIE OF THE YEAR':meta.name.toUpperCase(),value:points(id==='playerhigh'?p.high:p.points),caption:p.name+' · '+(p.teamCount>1?p.teamCount+' fantasy teams':team(p.teamId).brand.name)+(id==='playerhigh'?' · Week '+p.week:' · Starter points')};
 }
 if(id==='history'){
   if(!s.extra?.historical?.length||s.throughWeek!==s.regularWeeks)return null;
   const h=s.extra.historical.filter(x=>!t||x.teamName===t.brand.name);
   const years=[...new Set(h.map(x=>x.season))].sort();
   if(!years.length)return null;
   return {...scene,title:'ACROSS THE YEARS',series:[...years.map(y=>({label:y,value:h.filter(x=>x.season===y).reduce((n,x)=>n+x.points,0)})),{label:s.season,value:t?t.points:s.teams.reduce((n,x)=>n+x.points,0)}],caption:'Completed regular-season points',seconds:9};
 }
 return null;
}
export function availableTemplates(s:Snapshot,teamId?:number){return TEMPLATES.filter(t=>buildTemplate(t.id,s,teamId)!==null);}
export function generateEdition(s:Snapshot,teamId?:number):Scene[]{const ids=teamId===undefined?['intro','games','points','leader','podium','high','weekly','close','blowout','shootout','journey','allplay','luckiest','unluckiest','rivalry','trades','bigtrades','waivers','expensivewaivers','player','rookie','playerhigh','outro']:['intro','record','points','high','weekly','journey','ranking','close','luck','rivalry','trades','bigtrades','waivers','expensivewaivers','player','rookie','playerhigh','outro'];return ids.flatMap(id=>{const x=buildTemplate(id,s,teamId);return x?[x]:[];});}

export function templateUnavailableReason(id:string,s:Snapshot,teamId?:number):string{
 if(buildTemplate(id,s,teamId))return '';
 if(id==='rivalry')return s.season==='2026'?'Available after Week 14 is finalized.':'No configured rivalry sweep data for this season.';
 if(id==='bigtrades')return 'Trade Analyzer valuations unavailable or no fully valued trades.';
 if(id==='expensivewaivers')return 'No verified paid waiver claims; retry additional data.';
 if(id==='luckiest'||id==='unluckiest')return 'Combined luck data unavailable; retry additional data.';
 if(!teamId&&(id==='player'||id==='rookie'))return 'Official award data unavailable; retry additional data.';
 if(id==='history')return s.throughWeek<s.regularWeeks?'Available after the regular season is complete.':'No validated prior-season data.';
 if(['trades','waivers','faab'].includes(id))return 'Transaction data not loaded or unavailable. Retry additional data.';
 if(['player','playerhigh','rookie','draft'].includes(id))return !s.extra?.players?'Starter statistics not loaded or unavailable. Retry additional data.':id==='rookie'?'No verified rookie starters in this edition.':id==='draft'?'No verified draft-pick contributions in this edition.':'No eligible starters in this edition.';
 return 'No matching data for this edition.';
}

// A metric change replaces the entire data payload, rather than merging stale rows or series.
export function replaceSceneMetric(previous:Scene,id:string,s:Snapshot,teamId?:number):Scene{
 const next=buildTemplate(id,s,teamId);
 return next?{...next,id:previous.id,metric:id,seconds:previous.seconds}:previous;
}
+x.faab})),caption:'Highest successful bid per player · FAAB',seconds:10};
 }
 if(id==='consistency')return rank(selectedRows(teamRows.map(x=>{const mean=x.series.reduce((n,g)=>n+g.value,0)/x.series.length;return {brand:x.team.brand,label:'SD',value:Math.sqrt(x.series.reduce((n,g)=>n+(g.value-mean)**2,0)/x.series.length)};}).sort((a,b)=>a.value-b.value)),'Lowest weekly score standard deviation');
 if(id==='trades'||id==='waivers'||id==='faab'){
   if(!s.extra?.transactions)return null;
   const tx=s.extra.transactions.filter(x=>!t||x.teams.includes(t.id));
   if(id==='faab')return rank(selectedRows(s.teams.map(x=>({brand:x.brand,label:'$',value:s.extra!.transactions!.filter(v=>v.type==='waiver'&&v.teams.includes(x.id)).reduce((n,v)=>n+v.faab,0)})).sort((a,b)=>b.value-a.value)),'Successful waiver bids · Weeks 1–'+s.throughWeek);
   return {...scene,value:String(tx.filter(x=>x.type===(id==='trades'?'trade':'waiver')).length),caption:'Completed '+(id==='trades'?'trades':'waiver claims')+' · Weeks 1–'+s.throughWeek,animation:'count'};
 }
 if(['player','playerhigh','rookie','draft'].includes(id)){
   if(!s.extra?.players)return null;
   const eligible=s.extra.players.filter(x=>(!t||x.teamId===t.id)&&(id!=='rookie'||x.rookie)&&(id!=='draft'||x.drafted));
   // League MVP and ROY follow the player across fantasy-team changes.
   const grouped=new Map<string,typeof eligible>();
   for(const p of eligible){const g=grouped.get(p.id)??[];g.push(p);grouped.set(p.id,g);}
   const candidates=!t&&['player','rookie'].includes(id)?[...grouped.values()].map(g=>{
     const main=[...g].sort((a,b)=>b.points-a.points||a.teamId-b.teamId)[0];
     return {...main,points:g.reduce((n,p)=>n+p.points,0),teamCount:g.length};
   }):eligible.map(p=>({...p,teamCount:1}));
   const p=candidates.sort((a,b)=>(id==='playerhigh'?b.high-a.high:b.points-a.points)||a.name.localeCompare(b.name)||a.teamId-b.teamId)[0];
   if(!p)return null;
   return {...scene,brand:team(p.teamId).brand,title:id==='player'?'MVP':id==='rookie'?'ROOKIE OF THE YEAR':meta.name.toUpperCase(),value:points(id==='playerhigh'?p.high:p.points),caption:p.name+' · '+(p.teamCount>1?p.teamCount+' fantasy teams':team(p.teamId).brand.name)+(id==='playerhigh'?' · Week '+p.week:' · Starter points')};
 }
 if(id==='history'){
   if(!s.extra?.historical?.length||s.throughWeek!==s.regularWeeks)return null;
   const h=s.extra.historical.filter(x=>!t||x.teamName===t.brand.name);
   const years=[...new Set(h.map(x=>x.season))].sort();
   if(!years.length)return null;
   return {...scene,title:'ACROSS THE YEARS',series:[...years.map(y=>({label:y,value:h.filter(x=>x.season===y).reduce((n,x)=>n+x.points,0)})),{label:s.season,value:t?t.points:s.teams.reduce((n,x)=>n+x.points,0)}],caption:'Completed regular-season points',seconds:9};
 }
 return null;
}
export function availableTemplates(s:Snapshot,teamId?:number){return TEMPLATES.filter(t=>buildTemplate(t.id,s,teamId)!==null);}
export function generateEdition(s:Snapshot,teamId?:number):Scene[]{const ids=teamId===undefined?['intro','games','points','leader','podium','high','weekly','close','blowout','shootout','journey','allplay','trades','player','rookie','playerhigh','outro']:['intro','record','points','high','weekly','journey','ranking','close','luck','trades','player','rookie','playerhigh','outro'];return ids.flatMap(id=>{const x=buildTemplate(id,s,teamId);return x?[x]:[];});}

export function templateUnavailableReason(id:string,s:Snapshot,teamId?:number):string{
 if(buildTemplate(id,s,teamId))return '';
 if(id==='rivalry')return 'No completed configured rivalry matchup for this season.';
 if(id==='history')return s.throughWeek<s.regularWeeks?'Available after the regular season is complete.':'No validated prior-season data.';
 if(['trades','waivers','faab'].includes(id))return 'Transaction data not loaded or unavailable. Retry additional data.';
 if(['player','playerhigh','rookie','draft'].includes(id))return !s.extra?.players?'Starter statistics not loaded or unavailable. Retry additional data.':id==='rookie'?'No verified rookie starters in this edition.':id==='draft'?'No verified draft-pick contributions in this edition.':'No eligible starters in this edition.';
 return 'No matching data for this edition.';
}

// A metric change replaces the entire data payload, rather than merging stale rows or series.
export function replaceSceneMetric(previous:Scene,id:string,s:Snapshot,teamId?:number):Scene{
 const next=buildTemplate(id,s,teamId);
 return next?{...next,id:previous.id,metric:id,seconds:previous.seconds}:previous;
}
