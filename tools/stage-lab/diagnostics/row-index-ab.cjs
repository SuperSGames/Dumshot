// Diagnostic shadow engine only. Does not modify source or proofs.
const path=require("path"),fs=require("fs"),cwd=path.resolve(__dirname,"../../.."),L=require(path.join(cwd,"tools/stage-lab/lab-core.cjs")),E=require(path.join(cwd,"tools/stage-lab/economy.cjs")),R=require(path.join(cwd,"tools/stage-lab/route-probability.cjs")),loadCore=require(path.join(cwd,"tools/stage-core.cjs")).loadCore,html=fs.readFileSync(path.join(cwd,"index.html"),"utf8");
const code=`
  const obstacleRangeMemo=new WeakMap();
  function nearbyObstacles(g,lo,hi){
   if(!g.labNoFX)return g.obstacles;
   // In a verification battle positions remain fixed in world rows; destruction
   // replaces the array. Include an extra row on each side for boundary FP error.
   let bucket=obstacleRangeMemo.get(g.obstacles);
   if(!bucket){bucket={map:new Map(),lo:Math.min(...g.obstacles.map(o=>o.row)),hi:Math.max(...g.obstacles.map(o=>o.row+o.h))};obstacleRangeMemo.set(g.obstacles,bucket);}
   const a=Math.max(bucket.lo-1,Math.floor((lo-680-g.distance)/TILE)-1),b=Math.min(bucket.hi+1,Math.floor((hi-680-g.distance)/TILE)+1);
   if(a>b)return [];
   let map=bucket.map.get(a);if(!map){map=new Map();bucket.map.set(a,map);}
   let rows=map.get(b);if(!rows){rows=g.obstacles.filter(o=>o.row<=b&&o.row+o.h>=a);map.set(b,rows);}
   return rows;
  }
  function blocked(g,x,y,r=12){return nearbyObstacles(g,y-r,y+r).some(o=>maskPoint(g,o,x,y,r));}
`;
const patched=html.replace("function blocked(g,x,y,r=12){return g.obstacles.some(o=>maskPoint(g,o,x,y,r));}",code).replace("for(const o of g.obstacles){t=Math.min(t,maskSweep(g,o,x,y,nx,ny,r));","for(const o of nearbyObstacles(g,Math.min(y,ny)-r,Math.max(y,ny)+r)){t=Math.min(t,maskSweep(g,o,x,y,nx,ny,r));").replace("for(const o of g.obstacles)if(maskSweep(g,o,x,y,nx,ny,r,true)!==Infinity)","for(const o of nearbyObstacles(g,Math.min(y,ny)-r,Math.max(y,ny)+r))if(maskSweep(g,o,x,y,nx,ny,r,true)!==Infinity)");
const engines=[loadCore(html),loadCore(patched)];

const [displayId="1-4",modeFilter="both"]=process.argv.slice(2);
const b=JSON.parse(fs.readFileSync(path.join(cwd,"tools/stage-lab/region-batches/region-1-seed-50.json"),"utf8")),d=b.stages.find(s=>s.displayId===displayId)?.draft;
if(!d)throw Error("unknown stage "+displayId);
const def=L.compile(d).definition,state=E.resolve(d.id,d.progression).state;
if(patched===html||!patched.includes("nearbyObstacles(g,Math.min(y,ny)-r,Math.max(y,ny)+r)"))throw Error("engine source no longer matches experimental patch");
function verifyRoute(C,route,mode){
 const seed=1,st=structuredClone(state);st.seed=seed;const g=C.verificationStart(st,d.id,def);g.labNoFX=true;let idx=0,minHp=g.hp,damage=0,movement=0,playerOverlap=0,enemyOverlap=0,peak=0;
 let obs=g.obstacles,shape=JSON.stringify(obs.map(o=>[o.row,o.col,o.w,o.h,o.kind]));
 for(let j=0;j<4980&&!g.result;j++){
  while(idx+1<route.length&&route[idx+1][0]<=g.tick)idx++;
  g.targetX=route[idx][1];g.targetY=route[idx][2];const hp=g.hp,x=g.x,y=g.y;C.step(g,C.TICK);
  minHp=Math.min(minHp,g.hp);damage+=Math.max(0,hp-g.hp);movement+=Math.hypot(x-g.x,y-g.y);
  if(C.blocked(g,g.x,g.y))playerOverlap++;for(const e of g.enemies)if(C.blocked(g,e.x,e.y,e.type==="boss"?24:12))enemyOverlap++;peak=Math.max(peak,g.enemies.length);
  if(obs!==g.obstacles){obs=g.obstacles;shape=JSON.stringify(obs.map(o=>[o.row,o.col,o.w,o.h,o.kind]));}else if(JSON.stringify(obs.map(o=>[o.row,o.col,o.w,o.h,o.kind]))!==shape)throw Error("in-place obstacle mutation at "+g.tick);
  if(playerOverlap||enemyOverlap)break;
  if(mode==="authored"&&Math.round(100000*minHp/g.maxHp)<25000)break;
 }
 return {result:g.result??"timeout",kills:g.kills,escaped:g.escaped,hp:g.hp,minHp,damage,movement,playerOverlap,enemyOverlap,peak,ticks:g.tick,threats:g.threats,enemyState:g.enemies.map(e=>[e.uid,e.x,e.y,e.hp]),obstacleShape:shape,obstacleState:g.obstacles};
}
for(const [mode,route] of [["authored",d.route],["alternative",[[0,334,500]]]]){
 if(modeFilter!=="both"&&modeFilter!==mode)continue;
 const rows=engines.map((C,i)=>{const t=performance.now(),r=verifyRoute(C,route,mode),ms=Math.round(performance.now()-t);console.log(JSON.stringify({checkpoint:true,mode,engine:i,ms,kills:r.kills,peak:r.peak,ticks:r.ticks}));return {r,ms};});
 require("node:assert/strict").deepEqual(rows[0].r,rows[1].r);console.log(JSON.stringify({mode,ms:rows.map(v=>v.ms),equal:true,result:rows[0].r.result,kills:rows[0].r.kills,peak:rows[0].r.peak,ticks:rows[0].r.ticks,mutabilityCheck:"each tick same identity shape"}));
}
