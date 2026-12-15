"use strict";
const assert=require("node:assert/strict"),{factory,repairSettings}=require("./region-batch.cjs");
const seed={routeStyle:"intercept",pattern:"mixed",terrain:"brick",attempt:0,seed:42};
assert.ok(repairSettings(seed,["MONSTER_STUCK"],1).settings.tuning.entryClear>12);
assert.ok(repairSettings(seed,["UPGRADED_IDLE_CLEAR"],1).settings.tuning.pressure>1);
assert.ok(repairSettings(seed,["GROWTH_ANSWER_FAIL"],1).settings.tuning.windup>1);
const plan=["1-1","1-2"].map(id=>({id,displayId:id,tier:1,boss:false,duration:30,difficulty:1}));
let fail=true;const fake={regionPlan:()=>plan,growthCatalog:()=>({policy:{}}),policyPreview:policy=>({policy}),spawnQuality:()=>({passed:true}),densityQuality:()=>({passed:true}),draftCandidate:s=>({id:s.displayId,seed:s.seed}),screenCandidate:d=>({passed:true,baseline:{fingerprint:d.id},simpleWinRate:.2,basic:{passed:true}}),regionalGrowth:()=>({audit:d=>{if(d.id==="1-2"&&fail){fail=false;return {passed:false,flags:["GROWTH_ANSWER_FAIL"],rows:[],errors:[]};}return {passed:true,paths:{missing:[]},uniqueBuilds:1,rows:[]};}}),compile:d=>({definition:d}),assess:d=>({qualityPassed:true,fingerprint:d.id,strictWarnings:[]}),similarities:()=>[],regionCurveAudit:()=>({passed:true,flags:[],measured:[{score:20}]})};
const runner=factory(fake);let b=runner.init({attempts:5}),invalidated=false;for(let i=0;i<30&&b.phase!=="COMPLETE";i++){runner.step(b);if(b.stages[1].lastFlags.includes("GROWTH_ANSWER_FAIL")){assert.equal(b.stages[0].growth,null);invalidated=true;}b=JSON.parse(JSON.stringify(b));}
assert.equal(b.phase,"COMPLETE");assert.ok(invalidated);assert.equal(runner.exportBundle(b).stages.length,2);
const blocked=runner.init({attempts:1});for(const s of blocked.stages)s.attempts=1;runner.step(blocked);assert.equal(blocked.phase,"BLOCKED");assert.throws(()=>runner.exportBundle(blocked));runner.extend(blocked,2);assert.equal(blocked.phase,"BUILD");
assert.equal(repairSettings(seed,["LARGE_ENEMY_OBJECT_GAP"],1).action,"REBUILD_VISIBLE_COVER");
assert.equal(repairSettings(seed,["CROWD_SINGLE_FILE"],1).action,"DISPERSE_CROWD");
assert.ok(repairSettings(seed,["LIVE_LARGE_SOLO_PHASE"],1).settings.tuning.arenaAt<.58);
const {run}=require("./produce.cjs");let region=0,phase="BUILD",steps=0,saved=[];
const api=(endpoint,p)=>{if(p.action==="start"){region=p.region;phase="BUILD";}if(p.action==="step"){steps++;phase="COMPLETE";}if(p.action==="export")return {region,stages:[{draft:{region}}]};return {phase,counts:{total:1},budget:100};};
const result=run(["--from","1","--to","2"],api,{log:()=>{},save:(name,b)=>saved.push(b.region)});
assert.equal(result.status,"COMPLETE");assert.deepEqual(saved,[1,2]);assert.equal(steps,2);
console.log("region batch orchestration and sequential producer regression passed");

// A held stage kept the parallel coordinator in RECHECK after the queue drained.
const drained=runner.init({attempts:5});
drained.phase="RECHECK";
drained.recheckPending=[];
drained.steps=2; // Next step would normally schedule adaptive review.
const held=drained.stages[0], ready=drained.stages[1];
held.labRepairGate={hold:{reason:"LAB_REPAIR_REQUIRED"}};
assert.deepEqual(runner.parallelTargets(drained,3),[]);
runner.step(drained);
assert.equal(drained.phase,"BUILD");
assert.ok(!Object.hasOwn(drained,"recheckPending"));
assert.deepEqual(runner.parallelTargets(drained,3),[held.id,ready.id]);
assert.ok(held.labRepairGate.hold);
console.log("Drained recheck queue resumes normal work alongside held stages");
const message={baseStage:runner.targetStamp(ready,"BUILD"),baseCohort:drained.cohort,
 basePhase:"BUILD",id:ready.id,batch:{auditRevision:drained.auditRevision,
 productionRevision:drained.productionRevision,stages:[structuredClone(ready)]}};
assert.equal(runner.mergeCompleted(drained,{...message,batch:{...message.batch,auditRevision:"obsolete"}}).accepted,false);
assert.equal(runner.mergeCompleted(drained,message).accepted,true);
drained.stages[1].attempts++;
assert.equal(runner.mergeCompleted(drained,message).accepted,false);
console.log("Single-stage result accepted once and stale revisions rejected");

const old=structuredClone(b);
delete old.curve.evidenceRevision;
assert.equal(runner.summary(old).counts.certified,0);
assert.throws(()=>runner.exportBundle(old),/not certified/);
assert(runner.upgradeAudit(old));
assert.equal(old.phase,"CURVE");
assert.deepEqual(runner.parallelTargets(old,4),[old.blueprint.entry]);
const target=old.stages.find(s=>s.id===old.blueprint.entry), curveBatch=structuredClone(old);
runner.step(curveBatch,{targetId:target.id});
const curveResult={id:target.id,basePhase:"CURVE",baseCohort:old.cohort,
 baseStage:runner.targetStamp(target,"CURVE"),batch:curveBatch};
const verified=runner.mergeCompleted(old,curveResult);
assert(verified.accepted);
assert.equal(runner.summary(verified.batch).counts.certified,2);
assert.equal(runner.summary({...verified.batch,auditRevision:"obsolete"}).counts.certified,0);
assert.throws(()=>runner.exportBundle({...verified.batch,auditRevision:"obsolete"}),/not certified/);
assert(!runner.mergeCompleted({...old,cohort:old.cohort+1},curveResult).accepted);
console.log("No certification without an actual current-cohort curve result");

// A repeatedly failed entry must not starve other stages, even if it has a repair seed.
const fair=runner.init({attempts:8});
const entry=fair.stages.find(s=>s.id===fair.blueprint.entry),peer=fair.stages.find(s=>s!==entry);
entry.attempts=3;entry.seedCandidate={id:entry.id};
assert.deepEqual(runner.parallelTargets(fair,2),[peer.id,entry.id]);
assert.deepEqual(runner.parallelTargets(fair,2,{basicOnly:true}),[peer.id,entry.id]);
runner.step(fair);assert.equal(peer.attempts,1);assert.equal(entry.attempts,3);
console.log("Failed entry does not preempt less-tested peers in either scheduler");
