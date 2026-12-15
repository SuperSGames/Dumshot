"use strict";
// Reusable copy of the independent review REPL experiment. Run against the pinned baseline checkout,
// or with DUMSHOT_REPO=/path/to/checkout for another revision.
const path=require("node:path");
const root=process.env.DUMSHOT_REPO??process.cwd();
const req=p=>require(path.join(root,p));
const {loadCore}=req("tools/stage-core.cjs"),C=loadCore(),L=req("tools/stage-lab/lab-core.cjs"),econ=req("tools/stage-lab/economy.cjs");
for(const {stage,draft,scenario} of req("tools/stage-lab/reports/lab-edge-witness-fixtures-534.json")){
 const def=L.compile(draft).definition,state=econ.resolve(draft.id,draft.progression??{}).state;state.seed=scenario.seed;
 const g=C.verificationStart(state,draft.id,def);g.labNoFX=true;let first=null,maxDrift=0;
 for(let i=0;i<1200&&!g.result;i++){
   g.targetX=g.x;g.targetY=g.y;C.step(g,C.TICK);
   const nominal=C.stageDistance(def,g.tick);maxDrift=Math.max(maxDrift,nominal-g.distance);
   if(!first){ const e=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));
    if(e)first={tick:g.tick,bornTick:e.bornTick,type:e.type,x:e.x,y:e.y,nominal,actual:g.distance,drift:nominal-g.distance,nominalBlocked:C.blocked({...g,distance:nominal},e.x,e.y,e.type==="boss"?24:12)}; }
 }
 console.log(JSON.stringify({stage,first,maxDrift}));
}
