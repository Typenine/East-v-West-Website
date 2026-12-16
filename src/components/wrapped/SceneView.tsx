'use client';
import { useEffect,useRef,useState } from 'react';
import type { Brand, Scene, Snapshot, TradeCard } from '@/lib/wrapped/model';
import { points } from '@/lib/wrapped/model';
export type SceneSnapshot=Pick<Snapshot,'season'|'throughWeek'|'regularWeeks'|'league'>;
export const layoutFor=(s:Scene)=>s.layout??({intro:'cover',stat:'number',ranking:'bars',match:'duel',outro:'closing'} as const)[s.type];
export function Logo({brand,large=false}:{brand:Brand;large?:boolean}){
 const [failed,setFailed]=useState<string[]>([]);
 const original=brand.logo.startsWith('/api/wrapped/logo?')?new URLSearchParams(brand.logo.split('?')[1]).get('logo'):null;
 const fallback=original?.startsWith('/assets/teams/East%20v%20West%20Logos/')&&!original.includes('..')?original:null;
 const source=!failed.includes(brand.logo)?brand.logo:fallback&&!failed.includes(fallback)?fallback:null;
 const cls=large?'wrapped-logo large':'wrapped-logo';
 return source?<img key={source} src={source} alt={brand.name} draggable={false} decoding="async" className={cls} onError={()=>setFailed(list=>[...list,source])}/>:<span className={cls+' ws-logo-fallback'} role="img" aria-label={brand.name}>{brand.name.split(/\s+/).map(n=>n[0]).join('').slice(0,4).toUpperCase()}</span>;
}
function Counter({value,animate}:{value:string;animate:boolean}){
 const n=Number(value.replace(/,/g,'')),numeric=animate&&Number.isFinite(n)&&!value.includes('–');
 const [shown,setShown]=useState(value);
 useEffect(()=>{if(!numeric||window.matchMedia('(prefers-reduced-motion: reduce)').matches){setShown(value);return;}const start=performance.now();let id=0;const decimals=value.includes('.')?value.split('.')[1].length:0;const tick=(now:number)=>{const progress=Math.min(1,(now-start)/850);const next=n*(1-(1-progress)**3);setShown(next.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}));if(progress<1)id=requestAnimationFrame(tick);};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id);},[value,n,numeric]);
 return <span>{shown}</span>;
}
function SeriesChart({scene,columns=false}:{scene:Scene;columns?:boolean}){
 const data=scene.series??[];const min=Math.min(0,...data.map(x=>x.value)),max=Math.max(1,...data.map(x=>x.value)),scale=(v:number)=>(v-min)/(max-min||1);const xs=data.map((d,i)=>20+(data.length===1?130:i*260/(data.length-1)));const ys=data.map(d=>144-scale(d.value)*116);
 if(!data.length)return null;
 if(columns)return <div className="ws-columns">{data.map((d,i)=><div className="ws-col" key={i}><strong>{data.length<=7?points(d.value):''}</strong><div className="ws-col-track"><i style={{height:Math.max(1,scale(d.value)*100)+'%',animationDelay:i*70+'ms'}}/></div><span>{d.label}</span></div>)}</div>;
 return <svg viewBox="0 0 300 174" className="ws-line" role="img" aria-label={data.map(d=>d.label+': '+points(d.value)).join(', ')}>{[28,67,106,144].map(y=><line key={y} x1="15" x2="285" y1={y} y2={y} stroke="#ffffff24" strokeDasharray="3 4"/>)}<polygon points={['20,144',...xs.map((x,i)=>x+','+ys[i]),'280,144'].join(' ')} fill="var(--ws-accent)" opacity=".15"/><polyline points={xs.map((x,i)=>x+','+ys[i]).join(' ')} stroke="var(--ws-accent)" strokeWidth="4" strokeLinejoin="round" fill="none" pathLength="1" className="ws-line-path"/>{data.map((d,i)=><g key={i}><circle cx={xs[i]} cy={ys[i]} r="3" fill="white"/>{(i===0||i===data.length-1||data.length<=6)&&<text x={xs[i]} y="164" fontSize="8" fill="white" textAnchor="middle">{d.label}</text>}</g>)}</svg>;
}
function PlayerPortrait({id,brand}:{id:string;brand:Brand}){
 const [failed,setFailed]=useState(false);
 if(failed)return <Logo brand={brand} large/>;
 return <div className="ws-player-portrait"><img src={'https://sleepercdn.com/content/nfl/players/'+id+'.jpg'} alt="" crossOrigin="anonymous" onError={()=>setFailed(true)}/><Logo brand={brand}/></div>;
}
function StandingsRace({race}:{race:NonNullable<Scene['race']>}){
 const length=Math.max(1,...race.map(r=>r.values.length));
 const x=(i:number)=>35+i*240/Math.max(1,length-1),y=(rank:number)=>18+(rank-1)*17;
 return <div className="ws-race">
 <svg viewBox="0 0 300 225" role="img" aria-label={race.map(r=>r.brand.name+': '+r.values.join(', ')).join('; ')}>
 {[1,4,7,12].map(n=><g key={n}><line x1="35" x2="275" y1={y(n)} y2={y(n)} stroke="#ffffff30" strokeDasharray="3 4"/><text x="25" y={y(n)+3} textAnchor="end" fill="#fff" fontSize="9">#{n}</text></g>)}
 {race.map((r,i)=><g key={r.brand.name}><polyline points={r.values.map((n,j)=>x(j)+','+y(n)).join(' ')} stroke={r.brand.accent??r.brand.secondary} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" fill="none" pathLength="1" className="ws-line-path" style={{animationDelay:i*170+'ms'}}/><circle cx={x(r.values.length-1)} cy={y(r.values[r.values.length-1])} r="4" fill="#fff"/></g>)}
 <text x="35" y="219" fill="#fff" fontSize="9">W1</text><text x="275" y="219" fill="#fff" textAnchor="end" fontSize="9">W{length}</text>
 </svg><div className="ws-race-legend">{race.map(r=><div key={r.brand.name}><Logo brand={r.brand}/><span>{r.brand.name}</span><b>#{r.values[r.values.length-1]}</b></div>)}</div></div>;
}
function TradeCardList({cards}:{cards:TradeCard[]}){
 const size=(card:TradeCard)=>Math.max(1,...card.sides.map(side=>Math.max(side.assets?.length??1,(side.assets??[]).join(' · ').length/24)));
 const largest=Math.max(...cards.map(size));
 return <div className="ws-trade-card-list" style={{gridTemplateRows:cards.map(card=>'minmax(0,'+Math.max(1,size(card)/3)+'fr)').join(' '), '--trade-font':Math.max(2.15,Math.min(3.35,10/Math.max(3,largest)))+' * var(--ws-u)'} as React.CSSProperties}>
 {cards.map((card,i)=><article className={'ws-trade-card'+(card.sides.length===2?' ws-trade-card-two':' ws-trade-card-multi')} key={card.id} style={{animationDelay:(cards.length-1-i)*220+'ms'}}>
 <div className="ws-trade-card-rank"><strong>#{card.rank}</strong><span>W{card.week}</span><b>{Math.round(card.value).toLocaleString('en-US')}</b><small>VALUE</small></div>
 {card.sides.map(side=><div key={side.brand.logo} className="ws-trade-card-side" style={{'--side-color':side.brand.primary,'--side-accent':side.brand.accent??side.brand.secondary} as React.CSSProperties}>
 <header><Logo brand={side.brand}/><strong>{side.brand.name}</strong></header>
 <small>RECEIVED</small>
 {side.assets===null?<div className="ws-trade-card-assets">Asset allocation unavailable</div>:side.assets.length?<ul className="ws-trade-card-assets">{side.assets.map((asset,k)=><li key={k}>{asset}</li>)}</ul>:<div className="ws-trade-card-assets">No assets recorded</div>}
 </div>)}
 </article>)}
 </div>;
}
export default function SceneView({snapshot,scene}:{snapshot:SceneSnapshot;scene:Scene}){
 const artRef=useRef<HTMLDivElement>(null);
 // Size the canvas from its actual dimensions; only shrink content that cannot fit.
 useEffect(()=>{
  const art=artRef.current,main=art?.querySelector<HTMLElement>('.ws-main');if(!art||!main)return;
  let frame=0,disposed=false;
  const textSelectors='.ws-main h2,.wrapped-number,.ws-split strong,.ws-traded-player-stats strong,.wrapped-rank-label strong,.ws-trade-card-rank b,.wrapped-duel b,.ws-col strong';
  const fit=()=>{
   if(disposed||!art.clientWidth||!art.clientHeight)return;
   const base=Math.min(art.clientWidth/100,art.clientHeight/1600*9);
   art.style.setProperty('--ws-base-u',base+'px');
   art.classList.add('ws-measuring');
   try{
    const texts=Array.from(main.querySelectorAll<HTMLElement>(textSelectors));
    const children=Array.from(main.children).filter((el):el is HTMLElement=>el instanceof HTMLElement||el instanceof SVGElement) as HTMLElement[];
    const number=(value:string)=>parseFloat(value)||0;
    for(let i=0;i<=14;i++){
     art.style.setProperty('--ws-fit',String(1-i*.04));
     for(const el of texts)el.style.removeProperty('font-size');
     // A long number or unbreakable heading should shrink by itself, not shrink the whole slide.
     for(const el of texts){
      const available=el.clientWidth;
      if(available>4&&el.scrollWidth>available+3){
       const size=number(getComputedStyle(el).fontSize);
       if(size>0)el.style.fontSize=Math.max(1,size*(available-2)/el.scrollWidth)+'px';
      }
     }
     const css=getComputedStyle(main);
     const required=children.reduce((sum,el)=>{const style=getComputedStyle(el);return sum+el.getBoundingClientRect().height+number(style.marginTop)+number(style.marginBottom);},0)+Math.max(0,children.length-1)*number(css.rowGap)+number(css.paddingTop)+number(css.paddingBottom);
     // Glyphs can extend beyond their line boxes by a few pixels. Do not count this as vertical overflow.
     const tradeOverflow=Array.from(main.querySelectorAll<HTMLElement>('.ws-trade-card-side')).some(side=>side.scrollHeight>side.clientHeight+6||side.scrollWidth>side.clientWidth+4);
     if(required<=main.clientHeight+4&&!tradeOverflow)break;
    }
   }finally{art.classList.remove('ws-measuring');}
  };
  const schedule=()=>{if(disposed)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);};
  const observer=new ResizeObserver(schedule);observer.observe(art);
  art.addEventListener('load',schedule,true);
  schedule();void document.fonts?.ready.then(schedule);
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();art.removeEventListener('load',schedule,true);};
 },[scene]);
 const metric=scene.metric??scene.id,brand=scene.brand??snapshot.league, layout=layoutFor(scene), max=Math.max(1,...(scene.rows??[]).map(r=>r.value));
 const style={'--ws-primary':scene.color??brand.primary,'--ws-secondary':brand.secondary,'--ws-accent':brand.accent??brand.secondary} as React.CSSProperties;
 const category=scene.record?'record':['player','rookie','playerhigh','tradedplayer','draftsteal','waiversteal','carryjob','benchregret'].includes(scene.metric??'')?'awards':['tradefeature','bigtrades','trades','tradefrenzy','waivers','expensivewaivers','faab'].includes(scene.metric??'')?'transactions':['rivalry','close','shootout','blowout','heartbreaker','robbery','upset','villain','cardiac'].includes(scene.metric??'')?'matchups':'classic';
 const value=scene.value?<div className="wrapped-number"><Counter value={scene.value} animate={scene.animation==='count'}/></div>:null;
 return <div ref={artRef} className={'ws-art ws-theme-'+category+' ws-layout-'+layout+(scene.tradeCards?.length?' ws-top-trades-art':'')+' ws-animation-'+(scene.animation??'pop')+' ws-transition-'+(scene.transition??'slide')} style={style}>
  <div className="ws-pattern" aria-hidden="true"/><div className="ws-topline"><Logo brand={snapshot.league}/><span>EVW / {snapshot.season}</span><span>{snapshot.throughWeek<snapshot.regularWeeks?'SEASON IN PROGRESS':'REGULAR SEASON'}</span></div>
  <div className="ws-main">
   {(layout==='cover'||layout==='closing'||layout==='award'||layout==='record')&&<div className="ws-emblem">{scene.playerId?<PlayerPortrait key={scene.playerId} id={scene.playerId} brand={brand}/>:<Logo brand={brand} large/>}</div>}
   {(layout==='award'||scene.record)&&<span className="ws-kicker">{scene.record?'ALL-TIME LEAGUE RECORD':'SEASON SPOTLIGHT'}</span>}
   <h2>{scene.title}</h2>
   {layout==='duel'&&scene.tradeSides&&<div className="ws-trade-sides">{scene.tradeSides.map(side=><div key={side.brand.name}><Logo brand={side.brand} large/><b>{side.brand.name}</b><small>RECEIVED</small>{side.assets.map((asset,i)=><span key={i}>{asset}</span>)}</div>)}</div>}
   {layout==='duel'&&scene.opponent&&!scene.tradeSides&&<div className="wrapped-duel"><div><Logo brand={brand} large/><b>{scene.series?.[0]?points(scene.series[0].value):brand.name}</b></div><strong>VS</strong><div><Logo brand={scene.opponent} large/><b>{scene.series?.[1]?points(scene.series[1].value):scene.opponent.name}</b></div></div>}
   {metric==='tradedplayer'?<div className="ws-traded-player-stats"><div><span>Season total</span>{value}</div>{scene.series?.map(d=><div key={d.label}><span>{d.label}</span><strong><Counter value={points(d.value)} animate={scene.animation==='count'}/></strong></div>)}</div>:layout==='ring'?<div className="ws-ring" style={{background:'conic-gradient(var(--ws-accent) '+Math.max(0,Math.min(100,scene.series?.[0]?.value??100))+'%,#ffffff20 0)'}}><div>{value}</div></div>:['columns','line','timeline','bars','grid','podium'].includes(layout)?null:value}
   {!!scene.tradeCards?.length&&<TradeCardList cards={scene.tradeCards}/>}
   {!scene.tradeCards?.length&&scene.rows&&['bars','grid','podium'].includes(layout)&&<div className={'wrapped-rankings ws-'+layout+(metric==='weekly'?' ws-weekly-ranks':'')+(scene.rows.some(r=>r.detail)?' ws-story-ranks':'')+((scene.metric??scene.id)==='bigtrades'?' ws-big-trades':'')}>{scene.rows.map((r,i)=><div key={r.brand.name+':'+i} className="wrapped-rank" style={{animationDelay:(metric==='weekly'||layout==='bars'||layout==='podium'?(scene.rows!.length-1-i)*240:i*160)+'ms'}}><Logo brand={r.brand}/><div><div className="wrapped-rank-label"><span>{metric==='weekly'?'':r.label+' '}{r.heading??r.brand.name}</span><strong>{r.display??(metric==='weekly'?r.value.toLocaleString('en-US',{maximumFractionDigits:2}):points(r.value))}</strong></div>{r.detail&&<div className="ws-rank-detail">{r.detail}</div>}{layout==='bars'&&<div className="wrapped-track"><div style={{width:Math.max(0,r.value/max*100)+'%',background:r.brand.primary}}/></div>}</div></div>)}</div>}
   {layout==='line'&&(scene.race?<StandingsRace race={scene.race}/>:<SeriesChart scene={scene}/>)}
   {(layout==='columns'||layout==='timeline')&&<SeriesChart scene={scene} columns/>}
   {layout==='split'&&metric!=='tradedplayer'&&<div className={'ws-split'+(metric==='seasonvolume'?' ws-season-volume':'')}>{scene.series?.map((d,i)=><div key={i}><span>{d.label}</span><strong>{metric==='seasonvolume'?<Counter value={d.label==='Games played'?d.value.toLocaleString('en-US',{maximumFractionDigits:0}):points(d.value)} animate={scene.animation==='count'}/>:points(d.value)}</strong></div>)}</div>}
   <p>{scene.caption}</p>{scene.note&&<small>{scene.note}</small>}
  </div><div className="ws-bottomline"><span>{brand.name}</span><span>W{snapshot.throughWeek} / {snapshot.regularWeeks}</span></div>
 </div>;
}
