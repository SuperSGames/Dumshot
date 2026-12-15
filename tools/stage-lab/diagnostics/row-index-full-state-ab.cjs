// Independent diagnostic: original and indexed shadow run in lockstep;
// never modifies production source or certification records.
"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../..");
const L=require("../lab-core.cjs"),E=require("../economy.cjs"),{loadCore}=require("../../stage-core.cjs");
const src=fs.readFileSync(process.env.ROW_INDEX_BASELINE_HTML??path.join(root,"index.html"),"utf8");
const probe=fs.readFileSync(path.join(__dirname,"row-index-ab.cjs"),"utf8");
const code=probe.match(/const code=`([\s\S]*?)`;/)[1];
const edits=[
 ["function blocked(g,x,y,r=12){return g.obstacles.some(o=>maskPoint(g,o,x,y,r));}",code],
 ["for(const o of g.obstacles){t=Math.min(t,maskSweep(g,o,x,y,nx,ny,r));","for(const o of nearbyObstacles(g,Math.min(y,ny)-r,Math.max(y,ny)+r)){t=Math.min(t,maskSweep(g,o,x,y,nx,ny,r));"],
 ["for(const o of g.obstacles)if(maskSweep(g,o,x,y,nx,ny,r,true)!==Infinity)","for(const o of nearbyObstacles(g,Math.min(y,ny)-r,Math.max(y,ny)+r))if(maskSweep(g,o,x,y,nx,ny,r,true)!==Infinity)"]
];
let shadow=process.env.ROW_INDEX_SHADOW_HTML?fs.readFileSync(process.env.ROW_INDEX_SHADOW_HTML,"utf8"):src;
if(!process.env.ROW_INDEX_SHADOW_HTML)for(const [a,b] of edits){assert.equal(shadow.split(a).length,2,"expected exactly one unpatched site");shadow=shadow.replace(a,b);}
const C=[loadCore(src),loadCore(shadow)];
const stages=require("../region-batches/region-1-seed-50.json").stages;
if(process.argv.includes("--geometry-only")){
 let seed=0x129ba8,rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 let probes=0;
 for(const id of ["1-2","1-16","1-23"]){
  const d=stages.find(s=>s.displayId===id).draft,def=L.compile(d).definition,state=E.resolve(d.id,d.progression).state;
  const gs=C.map(c=>{const g=c.verificationStart(structuredClone(state),d.id,structuredClone(def));g.labNoFX=true;return g;});
  for(let j=0;j<1000;j++){
   const g=gs[0],o=g.obstacles[j%g.obstacles.length],r=[0,1,4,12,24,60][j%6],p=[-1e-7,0,1e-7,-.01,.01][j%5];
   const distance=(rand()-.4)*3200;
   for(const z of gs)z.distance=distance;
   const q=C[0].obstacleRect(g,o),x=q.x+rand()*q.w,y=q.y+(j%2?q.h+r:-r)+p;
   const nx=(j%3?x+(rand()-.5)*150:rand()*414),ny=(j%3?y+(rand()-.5)*190:rand()*680);
   for(const labNoFX of [true,false]){
    for(const z of gs)z.labNoFX=labNoFX;
    assert.equal(C[0].blocked(gs[0],x,y,r),C[1].blocked(gs[1],x,y,r));
    assert.equal(C[0].wallHit(gs[0],x,y,nx,ny,r),C[1].wallHit(gs[1],x,y,nx,ny,r));
    assert.equal(C[0].visibleSegment(gs[0],x,y,nx,ny,r),C[1].visibleSegment(gs[1],x,y,nx,ny,r));
    probes+=3;
   }
   if(j===300||j===600)for(const z of gs)z.obstacles=z.obstacles.filter((_,i)=>i%2===0);
  }
  for(const z of gs){z.labNoFX=true;z.obstacles=[];}
  assert.equal(C[0].blocked(gs[0],207,460),C[1].blocked(gs[1],207,460));
  assert.equal(C[0].wallHit(gs[0],207,460,0,0),C[1].wallHit(gs[1],207,460,0,0));
  probes+=2;
 }
 console.log(JSON.stringify({geometryBoundaryProbes:probes,equal:true}));
 process.exit(0);
}
const cases=process.argv.slice(2).length?process.argv.slice(2):["1-1:1:authored","1-2:78:authored","1-8:123456:authored","1-10:1:authored","1-16:78:authored","1-24:123456:authored","1-4:1:alternative"];
function snapshot(g){
 const {rng,spawnRng,...state}=g;
 const peek=f=>{const copy=f.fork();return Array.from({length:4},()=>copy());};
 return {...state,rng:peek(rng),spawnRng:peek(spawnRng)};
}
function geometry(g){return g.obstacles.map(o=>[o.col,o.row,o.w,o.h,o.kind]);}
for(const spec of cases){
 const [id,seedS,mode="authored"]=spec.split(":"),seed=Number(seedS),d=stages.find(s=>s.displayId===id)?.draft;assert(d,"unknown stage "+id);
 const definition=L.compile(d).definition,state=E.resolve(d.id,d.progression).state;
 const gs=C.map(c=>{const s=structuredClone(state);s.seed=seed;const g=c.verificationStart(s,d.id,structuredClone(definition));g.labNoFX=true;return g;});
 const route=mode==="alternative"?[[0,334,500]]:d.route;
 let idx=0,times=[0,0],peak=0,checks=0,removals=0,removedBarrels=0,removedTurrets=0,obsArrays=gs.map(g=>g.obstacles),shapes=gs.map(geometry);
 assert.deepEqual(snapshot(gs[0]),snapshot(gs[1]));
 const maxTicks=Math.round((definition.duration+45)*60);
 for(let j=0;j<maxTicks&&!gs[0].result;j++){
  while(idx+1<route.length&&route[idx+1][0]<=gs[0].tick)idx++;
  for(let i=0;i<2;i++){
   const g=gs[i];g.targetX=route[idx][1];g.targetY=route[idx][2];const t=performance.now();C[i].step(g,C[i].TICK);times[i]+=performance.now()-t;
   const shape=geometry(g);
   if(g.obstacles!==obsArrays[i]){
    if(i===0){const lost=obsArrays[i].filter(o=>!g.obstacles.includes(o));removals+=lost.length;removedBarrels+=lost.filter(o=>o.kind==="barrel").length;removedTurrets+=lost.filter(o=>o.kind==="turret_base").length;}
    obsArrays[i]=g.obstacles;shapes[i]=shape;
   }else assert.deepEqual(shape,shapes[i],"in-place geometry mutation");
  }
  peak=Math.max(peak,gs[0].enemies.length);
  // Full state including both forkable RNG streams, enemies, shots,
  // hostile projectiles, pet, turrets, trace, exact timing + obstacles.
  if(j%30===0||gs[0].result||gs[1].result){assert.deepEqual(snapshot(gs[0]),snapshot(gs[1]),spec+" divergence tick "+j);checks++;}
 }
 assert.deepEqual(snapshot(gs[0]),snapshot(gs[1]));
 console.log(JSON.stringify({spec,terrain:d.terrain,equal:true,checks:checks+2,ms:times.map(Math.round),tick:gs[0].tick,result:gs[0].result??"timeout",hp:gs[0].hp,kills:gs[0].kills,peak,removals,removedBarrels,removedTurrets}));
}
