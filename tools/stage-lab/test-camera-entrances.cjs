"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs");
const {loadCore}=require("../stage-core.cjs"),C=loadCore();
const fixtures=require("./reports/lab-edge-witness-fixtures-534.json");
function parity(d,scenario,trace){
 const {camera,...result}=trace;
 const normal=L.previewIdle(d,scenario);
 if(normal.passed)assert.equal(result.passed,true,"opt-in evidence must preserve passing decision");
 else assert.deepEqual(result,normal,"opt-in evidence must not change idle failure");
 assert.equal(camera.distances.length,Math.round(trace.seconds*60)+1);
 assert(camera.distances.every((v,i)=>!i||v>=camera.distances[i-1]&&v-camera.distances[i-1]<=.800000001));
 const def=L.compile(d).definition;
 for(const b of camera.births){
  assert.deepEqual(def.spawns[b.index].slice(0,4),[b.scheduledTick,b.type,b.x,b.y]);
  assert.equal(b.distance,camera.distances[b.tick]);
  assert.equal(b.nominalDistance,C.stageDistance(def,b.tick));
  assert.equal(b.actualBlocked,b.actualBlockers.length>0);
 }
}
for(const {stage,draft,scenario} of fixtures){
 const {before,conflicts,proposals}=L.cameraEntryProposals(draft,scenario,2);
 parity(draft,scenario,before);
 assert.equal(before.reason,"MONSTER_STUCK");
 const camera=before.camera;
 assert.equal(camera.terminalStuck.tick,Math.round(before.seconds*60));
 if(stage==="1-3"){
  const w=camera.firstOverlap;
  assert.equal(w.tick,680);assert.equal(w.bornTick,680);
  assert.equal(w.distance,400.80000000000354);assert.equal(w.nominalDistance,544);
  assert.equal(w.birth.actualBlocked,true);assert.equal(w.birth.nominalBlocked,false);
  assert.deepEqual(w.actualBlockers,[{col:4,row:-14,kind:"barrel"}]);
  assert(w.tick<camera.terminalStuck.tick);assert(conflicts.filter(c=>c.reasons.includes("spawn-mask")).length>1);
 }else{
  assert.equal(camera.firstOverlap,null);
  assert(camera.maxDrift>500);
  assert.equal(camera.terminalStuck.birth.actualBlocked,false);
 }
 assert(proposals.length<=2);
 const changed=new Map(conflicts.map(c=>[c.birth.index,c]));
 for(const p of proposals){
  const q=structuredClone(p.draft);assert.equal(p.changes.length,conflicts.length);
  for(const c of p.changes){
   const conflict=changed.get(c.eventIndex);assert(conflict);assert.equal(c.tick,conflict.birth.scheduledTick);
   assert.deepEqual(q.waves[conflict.wi].entries[conflict.ei],[c.tick,...c.to]);
   q.waves[conflict.wi].entries[conflict.ei]=[c.tick,...c.from];
  }
  q.revision=draft.revision;assert.deepEqual(q,draft,"only witnessed entry coordinates may change");
  const b=L.compile(p.draft);assert.equal(b.unsupported.length,0);
  assert(L.spawnQuality(b.definition).passed);assert(L.densityQuality(p.draft,b.definition).passed);
 }
 // Independent new replay: another failure is not a pass despite a moved witness.
 if(proposals.length){
  const d=proposals[0].draft,after=L.previewCameraTrace(d,scenario);
  parity(d,scenario,after);
  assert.notEqual(after.camera,before.camera);
  if(after.camera.firstOverlap)assert.equal(after.passed,false);
 }
 console.log(JSON.stringify({stage,conflicts:conflicts.length,proposals:proposals.length,firstOverlap:camera.firstOverlap?.tick??null}));
}
// Passing generated control is unchanged and cannot receive a geometry proposal.
const R=require("./region-batch.cjs").factory(L),P=require("./design-priors.cjs");
const stage=R.init({mapSeed:50}).stages.find(s=>s.displayId==="1-14"),pr=P.select(stage,0,[]);
const control=L.draftCandidate({...stage.settings,tuning:pr.tuning,seed:stage.settings.seed});
const large=control.waves.find(w=>w.screenPattern);
if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}
P.transferTiming(control,pr);
const scenario={seed:1,mode:"real-no-input"};
const p=L.cameraEntryProposals(control,scenario,2);parity(control,scenario,p.before);
assert(p.before.passed);assert.deepEqual(p.proposals,[]);
console.log("camera entry trace and proposal invariants passed; no certification implied");
