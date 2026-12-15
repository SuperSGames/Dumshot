"use strict";
// Keep real verifier gating independent of lab generation. Synthetic battle
// engine records each actually executed route, seed, and terminal outcome.
const assert=require("node:assert/strict");
const {verifyStage}=require("../verify-stages.cjs");
const d={tier:1,duration:5,spawns:[[1,"walker",10,10]],obstacles:[],route:[[0,207,460],[3,250,400]]};
function engine({idleWin=false,badSeed=null,fragile=false,collision=false,nondeterministic=false}={}){
 const calls=[];
 const C={TICK:1/60,GRID_COLS:5,TILE:82.8,enemies:{walker:{}},fingerprint:()=> "fixture",blank:()=>({seed:0}),verificationStart(st,id,def){
  const now={seed:st.seed,coords:[],ordinal:calls.length};calls.push(now);
  return {tick:0,targetX:207,targetY:460,x:207,y:460,hp:200,maxHp:200,enemies:[{}],hostile:[],result:null,escaped:0,spawnIndex:0,kills:0,threats:{minClearance:Infinity},now};
 },blocked(g){return collision&&g.targetX===250;},step(g){
  g.now.coords.push([g.targetX,g.targetY]);g.tick++;
  if(g.tick===12){
   const moved=g.now.coords.some(([x,y])=>x!==207||y!==460);
   const wobble=g.now.coords[0][0]!==207;
   const lost=(!moved&&!idleWin)||(moved&&g.now.seed===badSeed)||(fragile&&wobble);
   g.result=lost?"lost":"won";g.hp=lost?0:nondeterministic&&g.now.ordinal===4?179:180;g.kills=lost?0:1;g.spawnIndex=1;g.enemies=[];
  }
 }};
 return {C,calls};
}
const opts={fastReject:true,maxSimpleWinRate:1,deferExploratory:true};
const {C,calls}=engine();
const scoped=verifyStage(C,"1-1",d,null,opts);
assert.equal(scoped.scope,"LOCAL_AUTHORED");
assert.equal(scoped.localPassed,true);
assert.equal(scoped.passed,null);
assert.equal(scoped.qualityPassed,null);
assert.equal(scoped.successfulCandidates,null);
assert.equal(scoped.alternatives,null);
assert.equal(calls.length,11,"idle + three seeds + same seed repeat + six jitter variants");
assert.deepEqual(scoped.seedAudit.map(x=>x.seed),[1,78,123456]);
assert.equal(scoped.robustness.length,6);
const complete=verifyStage(C,"1-1",d,null,{fastReject:true,maxSimpleWinRate:1});
assert.equal(complete.passed,true);
assert(!complete.portfolioDeferred);
assert.equal(complete.candidateCount,38);
assert.deepEqual(scoped.seedAudit,complete.seedAudit);
assert.deepEqual(scoped.solution,complete.solution);
assert.deepEqual(scoped.robustness,complete.robustness);
assert.deepEqual(verifyStage(C,"1-1",d,null,opts),scoped,"full result cannot overwrite local cache");
const strict=verifyStage(C,"1-1",d,null);
assert.equal(strict.passed,true);
assert.equal(strict.candidateCount,38);
assert(!strict.portfolioDeferred);
for(const [config,warning] of [[{idleWin:true},"CENTER_IDLE_CLEAR"],[{badSeed:78},"PREAUTHORED_ANSWER_FAILED"],[{fragile:true},"INPUT_SENSITIVE"],[{collision:true},"PREAUTHORED_ANSWER_FAILED"],[{nondeterministic:true},"PREAUTHORED_ANSWER_FAILED"]]){
 const {C}=engine(config);const r=verifyStage(C,"1-1",d,null,opts);assert.equal(r.passed,false);assert(r.warnings.includes(warning),JSON.stringify(r));
}
const required=verifyStage(engine().C,"1-1",d,null,{...opts,requireAlternative:true});
assert(!required.portfolioDeferred);
assert.equal(required.candidateCount,38);
const capped=verifyStage(engine().C,"1-1",d,null,{...opts,maxSimpleWinRate:.2});
assert(!capped.portfolioDeferred);
console.log("Authored local proof scope/cache, 11 independent battles, strict portfolio, and all rejection gates passed");
