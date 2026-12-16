import { points, type Scene, type Snapshot, type Brand, type Layout } from './model';
export type Template = { id:string; name:string; category:string; layout:Layout; description:string };
export const TEMPLATES:Template[]=[
 {id:'intro',name:'Opening lockup',category:'Story',layout:'cover',description:'League or franchise logo and title'},
 {id:'points',name:'Big number',category:'Performance',layout:'number',description:'Total points scored'},
 {id:'games',name:'Games played',category:'Performance',layout:'ring',description:'Completed matchups or games'},
 {id:'seasonvolume',name:'Season in numbers',category:'Performance',layout:'split',description:'Games played and total fantasy points on one slide'},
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
 {id:'silver',name:'The Weekly Silver Medal',category:'Analytics',layout:'grid',description:'Most second-place weekly scoring finishes'},
 {id:'median',name:'The Perfectly Average',category:'Analytics',layout:'grid',description:'Most weeks closest to the league median'},
 {id:'cardiac',name:'The Cardiac Kids',category:'Matchups',layout:'grid',description:'Most wins or losses decided by strictly fewer than ten points'},
 {id:'villain',name:'The Weekly Villain',category:'Matchups',layout:'duel',description:'Most cumulative points scored by a franchise against one particular opponent'},
 {id:'streaks',name:'Longest Winning/Losing Streak',category:'Analytics',layout:'grid',description:'Longest consecutive wins and losses, with week ranges'},
 {id:'upset',name:'The Upset',category:'Matchups',layout:'duel',description:'Largest winning margin by an underdog, using pregame projections or entering-week scoring averages'},
 {id:'allplay',name:'All-play advantage',category:'Analytics',layout:'bars',description:'Expected wins from weekly all-play records'},
 {id:'luck',name:'Against the odds',category:'Analytics',layout:'split',description:'Actual wins minus all-play expected wins (not combined luck model)'},
 {id:'consistency',name:'Consistency Award',category:'Analytics',layout:'grid',description:'Lowest standard deviation of weekly scores'},
 {id:'rivalry',name:'Rivalry spotlight',category:'Matchups',layout:'grid',description:'Rivalry sweeps and swept teams across weeks 3 and 14'},
 {id:'trades',name:'Trade activity',category:'Transactions',layout:'number',description:'Completed trades during weeks 1 through cutoff'},
 {id:'waivers',name:'Waiver wire',category:'Transactions',layout:'number',description:'Completed waiver claims'},
 {id:'faab',name:'FAAB spend',category:'Transactions',layout:'bars',description:'Successful waiver bids, excluding transfers and penalties'},
 {id:'player',name:'MVP',category:'Players',layout:'award',description:'Official league MVP (all rostered points); team edition starter MVP'},
 {id:'tradedplayer',name:'Highest scoring traded player',category:'Players',layout:'award',description:'Full-season and post-trade points of the highest-scoring player moved in a completed trade'},
 {id:'playerhigh',name:'Highest scoring player week',category:'Players',layout:'award',description:'Highest starter score in one game'},
 {id:'rookie',name:'Rookie of the year',category:'Draft',layout:'award',description:'Official league ROY (all rostered points); team edition rookie starter contribution'},
 {id:'draft',name:'Draft return',category:'Draft',layout:'award',description:'Most starter points from this season’s draft picks for original drafting team'},
 {id:'seasonrecord',name:'Single-season scoring record',category:'History',layout:'award',description:'New all-time regular-season points record, previous holder and margin'},
 {id:'history',name:'Across the years',category:'History',layout:'columns',description:'Completed prior regular-season totals'},
 {id:'quote',name:'Editorial interlude',category:'Story',layout:'quote',description:'Custom text, no fabricated statistic'},
 {id:'bigtrades',name:'Biggest trades',category:'Transactions',layout:'grid',description:'Top three trades by current Trade Analyzer asset value, with assets received by each team'},
 {id:'expensivewaivers',name:'Most expensive waiver pickups',category:'Transactions',layout:'grid',description:'Top five distinct players by largest successful FAAB bid'},
 {id:'luckiest',name:'Luckiest team',category:'Analytics',layout:'split',description:'Most wins above the combined historical and all-play expectation'},
 {id:'unluckiest',name:'Unluckiest team',category:'Analytics',layout:'split',description:'Most wins below the combined historical and all-play expectation'},
 {id:"heartbreaker",name:"The Heartbreaker",category:"Matchups",layout:"duel",description:"Highest-scoring losing team in a game"},
 {id:"robbery",name:"Highway Robbery",category:"Matchups",layout:"duel",description:"Lowest-scoring winning team in a game"},
 {id:"gauntlet",name:"The Gauntlet",category:"Analytics",layout:"award",description:"Most points scored against a franchise"},
 {id:"easyroad",name:"The Easy Road",category:"Analytics",layout:"award",description:"Fewest points scored against a franchise"},
 {id:"feast",name:"Feast or Famine",category:"Analytics",layout:"award",description:"Highest weekly scoring standard deviation"},
 {id:"latebloomer",name:"Late Bloomer",category:"Analytics",layout:"award",description:"Largest increase in average weekly scoring"},
 {id:"collapse",name:"The Collapse",category:"Analytics",layout:"award",description:"Largest decline in average weekly scoring"},
 {id:"draftsteal",name:"Draft Steal",category:"Draft",layout:"award",description:"Starter points multiplied by overall draft slot; favors later productive picks"},
 {id:"waiversteal",name:"Waiver Steal",category:"Transactions",layout:"award",description:"Starter points after claim per FAAB dollar, with a $1 floor"},
 {id:"recordbreak",name:"Franchise History",category:"History",layout:"award",description:"Highest team game compared with previous regular-season league record"},
 {id:"benchregret",name:"The Bench Regret",category:"Players",layout:"award",description:"Highest bench score in a single week"},
 {id:"carryjob",name:"The One-Man Army",category:"Players",layout:"award",description:"Highest share of a franchise’s full regular-season scoring contributed by one player as a starter"},
 {id:"tradefrenzy",name:"Trade Frenzy",category:"Transactions",layout:"bars",description:"Most completed trades by franchise"},
 {id:"quiet",name:"The Quiet Ones",category:"Transactions",layout:"grid",description:"Fewest completed trade, waiver and free-agent transactions"},
 {id:"playoffpush",name:"Playoff Push",category:"Analytics",layout:"grid",description:"Provisional top-seven changes in final four completed weeks (2026)"},
 {id:"standingsrace",name:"Animated Standings",category:"Analytics",layout:"line",description:"Weekly cumulative standings rank of leading franchises"},
 {id:'tradefeature',name:'Blockbuster Trade',category:'Transactions',layout:'duel',description:'Highest-valued two-team deal with assets received on both sides'},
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
 const scope=t?s.teams.filter(x=>x.id===t.id):s.teams;
 const weeklyGames=games.flatMap(m=>[{teamId:m.a,opponent:m.b,score:m.scoreA,against:m.scoreB,week:m.week},{teamId:m.b,opponent:m.a,score:m.scoreB,against:m.scoreA,week:m.week}]).filter(x=>!t||x.teamId===t.id);
 const standings=(week:number)=>s.teams.map(x=>{
   const g=s.matches.filter(m=>m.week<=week&&(m.a===x.id||m.b===x.id));
   const wins=g.reduce((n,m)=>{const d=(m.a===x.id?1:-1)*(m.scoreA-m.scoreB);return n+(d>0?1:d===0?.5:0)},0);
   const pf=g.reduce((n,m)=>n+(m.a===x.id?m.scoreA:m.scoreB),0);
   return {team:x,wins,pf};
 }).sort((a,b)=>b.wins-a.wins||b.pf-a.pf||a.team.id-b.team.id);
 if(id==='heartbreaker'||id==='robbery'){
   const x=weeklyGames.filter(g=>id==='heartbreaker'?g.score<g.against:g.score>g.against).sort((a,b)=>id==='heartbreaker'?b.score-a.score:a.score-b.score)[0];if(!x)return null;
   return {...scene,type:'match',brand:team(x.teamId).brand,opponent:team(x.opponent).brand,value:points(x.score),caption:team(x.teamId).brand.name+' · Week '+x.week+' · '+(id==='heartbreaker'?'Lost despite this score':'Won with this score'),series:[{label:team(x.teamId).brand.name,value:x.score},{label:team(x.opponent).brand.name,value:x.against}],seconds:8};
 }
 if(id==='gauntlet'||id==='easyroad'){
   const x=[...scope].sort((a,b)=>id==='gauntlet'?b.against-a.against:a.against-b.against)[0];
   return {...scene,brand:x.brand,value:points(x.against/s.throughWeek),caption:x.brand.name+' · Opponent points per game',note:points(x.against)+' total points against'};
 }
 if(id==='feast'){
   const scores=teamRows.filter(x=>!t||x.team.id===t.id).map(x=>{const mean=x.series.reduce((n,g)=>n+g.value,0)/x.series.length;return {team:x.team,sd:Math.sqrt(x.series.reduce((n,g)=>n+(g.value-mean)**2,0)/x.series.length)};}).sort((a,b)=>b.sd-a.sd);
   return {...scene,brand:scores[0].team.brand,value:points(scores[0].sd),caption:scores[0].team.brand.name+' · Weekly scoring standard deviation'};
 }
 if(id==='latebloomer'||id==='collapse'){
   if(s.throughWeek<4)return null;
   const half=Math.floor(s.throughWeek/2);
   const avg=(x:{value:number}[])=>x.reduce((n,g)=>n+g.value,0)/x.length;
   const changes=teamRows.filter(x=>!t||x.team.id===t.id).map(x=>({team:x.team,first:avg(x.series.slice(0,half)),last:avg(x.series.slice(half))})).sort((a,b)=>id==='latebloomer'?(b.last-b.first)-(a.last-a.first):(a.last-a.first)-(b.last-b.first));
   const x=changes[0],delta=x.last-x.first;if(!t&&(id==='latebloomer'?delta<=0:delta>=0))return null;
   return {...scene,layout:'split',brand:x.team.brand,value:signed(delta),caption:x.team.brand.name+' · Change in points per game',series:[{label:'First half',value:x.first},{label:'Second half',value:x.last}]};
 }
 if(id==='carryjob'){
   if(!s.extra?.players)return null;
   // Player totals are already aggregated by player and roster across finalized weeks.
   // Only starter contributions belong in the numerator of a franchise scoring share.
   const byPlayer=new Map<string,{id:string;name:string;teamId:number;points:number}>();
   for(const p of s.extra.players){
     if(t&&p.teamId!==t.id)continue;
     const owner=s.teams.find(x=>x.id===p.teamId);
     if(!owner||owner.points<=0||!Number.isFinite(p.points))continue;
     const key=p.teamId+':'+p.id,prior=byPlayer.get(key);
     if(prior)prior.points+=p.points;else byPlayer.set(key,{id:p.id,name:p.name,teamId:p.teamId,points:p.points});
   }
   const candidates=[...byPlayer.values()].filter(x=>x.points>0).map(x=>({...x,total:team(x.teamId).points,share:x.points/team(x.teamId).points*100})).sort((a,b)=>b.share-a.share||b.points-a.points||a.name.localeCompare(b.name)||a.teamId-b.teamId);
   const x=candidates[0];if(!x)return null;
   return {...scene,brand:team(x.teamId).brand,playerId:/^\d+$/.test(x.id)?x.id:undefined,value:x.share.toFixed(1)+'%',caption:x.name+' · '+team(x.teamId).brand.name,note:points(x.points)+' of '+points(x.total)+' team points · Full regular season',seconds:8};
 }
 if(id==='benchregret'){
   const x=[...(s.extra?.benchHighs??[])].filter(x=>!t||x.teamId===t.id).sort((a,b)=>b.points-a.points)[0];if(!x)return null;
   return {...scene,brand:team(x.teamId).brand,playerId:/^\d+$/.test(x.id)?x.id:undefined,value:points(x.points),caption:x.name+' · '+team(x.teamId).brand.name+' · Week '+x.week,note:'Points from a non-starter'};
 }
 if(id==='draftsteal'){
   const x=[...(s.extra?.players??[])].filter(x=>x.drafted&&x.rookie&&x.draftSlot&&x.points>0&&(!t||x.teamId===t.id)).sort((a,b)=>b.points*b.draftSlot!-a.points*a.draftSlot!)[0];if(!x)return null;
   return {...scene,brand:team(x.teamId).brand,playerId:/^\d+$/.test(x.id)?x.id:undefined,value:points(x.points),caption:x.name+' · Pick '+x.draftSlot+' overall',note:'Steal index = starter points × draft slot'};
 }
 if(id==='waiversteal'){
   const x=[...(s.extra?.waiverReturns??[])].filter(x=>!t||x.teamId===t.id).sort((a,b)=>b.points/Math.max(1,b.faab)-a.points/Math.max(1,a.faab))[0];if(!x)return null;
   return {...scene,brand:team(x.teamId).brand,playerId:/^\d+$/.test(x.id)?x.id:undefined,value:points(x.points),caption:x.name+' · '+team(x.teamId).brand.name+' · FAAB '+x.faab,note:'Starter points after claim · '+points(x.points/Math.max(1,x.faab))+' per FAAB dollar ($1 floor)'};
 }
 if(id==='seasonrecord'){
   if(s.throughWeek!==s.regularWeeks||!s.extra?.historical?.length)return null;
   const years=Array.from({length:Math.max(0,Number(s.season)-2023)},(_,i)=>String(2023+i));
   if(!years.length)return null;
   const historical=s.extra.historical.filter(x=>years.includes(x.season));
   // Require a complete, nonduplicated history of every prior team-season.
   if(years.some(y=>{const rows=historical.filter(r=>r.season===y);return rows.length!==12||new Set(rows.map(r=>r.teamName)).size!==12||rows.some(r=>!Number.isFinite(r.points)||r.games<13);}))return null;
   const previous=[...historical].sort((a,b)=>b.points-a.points||a.season.localeCompare(b.season)||a.teamName.localeCompare(b.teamName))[0];
   const leader=[...s.teams].sort((a,b)=>b.points-a.points||a.brand.name.localeCompare(b.brand.name))[0];
   if(!leader||!previous||(t&&leader.id!==t.id)||Math.round(leader.points*100)<=Math.round(previous.points*100))return null;
   const margin=Math.round((leader.points-previous.points)*100)/100;
   return {...scene,title:'NEW SEASON SCORING RECORD',brand:leader.brand,record:true,value:points(leader.points),caption:leader.brand.name+' · '+s.season+' regular season',note:'Previous record: '+previous.teamName+' ('+previous.season+') · '+points(previous.points)+' pts · Broken by '+points(margin)+' pts',animation:'count',seconds:9};
 }
 if(id==='recordbreak'){
   const prior=s.extra?.priorTeamHigh;if(prior===undefined||t)return null;
   const x=[...s.teams].sort((a,b)=>b.high-a.high)[0];
   return {...scene,title:x.high>prior?'NEW LEAGUE RECORD':'CHASING HISTORY',brand:x.brand,value:points(x.high),caption:x.brand.name+' · Week '+x.highWeek,note:'Previous regular-season game record: '+points(prior),record:x.high>prior};
 }
 if(id==='tradefrenzy'||id==='quiet'){
   const tx=s.extra?.transactions;if(!tx)return null;
   const list=s.teams.map(x=>({brand:x.brand,label:'',value:tx.filter(v=>v.teams.includes(x.id)&&(id!=='tradefrenzy'||v.type==='trade')).length})).sort((a,b)=>id==='quiet'?a.value-b.value:b.value-a.value);
   return rank(selectedRows(list.map((x,i)=>({...x,label:'#'+(i+1),display:String(x.value)}))),id==='quiet'?'Fewest completed transactions':'Completed trades by franchise');
 }
 if(id==='standingsrace'){
   const ordered=standings(s.throughWeek);const chosen=t?[ordered.find(x=>x.team.id===t.id)!]:ordered.slice(0,5);
   const race=chosen.map(x=>({brand:x.team.brand,values:Array.from({length:s.throughWeek},(_,i)=>standings(i+1).findIndex(y=>y.team.id===x.team.id)+1)}));
   return {...scene,title:'THE STANDINGS RACE',race,caption:t?'Your weekly standings position':'Final top five · Weekly standings positions',note:'Record, then cumulative points as tiebreaker',seconds:12};
 }
 if(id==='playoffpush'){
   if(s.season!=='2026'||s.throughWeek<4)return null;
   const start=s.throughWeek-3,old=standings(start).slice(0,7),now=standings(s.throughWeek).slice(0,7);
   const changed=[...now.filter(x=>!old.some(y=>y.team.id===x.team.id)).map(x=>({x,entered:true})),...old.filter(x=>!now.some(y=>y.team.id===x.team.id)).map(x=>({x,entered:false}))].filter(x=>!t||x.x.team.id===t.id);
   return {...scene,type:'ranking',title:'THE PLAYOFF PUSH',rows:changed.map(({x,entered})=>({brand:x.team.brand,label:'',value:entered?1:0,heading:x.team.brand.name,display:entered?'IN':'OUT',detail:'Top-seven position change'})),caption:'W'+start+' to W'+s.throughWeek+' · '+(changed.length?'Provisional top-seven changes':'No top-seven changes'),note:'Standings only; not official clinching scenarios'};
 }
 if(id==='intro'||id==='outro')return {...scene,type:id,title:id==='intro'?s.season+' WRAPPED':'THAT’S A WRAP',caption:brand.name+' · Regular season',seconds:5};
 if(id==='quote')return {...scene,title:'A SEASON TO REMEMBER',caption:'Add your own commentary.',value:undefined};
 if(id==='points')return {...scene,title:'POINTS ON THE BOARD',value:points(t?t.points:s.teams.reduce((n,x)=>n+x.points,0)),caption:t?'Your regular-season points':'Total regular-season points',animation:'count'};
 if(id==='seasonvolume')return {...scene,title:'THE SEASON IN NUMBERS',caption:s.throughWeek+' completed weeks · '+(t?'Your season':'League-wide'),series:[{label:'Games played',value:games.length},{label:'Points scored',value:t?t.points:s.teams.reduce((n,x)=>n+x.points,0)}],animation:'count',seconds:8};
 if(id==='games')return {...scene,title:'THE REGULAR SEASON',value:String(games.length),caption:'Through week '+s.throughWeek,animation:'count',series:[{label:'Weeks complete',value:s.throughWeek/s.regularWeeks*100}]};
 if(id==='leader')return {...scene,title:'SCORING LEADER',value:points(scoreRank[0].points),caption:scoreRank[0].brand.name,brand:scoreRank[0].brand};
 if(id==='ranking')return rank(selectedRows(rows),t?'Your scoring rank: #'+(scoreRank.findIndex(x=>x.id===t.id)+1):'Regular-season points');
 if(id==='podium')return {...rank(rows.slice(0,3),'Top three by points scored'),title:'THE SCORING PODIUM'};
 if(id==='wins')return rank(selectedRows(winRank.map((x,i)=>({brand:x.brand,label:'#'+(i+1),value:x.wins}))), 'Regular-season wins; points break ties');
 if(id==='record'){const x=t??winRank[0];return {...scene,brand:x.brand,title:'THE RECORD',value:x.wins+'–'+x.losses+(x.ties?'–'+x.ties:''),caption:x.brand.name+' · Through week '+s.throughWeek};}
 if(id==='high'){const x=t??[...s.teams].sort((a,b)=>b.high-a.high)[0];return {...scene,brand:x.brand,title:'BIGGEST WEEK',value:points(x.high),caption:x.brand.name+' · Week '+x.highWeek,record:!t&&s.extra?.priorTeamHigh!==undefined&&x.high>s.extra.priorTeamHigh};}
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
   if(s.season!=='2026')return null;
   if(s.throughWeek<14)return {...scene,title:'RIVALRY SWEEPS',layout:'number',caption:'Awaiting finalized Week 14 results',value:'W14',seconds:5};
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
   return {...scene,type:'ranking',title:'WEEKLY HIGHS',rows:selectedRows(leaders),caption:'Top five · '+s.throughWeek+' completed weeks · Ties split',seconds:9};
 }
 if(id==='silver'||id==='median'){
   const counts=new Map(s.teams.map(x=>[x.id,0]));
   for(let w=1;w<=s.throughWeek;w++){
     const scores=teamRows.flatMap(x=>{const score=x.series.find(g=>g.week===w)?.value;return score===undefined?[]:[{id:x.team.id,value:Math.round(score*100)}];}).sort((a,b)=>b.value-a.value);
     if(scores.length!==s.teams.length||scores.length<2)continue;
     const middle=(scores[Math.floor((scores.length-1)/2)].value+scores[Math.floor(scores.length/2)].value)/2;
     const minDist=Math.min(...scores.map(x=>Math.abs(x.value-middle)));
     const winners=scores.filter(x=>id==='silver'?scores.filter(y=>y.value>x.value).length===1:Math.abs(x.value-middle)===minDist);
     for(const x of winners)counts.set(x.id,(counts.get(x.id)??0)+1);
   }
   const list=scope.map(x=>({brand:x.brand,label:'',value:counts.get(x.id)??0,display:String(counts.get(x.id)??0)})).sort((a,b)=>b.value-a.value||a.brand.name.localeCompare(b.brand.name));
   if(!list.some(x=>x.value>0))return null;
   return {...rank(list,id==='silver'?'Second-highest score in a week':'Closest to the weekly league median'),title:meta.name.toUpperCase(),note:id==='silver'?'Tied second-place finishes count for each team':'Equal distances count for each team',seconds:9};
 }
 if(id==='cardiac'){
   const list=scope.map(x=>{
     const close=weeklyGames.filter(g=>g.teamId===x.id&&Math.abs(Math.round(g.score*100)-Math.round(g.against*100))>0&&Math.abs(Math.round(g.score*100)-Math.round(g.against*100))<1000);
     const wins=close.filter(g=>g.score>g.against).length;
     return {brand:x.brand,label:'',value:close.length,display:String(close.length),detail:wins+' close wins · '+(close.length-wins)+' close losses'};
   }).sort((a,b)=>b.value-a.value||a.brand.name.localeCompare(b.brand.name));
   return list.some(x=>x.value>0)?{...rank(list,'Games decided by fewer than 10 points'),title:'THE CARDIAC KIDS',note:'Wins and losses combined; ties excluded',seconds:10}:null;
 }
 if(id==='villain'){
   const pairs=new Map<string,{teamId:number;opponent:number;points:number;against:number;weeks:number[]}>();
   for(const g of weeklyGames){
     const key=g.teamId+':'+g.opponent,entry=pairs.get(key)??{teamId:g.teamId,opponent:g.opponent,points:0,against:0,weeks:[]};
     entry.points+=g.score;entry.against+=g.against;entry.weeks.push(g.week);pairs.set(key,entry);
   }
   const x=[...pairs.values()].sort((a,b)=>b.points-a.points||a.teamId-b.teamId||a.opponent-b.opponent)[0];if(!x)return null;
   return {...scene,type:'match',brand:team(x.teamId).brand,opponent:team(x.opponent).brand,value:points(x.points),caption:team(x.teamId).brand.name+' against '+team(x.opponent).brand.name,note:x.weeks.length+' head-to-head '+(x.weeks.length===1?'game':'games')+' · '+x.weeks.sort((a,b)=>a-b).map(w=>'W'+w).join(', '),series:[{label:team(x.teamId).brand.name,value:x.points},{label:team(x.opponent).brand.name,value:x.against}],seconds:9};
 }
 if(id==='streaks'){
   const streaks=scope.map(x=>{
     let wins=0,losses=0,bestWin=0,bestLoss=0,winEnd=0,lossEnd=0;
     for(const g of weeklyGames.filter(g=>g.teamId===x.id).sort((a,b)=>a.week-b.week)){
       wins=g.score>g.against?wins+1:0;losses=g.score<g.against?losses+1:0;
       if(wins>bestWin){bestWin=wins;winEnd=g.week;}if(losses>bestLoss){bestLoss=losses;lossEnd=g.week;}
     }
     return {team:x,bestWin,bestLoss,winEnd,lossEnd};
   });
   const rows=[true,false].flatMap(win=>{
     const max=Math.max(0,...streaks.map(x=>win?x.bestWin:x.bestLoss));if(!max)return [];
     const tied=streaks.filter(x=>(win?x.bestWin:x.bestLoss)===max);
     const names=tied.map(x=>{const end=win?x.winEnd:x.lossEnd;return x.team.brand.name+' (W'+(end-max+1)+'–'+end+')';});
     let detail=names.join(' · ');if(detail.length>180){let short=names[0],shown=1;while(shown<names.length&&(short+' · '+names[shown]+' · +'+(names.length-shown)+' tied').length<=180){short+=' · '+names[shown++];}detail=short+' · +'+(names.length-shown)+' tied';}
     return [{brand:tied.length===1?tied[0].team.brand:s.league,label:'',heading:win?'Winning streak':'Losing streak',value:max,display:max+(win?' W':' L'),detail}];
   });
   return rows.length?{...scene,type:'ranking',title:'LONGEST STREAKS',rows,caption:'Longest consecutive regular-season wins and losses',note:'Ties break streaks',seconds:10}:null;
 }
 if(id==='upset'){
   const archived=new Map((s.extra?.pregameProjections??[]).filter(x=>Number.isFinite(x.points)&&x.points>=0).map(x=>[x.week+':'+x.teamId,x.points]));
   const complete=s.matches.every(m=>archived.has(m.week+':'+m.a)&&archived.has(m.week+':'+m.b));
   const average=(id:number,week:number)=>{const prior=teamRows.find(x=>x.team.id===id)?.series.filter(g=>g.week<week)??[];return prior.length?prior.reduce((n,g)=>n+g.value,0)/prior.length:null;};
   const candidates=weeklyGames.flatMap(g=>{
     if(g.score<=g.against)return [];
     const a=complete?archived.get(g.week+':'+g.teamId)!:average(g.teamId,g.week),b=complete?archived.get(g.week+':'+g.opponent)!:average(g.opponent,g.week);
     if(a===null||b===null||Math.round(a*100)>=Math.round(b*100))return [];
     return [{...g,margin:g.score-g.against,expectedA:a,expectedB:b}];
   }).sort((a,b)=>b.margin-a.margin||(b.expectedB-b.expectedA)-(a.expectedB-a.expectedA)||a.week-b.week);
   const x=candidates[0];if(!x)return null;
   return {...scene,type:'match',brand:team(x.teamId).brand,opponent:team(x.opponent).brand,value:'+'+points(x.margin),caption:team(x.teamId).brand.name+' · Week '+x.week+' · Winning margin',note:(complete?'Pregame projection: ':'Entering-week scoring average: ')+points(x.expectedA)+' vs '+points(x.expectedB)+(complete?'':' · W2 onward'),series:[{label:team(x.teamId).brand.name,value:x.score},{label:team(x.opponent).brand.name,value:x.against}],seconds:10};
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
 if(id==='tradefeature'){
   const x=[...(s.extra?.tradeValues?.items??[])].filter(x=>x.teams.length===2&&x.sides?.length===2&&x.sides.every(y=>y.assets.length>0&&y.assets.length<=12)&&(!t||x.teams.includes(t.id))).sort((a,b)=>b.value-a.value)[0];
   if(!x?.sides)return null;
   return {...scene,type:'match',brand:team(x.teams[0]).brand,opponent:team(x.teams[1]).brand,value:Math.round(x.value).toLocaleString('en-US'),tradeSides:x.sides.map(y=>({brand:team(y.teamId).brand,assets:y.assets})),caption:'Week '+x.week+' · Combined current asset value',note:'Current Trade Analyzer values; draft picks use mid-tier estimates',seconds:12};
 }
 if(id==='bigtrades'){
   const data=s.extra?.tradeValues;if(!data)return null;
   const items=data.items.filter(x=>!t||x.teams.includes(t.id)).sort((a,b)=>b.value-a.value||a.week-b.week);
   if(!items.length)return null;
   const tradeCards=items.slice(0,3).map((x,i)=>({id:x.id,rank:i+1,week:x.week,value:x.value,sides:x.teams.map(teamId=>({brand:team(teamId).brand,assets:x.sides?.find(side=>side.teamId===teamId)?.assets??null}))}));
   return {...scene,tradeCards,type:'ranking',title:'BIGGEST TRADES',rows:items.slice(0,3).map((x,i)=>({brand:team(x.teams[0]).brand,label:'#'+(i+1),value:x.value,heading:x.teams.map(id=>team(id).brand.name).join(' / ').slice(0,175),detail:'W'+x.week+' · '+x.assets.slice(0,145),display:Math.round(x.value).toLocaleString('en-US')})),caption:'Top '+tradeCards.length+' · Combined current Trade Analyzer value · Mid-tier pick estimates',note:data.items.length+' of '+data.eligible+' trades valued league-wide',seconds:12};
 }
 if(id==='expensivewaivers'){
   if(!s.extra?.waiverClaims)return null;
   const unique=new Map<string,NonNullable<NonNullable<Snapshot['extra']>['waiverClaims']>[number]>();
   for(const x of s.extra.waiverClaims.filter(x=>!t||x.teamId===t.id).sort((a,b)=>b.faab-a.faab||a.week-b.week))if(!unique.has(x.playerId))unique.set(x.playerId,x);
   const items=[...unique.values()].slice(0,5);if(!items.length)return null;
   return {...scene,type:'ranking',title:'BIGGEST WAIVER BIDS',rows:items.map((x,i)=>({brand:team(x.teamId).brand,label:'#'+(i+1),value:x.faab,heading:x.name,detail:team(x.teamId).brand.name+' · W'+x.week,display:String.fromCharCode(36)+x.faab})),caption:'Highest successful bid per player · FAAB',seconds:10};
 }
 if(id==='consistency')return s.throughWeek<2?null:{...rank(selectedRows(teamRows.map(x=>{const mean=x.series.reduce((n,g)=>n+g.value,0)/x.series.length;return {brand:x.team.brand,label:'',value:Math.sqrt(x.series.reduce((n,g)=>n+(g.value-mean)**2,0)/x.series.length)};}).sort((a,b)=>a.value-b.value||a.brand.name.localeCompare(b.brand.name))),'Lowest weekly scoring variation'),title:'CONSISTENCY AWARD',note:'Standard deviation of weekly scores · Lower is better'};
 if(id==='trades'||id==='waivers'||id==='faab'){
   if(!s.extra?.transactions)return null;
   const tx=s.extra.transactions.filter(x=>!t||x.teams.includes(t.id));
   if(id==='faab')return rank(selectedRows(s.teams.map(x=>({brand:x.brand,label:'$',value:s.extra!.transactions!.filter(v=>v.type==='waiver'&&v.teams.includes(x.id)).reduce((n,v)=>n+v.faab,0)})).sort((a,b)=>b.value-a.value)),'Successful waiver bids · Weeks 1–'+s.throughWeek);
   return {...scene,value:String(tx.filter(x=>x.type===(id==='trades'?'trade':'waiver')).length),caption:'Completed '+(id==='trades'?'trades':'waiver claims')+' · Weeks 1–'+s.throughWeek,animation:'count'};
 }
 if(id==='tradedplayer'){
   const candidates=(s.extra?.tradedPlayers??[]).filter(p=>!t||p.teamIds.includes(t.id)).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
   const p=candidates[0];if(!p||p.points<=0||!Number.isFinite(p.postTradePoints))return null;
   const owner=s.teams.find(x=>x.id===p.lastRosterId);
   return {...scene,title:'HIGHEST SCORING TRADED PLAYER',brand:owner?.brand??brand,value:points(p.points),playerId:/^\d+$/.test(p.id)?p.id:undefined,caption:p.name+(owner?' · '+owner.brand.name:''),series:p.points===p.postTradePoints?undefined:[{label:'After trade',value:p.postTradePoints}],note:'First trade: W'+p.firstTradeWeek+' · All rostered points, including bench',seconds:8};
 }
 if(!t&&(id==='player'||id==='rookie')){
   const winners=s.extra?.awards?.[id==='player'?'mvp':'roy'];if(!winners?.length)return null;
   const winner=winners[0],owner=winner.rosterId===null?undefined:s.teams.find(x=>x.id===winner.rosterId);
   return {...scene,brand:winners.length>1?s.league:owner?.brand??s.league,title:id==='player'?'MVP':'ROOKIE OF THE YEAR',value:points(winner.points),playerId:winners.length===1&&/^\d+$/.test(winner.playerId)?winner.playerId:undefined,caption:winners.map(w=>w.name).join(' & ').slice(0,250)+(winners.length>1?' · Co-winners':owner?' · '+owner.brand.name:''),note:'Official EvW awards · All rostered points, including bench'};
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
   return {...scene,brand:team(p.teamId).brand,title:id==='player'?'MVP':id==='rookie'?'ROOKIE OF THE YEAR':meta.name.toUpperCase(),value:points(id==='playerhigh'?p.high:p.points),playerId:/^\d+$/.test(p.id)?p.id:undefined,caption:p.name+' · '+(p.teamCount>1?p.teamCount+' fantasy teams':team(p.teamId).brand.name)+(id==='playerhigh'?' · Week '+p.week:' · Starter points')};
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
export function generateEdition(s:Snapshot,teamId?:number):Scene[]{const ids=teamId===undefined?['intro','seasonvolume','leader','seasonrecord','podium','high','weekly','silver','median','consistency','close','cardiac','blowout','shootout','villain','upset','journey','streaks','allplay','luckiest','unluckiest','rivalry','trades','bigtrades','waivers','expensivewaivers','player','rookie','playerhigh','tradedplayer','carryjob','outro']:['intro','record','points','seasonrecord','high','weekly','journey','ranking','close','luck','rivalry','trades','bigtrades','waivers','expensivewaivers','player','rookie','playerhigh','outro'];return ids.flatMap(id=>{const x=buildTemplate(id,s,teamId);return x?[x]:[];});}

export function templateUnavailableReason(id:string,s:Snapshot,teamId?:number):string{
 if(buildTemplate(id,s,teamId))return '';
 if(id==='rivalry')return s.season==='2026'?'Available after Week 14 is finalized.':'No configured rivalry sweep data for this season.';
 if(id==='carryjob')return 'No verified season-long starter scoring totals; retry additional data.';
 if(id==='upset')return 'No eligible underdog wins in the available weeks.';
 if(id==='tradedplayer')return s.extra?.tradedPlayers?'No eligible traded players in this edition.':'Traded-player scoring unavailable; retry additional data.';
 if(id==='bigtrades')return 'Trade Analyzer valuations unavailable or no fully valued trades.';
 if(id==='expensivewaivers')return 'No verified paid waiver claims; retry additional data.';
 if(id==='luckiest'||id==='unluckiest')return 'Combined luck data unavailable; retry additional data.';
 if(!teamId&&(id==='player'||id==='rookie'))return 'Official award data unavailable; retry additional data.';
 if(id==='seasonrecord')return s.throughWeek<s.regularWeeks?'Available after the regular season is complete.':'No verified new league scoring record, or historical data incomplete.';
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

// Migrate the original pair of league-volume slides in-place; do not regenerate the user's edition.
export function upgradeSeasonScenes(scenes:Scene[],s:Snapshot,teamId?:number,addTradedAward=false):Scene[]{
 const metric=(x:Scene)=>x.metric??x.id;
 let result=[...scenes];
 const game=result.find(x=>metric(x)==='games'),score=result.find(x=>metric(x)==='points');
 if(game&&score&&!result.some(x=>metric(x)==='seasonvolume')){
   const combined=buildTemplate('seasonvolume',s,teamId);
   if(combined){
     const at=Math.min(result.indexOf(game),result.indexOf(score));
     result=result.filter(x=>x!==game&&x!==score);
     result.splice(at,0,{...combined,id:game.id,metric:'seasonvolume',seconds:Math.max(game.seconds,score.seconds,combined.seconds),transition:game.transition??combined.transition,color:game.color??score.color});
   }
 }
 if(addTradedAward&&result.length<60&&!result.some(x=>metric(x)==='tradedplayer')){
   const award=buildTemplate('tradedplayer',s,teamId);
   if(award){const outro=result.findIndex(x=>metric(x)==='outro');result.splice(outro<0?result.length:outro,0,award);}
 }
 return result;
}

export const STORY_AWARD_IDS=['silver','median','consistency','cardiac','villain','streaks','upset','carryjob'] as const;
export function addStoryAwards(scenes:Scene[],s:Snapshot,teamId?:number):Scene[]{
 const result=[...scenes];
 for(const id of STORY_AWARD_IDS){
   if(result.length>=60||result.some(x=>(x.metric??x.id)===id))continue;
   const next=buildTemplate(id,s,teamId);if(!next)continue;
   const outro=result.findIndex(x=>(x.metric??x.id)==='outro');let sceneId=next.id,suffix=1;while(result.some(x=>x.id===sceneId))sceneId=next.id+'-story-'+suffix++;result.splice(outro<0?result.length:outro,0,{...next,id:sceneId});
 }
 return result;
}

export function addSeasonRecord(scenes:Scene[],s:Snapshot,teamId?:number):Scene[]{
 if(scenes.length>=60||scenes.some(x=>(x.metric??x.id)==='seasonrecord'))return scenes;
 const record=buildTemplate('seasonrecord',s,teamId);if(!record)return scenes;
 const result=[...scenes];const leader=result.findIndex(x=>(x.metric??x.id)==='leader');const volume=result.findIndex(x=>['seasonvolume','points'].includes(x.metric??x.id));const outro=result.findIndex(x=>(x.metric??x.id)==='outro');
 const at=leader>=0?leader+1:volume>=0?volume+1:outro>=0?outro:result.length;
 let id=record.id,i=1;while(result.some(x=>x.id===id))id=record.id+'-'+i++;
 result.splice(at,0,{...record,id});return result;
}
