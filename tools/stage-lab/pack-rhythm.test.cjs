"use strict";
const assert=require("node:assert/strict");
const {tune,replay}=require("./pack-rhythm.cjs");
const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
for(const {stage,draft} of require("./reports/movement-532-drafts.json")){
 const q=tune(draft);
 const baseline=replay(draft,"route"),now=replay(q,"route");
 assert.equal(now.result,"won");
 assert(now.bursts>baseline.bursts&&now.best>baseline.best);
 assert.equal(replay(q,"idle").result,"lost");
 const {id,state,definition}=L.playtestPrepare(q);
 assert(definition.design.packBurst);
 const g=C.verificationStart({...state,seed:1},id,definition);
 const monitor=L.stuckMonitor();
 let stuck=null;
 while(!g.result&&g.tick<(q.duration+45)*60){
  g.targetX=80;g.targetY=600;
  C.step(g,C.TICK);
  if(stuck=monitor(g))break;
 }
 assert.equal(stuck,null);
 console.log(JSON.stringify({stage,baseline,now,hold:g.result}));
}
