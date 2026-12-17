'use strict';
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const MAX_ROUTE=40,MAX_SIGNALS=4,LOOKBACK=22,RETURN=12,MIN_TICKS=8,TIMING_WINDOW=32;
const finite=Number.isFinite;
const round=v=>Math.round(v*100)/100;
const distance=(a,b)=>Math.hypot(a[1]-b[1],a[2]-b[2]);
const identity=route=>JSON.stringify(route);
function generateMovementRoutes({route,trace=[],bounds,speedPerTick=3,limit=8,maxTick=7200,canTraverse=()=>true}={}){
 assert(Number.isInteger(limit)&&limit>=0&&limit<=12,'movement route limit is 0–12');
 assert(Number.isInteger(maxTick)&&maxTick>0&&finite(speedPerTick)&&speedPerTick>0,'invalid movement tick budget/speed');
 assert(Array.isArray(trace)&&typeof canTraverse==='function','expected observed trace and optional path guard');
 assert(bounds&&['minX','maxX','minY','maxY'].every(k=>finite(bounds[k]))&&bounds.minX<bounds.maxX&&bounds.minY<bounds.maxY,'invalid arena bounds');
 const inside=(x,y)=>finite(x)&&finite(y)&&x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY;
 assert(Array.isArray(route)&&route.length>=1&&route.length<=MAX_ROUTE&&route.every((q,i)=>
  Array.isArray(q)&&q.length===3&&Number.isInteger(q[0])&&q[0]>=0&&q[0]<=maxTick&&(!i||q[0]>route[i-1][0])&&inside(q[1],q[2])),
  'invalid authored route: use ordered [tick,x,y] targets inside the arena');
 if(!limit)return [];
 const marks=trace.filter(m=>m&&Number.isInteger(m.tick)&&m.tick>route[0][0]&&m.tick<=maxTick&&inside(m.x,m.y))
  .map(m=>({tick:m.tick,x:m.x,y:m.y,vx:finite(m.vx)?m.vx:0,vy:finite(m.vy)?m.vy:0,weight:finite(m.weight)?m.weight:1,origin:m.origin}))
  .sort((a,b)=>b.weight-a.weight||a.tick-b.tick||a.x-b.x||a.y-b.y||a.vx-b.vx||a.vy-b.vy||
        (a.origin?.tick??-1)-(b.origin?.tick??-1)||(a.origin?.x??0)-(b.origin?.x??0)||(a.origin?.y??0)-(b.origin?.y??0));
 const signals=[];
 for(const m of marks){
  if(signals.some(n=>Math.abs(n.tick-m.tick)<=8&&Math.hypot(n.x-m.x,n.y-m.y)<=20))continue;
  signals.push(m);if(signals.length===MAX_SIGNALS)break;
 }
 const used=new Set([identity(route)]),rows=[];
 function admit(kind,m,r){
  const key=identity(r);if(rows.length>=limit||used.has(key)||r.length>MAX_ROUTE)return;
  used.add(key);
  const suffix=createHash('sha256').update(key).digest('hex').slice(0,12);
  rows.push({id:`${kind}-${m.tick}-${suffix}`,kind,route:r.map(q=>q.slice()),observedTick:m.tick});
 }
 const clear=(a,b)=>canTraverse(a.slice(),b.slice())===true;
 function pivots(m){
  const i=route.findLastIndex(q=>q[0]<m.tick),before=route[i],after=route[i+1];
  const start=Math.max(before[0]+1,m.tick-LOOKBACK),end=Math.min(after?.[0]??maxTick,m.tick+RETURN);
  if(end<=start||m.tick-start<MIN_TICKS||m.tick>end)return;
  const origin=m.origin;
  const from=origin&&Number.isInteger(origin.tick)&&origin.tick>=0&&origin.tick<=start&&inside(origin.x,origin.y)
   ?[start,origin.x,origin.y]:[start,m.x,m.y];
  let vx=m.vx,vy=m.vy,mag=Math.hypot(vx,vy);
  if(!mag){const q=after??before,p=after?before:route[i-1]??before;vx=q[1]-p[1];vy=q[2]-p[2];mag=Math.hypot(vx,vy);}
  if(!mag){vy=1;mag=1;}
  const dx=-vy/mag,dy=vx/mag,amount=Math.min(46,(m.tick-start)*speedPerTick*.8);
  if(amount<16)return;
  for(const [sign,label] of [[1,'pivot-left'],[-1,'pivot-right']]){
   const x=round(m.x+dx*sign*amount),y=round(m.y+dy*sign*amount);
   if(!inside(x,y))continue;
   const target=[m.tick,x,y],restore=after?.[0]===end?after:[end,before[1],before[2]];
   if(distance(from,target)>(m.tick-start)*speedPerTick||!clear(from,target)||!clear(target,restore))continue;
   const edit=[[start,x,y]];if(after?.[0]!==end)edit.push(restore);
   admit(label,m,[...route.slice(0,i+1),...edit,...route.slice(i+1)]);
  }
 }
 function retime(m){
  const near=route.reduce((best,q,i)=>i>0&&i+1<route.length&&Math.abs(q[0]-m.tick)<Math.abs((route[best]?.[0]??Infinity)-m.tick)?i:best,-1);
  if(near<0||Math.abs(route[near][0]-m.tick)>TIMING_WINDOW)return;
  const prev=route[near-1],now=route[near],next=route[near+1],prior=route[near-2]??prev;
  // Targets are held until the next timestamp, not instantaneous teleports. Do
  // not make either affected approach less feasible than the original tempo.
  const unfitted=(move,span)=>Math.max(0,move-span*speedPerTick);
  const toPrevious=distance(prior,prev),toNow=distance(prev,now);
  for(const [delta,label] of [[-12,'earlier'],[12,'later']]){
   const t=now[0]+delta,changed=[t,now[1],now[2]];
   if(t-prev[0]<MIN_TICKS||next[0]-t<MIN_TICKS)continue;
   if(unfitted(toPrevious,t-prev[0])>unfitted(toPrevious,now[0]-prev[0])||
      unfitted(toNow,next[0]-t)>unfitted(toNow,next[0]-now[0]))continue;
   if(!clear(prev,changed)||!clear(changed,next))continue;
   admit(label,m,[...route.slice(0,near),changed,...route.slice(near+1)]);
  }
 }
 // At most 4 eligible distinct observed windows, 4 proposals each, no game replays here.
 for(const m of signals){if(rows.length>=limit)break;pivots(m);retime(m);}
 return rows;
}
module.exports={generateMovementRoutes};
