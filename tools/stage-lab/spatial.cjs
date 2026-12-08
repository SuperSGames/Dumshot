"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function spatialFactory(C,simulate){
 const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const X=Array.from({length:13},(_,i)=>15+i*32),Y=Array.from({length:21},(_,i)=>20+i*32),N=X.length*Y.length;
 const points=Y.flatMap(y=>X.map(x=>[x,y]));
 function atlas(id,d,state){
  const g=C.verificationStart(copy(state),id,d),frames=[];g.trace=[];let j=0,prev=new Map(),frame=null;
  const maxTick=Math.ceil((d.duration+45)/C.TICK);
  for(let t=0;t<maxTick&&!g.result;t++){
   while(j+1<d.route.length&&d.route[j+1][0]<=g.tick)j++;
   g.targetX=d.route[j][1];g.targetY=d.route[j][2];
   const old=new Map(g.hostile.map(b=>[b.id,[b.x,b.y]])),oldX=g.x,oldY=g.y;
   C.step(g,C.TICK);
   if(!frame)frame={startTick:g.tick,endTick:g.tick,mask:Array(N).fill(0),player:[oldX,oldY],minBullet:null};
   frame.endTick=g.tick;frame.playerEnd=[g.x,g.y];
   // Mask bits: static obstacle, enemy contact proximity, projectile segment.
   // For bullets that terminate this tick, use actual trace endpoint.
   const launches=new Map(g.trace.filter(e=>e.event==="launch").map(e=>[e.id,e]));const segments=g.hostile.map(b=>({a:old.get(b.id)||(launches.has(b.id)?[launches.get(b.id).x,launches.get(b.id).y]:[b.x,b.y]),b:[b.x,b.y],r:b.radius??2}));
   for(const event of g.trace||[]){if(event.tick!==g.tick||!["hit","blocked","expired","offscreen"].includes(event.event))continue;const a=old.get(event.id)||prev.get(event.id)?.a||(launches.has(event.id)?[launches.get(event.id).x,launches.get(event.id).y]:[event.x,event.y]);segments.push({a,b:[event.x,event.y],r:prev.get(event.id)?.r??launches.get(event.id)?.radius??2});}
   for(const q of g.hostile)prev.set(q.id,{a:[q.x,q.y],r:q.radius??2});
   // Geometry at each actual tick. A cell is a sample center, not an entire free square.
   const rects=g.obstacles.map(o=>C.obstacleRect(g,o));
   for(let k=0;k<N;k++){let mask=frame.mask[k];const [x,y]=points[k];
    if(!(mask&1)&&rects.some(r=>x+12>r.x&&x-12<r.x+r.w&&y+12>r.y&&y-12<r.y+r.h))mask|=1;
    if(!(mask&2)&&g.enemies.some(z=>Math.hypot(z.x-x,z.y-y)<(z.type==="boss"?36:24)))mask|=2;
    if(!(mask&8)&&g.trace.some(ev=>{if(ev.event!=="zone")return false;const t=g.turrets.find(q=>q.id===ev.source);return t&&C.zoneGeometry(g,t,{x:ev.x,y:ev.y},ev.kind,ev.angle*Math.PI/180,x,y).hit;}))mask|=8;
    if(!(mask&4)&&segments.some(z=>C.segmentClearance(z.a[0]-x,z.a[1]-y,z.b[0]-x,z.b[1]-y,12+z.r)<=0))mask|=4;
    frame.mask[k]=mask;
   }
   if(g.tick%15===0||g.result){frame.free=frame.mask.filter(x=>x===0).length;frames.push(frame);frame=null;}
   // trace is enabled by the caller below; retain only current tick for efficiency.
   g.trace=[];prev=new Map(g.hostile.map(q=>[q.id,{a:[q.x,q.y],r:q.radius??2}]));
  }
  if(frame){frame.free=frame.mask.filter(x=>x===0).length;frames.push(frame);}
  return {grid:{x:X,y:Y,step:32,cols:X.length,rows:Y.length},frames,result:g.result||"timeout",scope:"observed 60Hz projectile/contact/obstacle/instantaneous zone samples; poison damage over time is not spatial; counterfactual changes not represented; green is not a guaranteed route"};
 }
 function audit(id,d,state,options={}){
  if(d.route.length<2||d.route.length>40)throw Error("spatial audit supports 1..39 decisions");
  // Run actual counterfactual replays for each neighboring target and time.
  const radius=options.radius??48;if(![24,48,72].includes(radius))throw Error("radius 24/48/72");
  const base=simulate(C,id,d,d.route,state),actions=[],cache=new Map();
  const run=r=>{const key=JSON.stringify(r);if(!cache.has(key))cache.set(key,simulate(C,id,d,r,state));return cache.get(key);};
  for(let i=1;i<d.route.length;i++){
   const [t,x,y]=d.route[i],results=[];for(const dy of [-radius,0,radius])for(const dx of [-radius,0,radius])for(const dt of [-15,0,15]){
    const r=copy(d.route),tick=t+dt;if(tick<=r[i-1][0]||i+1<r.length&&tick>=r[i+1][0]||tick>d.duration*60)continue;
    r[i]=[tick,clamp(x+dx,12,402),clamp(y+dy,12,668)];const q=run(r);results.push({target:r[i],dx:r[i][1]-x,dy:r[i][2]-y,dt,won:q.won,hp:q.minHpPercent,hits:q.threats.hit,clearance:q.threats.minClearance,escaped:q.escaped});
   }
   const safe=results.filter(q=>q.won&&q.hp>=25&&q.hits===0&&(q.clearance===null||q.clearance>=6));actions.push({index:i,tick:t,target:[x,y],trials:results.length,safe:safe.length,results});
  }
  const joint=[];for(const type of ["highest-clearance","smallest-offset","earliest","latest"]){const route=copy(d.route);for(const action of actions){const good=action.results.filter(q=>q.won&&q.hp>=25&&q.hits===0&&(q.clearance===null||q.clearance>=6));const cmp=type==="highest-clearance"?(a,b)=>(b.clearance??1000)-(a.clearance??1000):type==="earliest"?(a,b)=>a.dt-b.dt:type==="latest"?(a,b)=>b.dt-a.dt:(a,b)=>Math.abs(a.dx)+Math.abs(a.dy)+Math.abs(a.dt)-Math.abs(b.dx)-Math.abs(b.dy)-Math.abs(b.dt);good.sort(cmp);if(good.length)route[action.index]=good[0].target;}
 if(route.some((q,i)=>i&&q[0]<=route[i-1][0])){joint.push({type,invalid:true});continue;}const q=run(route);joint.push({type,route,won:q.won,hp:q.minHpPercent,hits:q.threats.hit,clearance:q.threats.minClearance});}
 return {base,actions,joint,replays:cache.size+1,radius,model:"actual full combat replay per individual alternative; alternatives are not interchangeable or jointly proven"};
 }
 return {atlas,audit};
}
module.exports=spatialFactory(loadCore(),simulate);
