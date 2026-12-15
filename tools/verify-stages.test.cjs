"use strict";
const assert=require("node:assert/strict");
const base=require("./stage-core.cjs").loadCore();
const {verifyStage}=require("./verify-stages.cjs");
const {draft}=require("./stage-lab/reports/burst-533-drafts.json")[0];
const {id,definition,state}=require("./stage-lab/lab-core.cjs").playtestPrepare(draft);
const def={...definition,route:[[0,207,460],[10,249,420]]};
let steps=0;
const C={...base,
 verificationStart:()=>({tick:0,x:207,y:460,hp:100,maxHp:100,kills:0,enemies:[],hostile:[],threats:{}}),
 blocked:(_g,x)=>x===1,
 step(g){
  steps++;
  g.tick++;
  if(g.targetX===80&&g.tick===1)g.enemies=[{x:1,y:460,type:"walker",speed:0}];
  if(g.tick===2)g.enemies=[];
  if(g.tick<120)return;
  if(g.targetX===207){g.result="lost";g.hp=0;return;}
  g.result="won";g.escaped=0;g.kills=g.spawnIndex=def.spawns.length;
 }
};
const fast=verifyStage(C,id,def,state,{fastReject:true,maxSimpleWinRate:1});
const fastSteps=steps;
steps=0;
const full=verifyStage(C,id,def,state);
assert(fast.passed&&full.passed);
assert.equal(full.successfulCandidates,fast.successfulCandidates);
assert.deepEqual(full.candidateSummary.map(x=>x.won),fast.candidateSummary.map(x=>x.won));
const hold=r=>r.candidateSummary.find(x=>x.name==="hold-80-350");
assert.equal(hold(fast).ticks,1);
assert.equal(hold(full).ticks,120);
assert(fastSteps<steps);
console.log("Screening and full verification agreed, with full evidence preserved");

// Repeated sweeps can pass even if the same exact input was rejected at 35%.
const movingCore={...C,
 step(g){
  if(g.lastTargetX!==undefined&&g.lastTargetX!==g.targetX)g.changedTarget=true;
  g.lastTargetX=g.targetX;
  g.tick++;
  if(g.tick<500)return;
  g.result=g.changedTarget?"won":"lost";
  if(g.result==="won"){g.escaped=0;g.kills=g.spawnIndex=def.spawns.length;}
  else g.hp=0;
 }
};
assert.deepEqual(verifyStage(movingCore,id,def,state,{fastReject:true,maxSimpleWinRate:.35}).warnings,["SIMPLE_ROUTE_WIN_RATE"]);
const moving=verifyStage(movingCore,id,def,state,{fastReject:true,maxSimpleWinRate:1});
assert(moving.passed);
assert(moving.candidateSummary.some(x=>x.name.startsWith("sweep-")&&x.won));
assert(!moving.candidateSummary.some(x=>x.name.startsWith("hold-")&&x.won));
// Also test the dangerous inverse order: a cached successful loose screen
// must not satisfy a new stricter cap. A fresh engine identity clears memo.
const inverseCore={...movingCore};
assert(verifyStage(inverseCore,id,def,state,{fastReject:true,maxSimpleWinRate:1}).passed);
assert.deepEqual(verifyStage(inverseCore,id,def,state,{fastReject:true,maxSimpleWinRate:.35}).warnings,["SIMPLE_ROUTE_WIN_RATE"]);
const L=require("./stage-lab/lab-core.cjs");
for(const seed of [42,50,12345]){
 const [entry,...others]=L.regionPlan(1,seed);
 assert.equal(entry.displayId,"1-1");
 const candidate=n=>({id:n.id,tier:n.tier,displayId:"1-1",criteria:{maxSimpleWinRate:.35},progression:{mapSeed:seed}});
 assert.equal(L.simpleRouteLimit(candidate(entry)),1);
 for(const n of others)assert.equal(L.simpleRouteLimit(candidate(n)),.35);
}
console.log("Only the opening tutorial changes the cap on repeated movement");
