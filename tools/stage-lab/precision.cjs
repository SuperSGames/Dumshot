"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function precisionFactory(C,simulate){
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),copy=x=>JSON.parse(JSON.stringify(x));
 function run(id,d,state,route,detail=false){
  return require("../combat-slice.cjs").replay(["precision",C.version,id,d,state,route,detail],
   ()=>inspectFrames(id,d,state,route,detail));
 }
 function* inspectFrames(id,d,state,route,detail){
  const g=C.verificationStart(copy(state),id,d);let i=0,overlap=0,minHp=g.hp,firstDamage=null,escape=null,minWall=Infinity,minEnemy=Infinity,peak={hostile:0,enemies:0},windows=[],prevHit=0;
  g.labNoFX=true;
  if(detail)g.trace=[];
  for(let j=0;j<(d.duration+45)*60&&!g.result;j++){
   while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
   g.targetX=route[i][1];g.targetY=route[i][2];const hp=g.hp,oldEscaped=g.escaped;
   C.step(g,C.TICK);minHp=Math.min(minHp,g.hp);if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12)))overlap++;
   if(hp>g.hp+1e-8&&!firstDamage)firstDamage={tick:g.tick,x:g.x,y:g.y,damage:hp-g.hp,source:g.threats.hit>prevHit?"projectile":"contact"};prevHit=g.threats.hit;
   if(g.escaped>oldEscaped&&!escape)escape={tick:g.tick,player:[g.x,g.y],escaped:g.escaped};
   if(detail){let wall=Infinity,enemy=Infinity;for(const o of g.obstacles){const q=C.obstacleRect(g,o);wall=Math.min(wall,Math.hypot(Math.max(q.x-g.x,0,g.x-q.x-q.w),Math.max(q.y-g.y,0,g.y-q.y-q.h))-12);}
    for(const z of g.enemies)enemy=Math.min(enemy,Math.hypot(g.x-z.x,g.y-z.y)-12-(z.type==="boss"?24:12));
    minWall=Math.min(minWall,wall);minEnemy=Math.min(minEnemy,enemy);
    peak.hostile=Math.max(peak.hostile,g.hostile.length);peak.enemies=Math.max(peak.enemies,g.enemies.length);
    if(g.tick%30===0||g.result)windows.push({tick:g.tick,x:g.x,y:g.y,hp:g.hp,hostile:g.hostile.length,enemies:g.enemies.length,wallClearance:Number.isFinite(wall)?wall:null,enemyClearance:Number.isFinite(enemy)?enemy:null,kills:g.kills,escaped:g.escaped});
   }
   if(g.tick%60===0)yield;
  }
  const result={won:g.result==="won"&&(d.survival||d.bossEncounter||g.kills===d.spawns.length&&!g.escaped)&&!overlap,result:g.result||"timeout",hp:g.hp,minHpPercent:100*minHp/g.maxHp,firstDamage,escape,overlap,kills:g.kills,ticks:g.tick,zoneHits:g.threats.zoneHits??0,zoneAttacks:g.threats.zoneAttacks??0,projectileHits:g.threats.hit,projectiles:g.threats.launched,clearance:Number.isFinite(g.threats.minClearance)?g.threats.minClearance:null};
  if(detail){const shots=new Map();for(const event of g.trace){if(event.event==="launch")shots.set(event.id,{...event,outcome:"active",minClearance:null});else if(shots.has(event.id)){const b=shots.get(event.id);b.outcome=event.event;b.endTick=event.tick;b.minClearance=event.minClearance;b.closestTick=event.closestTick??null;}}
   for(const b of g.hostile){const q=shots.get(b.id);if(q){q.minClearance=Number.isFinite(b.minClearance)?b.minClearance:null;q.closestTick=b.closestTick??null;}}
   result.detail={minWall:Number.isFinite(minWall)?minWall:null,minEnemy:Number.isFinite(minEnemy)?minEnemy:null,peak,windows,projectiles:[...shots.values()],warnings:g.trace.filter(x=>x.event==="warning"),zones:g.trace.filter(x=>x.event==="zone")};}
  return result;
 }
 function perturb(route,index,delay,dx,dy){const r=copy(route);const p=r[index];if(!p||index===0)return null;const t=p[0]+delay;if(t<=r[index-1][0]||(index+1<r.length&&t>=r[index+1][0]))return null;p[0]=t;p[1]=clamp(p[1]+dx,12,402);p[2]=clamp(p[2]+dy,12,668);return r;}
 function scanStatic(id,d,state,{stopOnClear=false,simulateRoute=route=>run(id,d,state,route)}={}){
  const rows=[];
  const canonical=[24,69,138,207,276,345,390].flatMap(x=>[30,115,205,295,385,475,565,655].map(y=>[x,y]));
  // Edges just inside the entrance and their mirrors are high-risk hold
  // locations. Early rejection changes only ordering, never the 56-point
  // coverage needed for a pass. Return successful rows in canonical order.
  const risk=[[69,30],[345,30],[69,115],[345,115],[207,30],[69,655],[345,655],[207,655]];
  const order=stopOnClear?[...risk,...canonical.filter(p=>!risk.some(q=>p[0]===q[0]&&p[1]===q[1]))]:canonical;
  for(const [x,y] of order){
   const proof={x,y,...simulateRoute([[0,207,460],[1,x,y]])};
   rows.push(proof);
   if(stopOnClear&&proof.won)return {passed:false,rows,witness:proof};
  }
  return {passed:!rows.some(q=>q.won),rows:stopOnClear?rows.sort((a,b)=>a.x-b.x||a.y-b.y):rows};
 }
 function analyze(id,d,state,options={}){
  const route=d.route;if(!Array.isArray(route)||route.length<2||route.length>40)throw Error("precision analysis needs 1..39 authored decisions");
  const full=options.full!==false,base=run(id,d,state,route,true),actions=[],cache=new Map();
  const evalRoute=r=>{const k=JSON.stringify(r);if(!cache.has(k))cache.set(k,run(id,d,state,r));return cache.get(k);};
  const timeOffsets=full?[-30,-15,-6,6,15,30]:[-6,6],posOffsets=full?[6,12,24]:[6];
  for(let i=1;i<route.length;i++){
   const omit=evalRoute(route.filter((_,j)=>j!==i)),timing=[],position=[];
   for(const dt of timeOffsets){const r=perturb(route,i,dt,0,0);if(r)timing.push({ticks:dt,...evalRoute(r)});else timing.push({ticks:dt,invalid:true});}
   for(const px of posOffsets)for(const [dx,dy] of [[px,0],[-px,0],[0,px],[0,-px]]){const r=perturb(route,i,0,dx,dy);position.push({dx,dy,...evalRoute(r)});}
   actions.push({index:i,tick:route[i][0],target:route[i].slice(1),essential:!omit.won,omit,timing,position});
  }
  // A separate deterministic combined-error test, not a claimed human probability.
  let seed=options.seed??1729;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const combined=[];for(const [dt,px] of full?[[6,6],[15,12],[30,24]]:[[6,6]]){
   const n=full?24:12,rows=[];for(let j=0;j<n;j++){const r=copy(route);for(let i=1;i<r.length;i++){const lo=r[i-1][0]+1,hi=i+1<route.length?route[i+1][0]-1:Math.round(d.duration*60);r[i][0]=clamp(route[i][0]+Math.round((rnd()*2-1)*dt),lo,hi);r[i][1]=clamp(route[i][1]+Math.round((rnd()*2-1)*px),12,402);r[i][2]=clamp(route[i][2]+Math.round((rnd()*2-1)*px),12,668);}rows.push(evalRoute(r));}
   combined.push({maxTickError:dt,maxPositionError:px,trials:n,wins:rows.filter(x=>x.won).length,minHpPercent:Math.min(...rows.map(x=>x.minHpPercent)),failures:rows.map((x,i)=>({sample:i,...x})).filter(x=>!x.won)});
  }
  const staticTests=options.staticTests??scanStatic(id,d,state,{simulateRoute:evalRoute}).rows;
  const flags=[];if(!base.won)flags.push("PRECISION_ANSWER_FAILED");if(!actions.some(x=>x.essential))flags.push("NO_ESSENTIAL_ACTION");if(staticTests.some(x=>x.won))flags.push("STATIC_POSITION_CLEAR");if(actions.some(x=>x.timing.some(y=>Math.abs(y.ticks)<=6&&(y.invalid||!y.won))||x.position.some(y=>Math.abs(y.dx)+Math.abs(y.dy)<=6&&!y.won)))flags.push("LOCAL_INPUT_FRAGILE");if(combined[0].wins<combined[0].trials)flags.push("COMBINED_INPUT_FRAGILE");
  return {model:"actual 60Hz combat; finite sampled perturbations; not continuous safety proof or human success rate",base,actions,combined,staticTests,flags,uniqueReplays:cache.size+1,essentialActions:actions.filter(x=>x.essential).length};
 }
 return {analyze,scanStatic,inspectStatic:(id,d,state,x,y)=>run(id,d,state,[[0,207,460],[1,x,y]]),inspect:(id,d,state,route=d.route)=>run(id,d,state,route,true)};
}
module.exports=precisionFactory(loadCore(),simulate);
