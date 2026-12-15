"use strict";
// Independent diagnostic trace, not a pass or proof. Record HP loss per
// input segment and nearest-enemy proximity; proximity is not attribution.
function trace(C,definition,id,scenario){
 const route=scenario.route;
 if(!Array.isArray(route)||route.length<2||route.some((p,i)=>!Array.isArray(p)||p.length!==3||p.some(n=>!Number.isFinite(n))||i&&p[0]<=route[i-1][0]))throw Error("invalid route");
 const g=C.verificationStart(structuredClone(scenario.state),id,{...definition,route});
 g.labNoFX=true;let i=0;const segments=new Map();
 while(!g.result&&g.tick<(definition.duration+45)*60){
  while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
  [,g.targetX,g.targetY]=route[i];const hp=g.hp;C.step(g,C.TICK);
  const loss=hp-g.hp;if(loss<=0)continue;
  const s=segments.get(i)??{index:i,start:route[i][0],end:route[i+1]?.[0]??null,hpLoss:0,events:0,nearbyEvents:0,nearbyTypes:{},firstHit:g.tick,lastHit:g.tick};
  s.hpLoss+=loss;s.events++;s.lastHit=g.tick;
  const near=new Set(g.enemies.filter(e=>e.hp>0&&Math.hypot(e.x-g.x,e.y-g.y)<40).map(e=>e.type));
  if(near.size)s.nearbyEvents++;
  for(const type of near)s.nearbyTypes[type]=(s.nearbyTypes[type]??0)+1;
  segments.set(i,s);
 }
 const rows=[...segments.values()],windows=route.map((_,index)=>{
  const subset=rows.filter(r=>r.index>=index&&r.index<index+4);
  return {startIndex:index,endIndex:Math.min(index+3,route.length-1),hpLoss:subset.reduce((a,r)=>a+r.hpLoss,0),nearbyEvents:subset.reduce((a,r)=>a+r.nearbyEvents,0)};
 }).filter(w=>w.hpLoss>0).sort((a,b)=>b.hpLoss-a.hpLoss||a.startIndex-b.startIndex);
 return {diagnosticOnly:true,scope:"raw HP changes and nearby enemy types; not causal source attribution or quality gate",hp:g.hp,kills:g.kills,result:g.result,segments:rows,highestWindows:windows.slice(0,4)};
}
module.exports={trace};
