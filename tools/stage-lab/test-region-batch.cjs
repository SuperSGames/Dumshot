"use strict";
const assert=require("node:assert/strict"),{factory,repairSettings}=require("./region-batch.cjs");
const seed={routeStyle:"intercept",pattern:"mixed",terrain:"brick",attempt:0,seed:42};
assert.ok(repairSettings(seed,["MONSTER_STUCK"],1).settings.tuning.entryClear>12);
assert.ok(repairSettings(seed,["UPGRADED_IDLE_CLEAR"],1).settings.tuning.pressure>1);
assert.ok(repairSettings(seed,["GROWTH_ANSWER_FAIL"],1).settings.tuning.windup>1);
const plan=["1-1","1-2"].map(id=>({id,displayId:id,tier:1,boss:false,duration:30,difficulty:1}));
let fail=true;const fake={proofRevision:()=>"fake-proof-v1",regionPlan:()=>plan,growthCatalog:()=>({policy:{}}),policyPreview:policy=>({policy}),spawnQuality:()=>({passed:true}),densityQuality:()=>({passed:true}),draftCandidate:s=>({id:s.displayId,seed:s.seed}),fingerprintDraft:d=>JSON.stringify(d),screenCandidate:d=>({passed:true,baseline:{fingerprint:JSON.stringify(d)},simpleWinRate:.2,basic:{passed:true}}),regionalGrowth:()=>({audit:d=>{if(d.id==="1-2"&&fail){fail=false;return {passed:false,flags:["GROWTH_ANSWER_FAIL"],rows:[],errors:[]};}return {passed:true,paths:{missing:[]},uniqueBuilds:1,rows:[]};}}),compile:d=>({definition:d}),assess:d=>({qualityPassed:true,fingerprint:JSON.stringify(d),strictWarnings:[]}),similarities:()=>[],regionCurveAudit:()=>({passed:true,flags:[],measured:[{score:20}]})};
const runner=factory(fake);let b=runner.init({attempts:5}),invalidated=false;for(let i=0;i<30&&b.phase!=="COMPLETE";i++){runner.step(b);if(b.stages[1].lastFlags.includes("GROWTH_ANSWER_FAIL")){assert.equal(b.stages[0].growth,null);assert.equal(b.stages[1].seedCandidate?.id,"1-2","bare growth flags retain the locally valid draft for repair");invalidated=true;}b=JSON.parse(JSON.stringify(b));}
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
 baseStage:runner.targetStamp(target,"CURVE"),baseProofContext:runner.proofContext(old),batch:curveBatch};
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

// A valid complete control is tied to the entire plan and persisted inputs.
const C=require('./region-certification.cjs');
function rejects(change){const q=structuredClone(b);change(q);assert.equal(runner.certified(q),false);assert.throws(()=>runner.exportBundle(q),/not certified/);return q;}
assert(runner.certified(JSON.parse(JSON.stringify(b))));
for(const change of [q=>q.stages[0].draft.seed++,q=>q.stages.pop(),q=>q.stages[1]=structuredClone(q.stages[0]),q=>q.stages[0].id='foreign',q=>q.blueprint.entries.pop(),q=>delete q.stages[0].strict.fingerprint,q=>delete q.stages[0].local.draftDigest,q=>q.policy={changed:true},q=>q.previous.push({changed:true}),q=>q.older.push({changed:true}),q=>q.stages.reverse(),q=>q.curve.cohortDigest='stale'])rejects(change);
// A field outside a compiled definition (e.g. progression/loadout/criteria)
// must still invalidate the full draft digest, independently of compilation.
for(const key of ['loadout','criteria','progression','answerPlan']){
 const q=structuredClone(b),s=q.stages[0],original=s.local.fingerprint;
 s.draft[key]={changed:true};
 const reduced=factory({...fake,fingerprintDraft:d=>d.id===s.id?original:fake.fingerprintDraft(d)});
 assert(!reduced.certified(q));
}
const tampered=rejects(q=>q.stages[0].draft.seed++);runner.upgradeAudit(tampered);assert.equal(tampered.phase,'BLOCKED');assert.equal(tampered.blocker.reason,'REGION_PROOF_MISMATCH');
const truncated=rejects(q=>q.stages.pop());runner.upgradeAudit(truncated);assert.equal(truncated.phase,'BLOCKED');

// Legacy proof migration preserves the actual draft, not a retrospectively
// attached digest. Only a successful new screen can populate that digest.
const legacy=structuredClone(b),oldDraft=structuredClone(legacy.stages[0].draft);
delete legacy.stages[0].local.draftDigest;
assert(runner.upgradeAudit(legacy));assert.equal(legacy.phase,'RECHECK');assert.deepEqual(legacy.recheckPending,[legacy.stages[0].id]);assert.deepEqual(legacy.stages[0].draft,oldDraft);assert(!legacy.stages[0].local.draftDigest);assert(!legacy.stages[0].growth);assert(!legacy.curve);assert.equal(runner.summary(legacy).counts.local,1);assert.equal(runner.summary(legacy).counts.legacyLocal,1);assert.equal(runner.summary(legacy).stages[0].status,"RECHECK_PENDING");
runner.upgradeAudit(legacy);assert.deepEqual(legacy.recheckPending,[legacy.stages[0].id]);
runner.step(legacy);assert.equal(legacy.stages[0].local.draftDigest,C.draftDigest(fake,legacy,oldDraft));assert(!runner.certified(legacy));

// A worker may return an otherwise valid CURVE result from an obsolete
// predecessor snapshot with the same numeric cohort. Reject it, not replace
// the coordinator's inputs with the old batch.
const staleContext=structuredClone(old);staleContext.previous.push({new:true});
assert(!runner.mergeCompleted(staleContext,curveResult).accepted);
const staleDisplay=structuredClone(b);staleDisplay.previous.push({changed:true});runner.upgradeAudit(staleDisplay);assert.equal(staleDisplay.phase,'BLOCKED');const staleSummary=runner.summary(staleDisplay);assert.equal(staleSummary.counts.local,2);assert.equal(staleSummary.counts.growth,0);assert.equal(staleSummary.counts.strict,0);assert(staleSummary.stages.every(s=>s.status==='LOCAL_ONLY'&&!s.growthCurrent&&!s.strictCurrent));
const wrongStrict=structuredClone(b);wrongStrict.phase='STRICT';wrongStrict.stages[0].strict=null;wrongStrict.curve=null;
const noFingerprint=factory({...fake,assess:()=>({qualityPassed:true})});noFingerprint.step(wrongStrict);assert.equal(wrongStrict.phase,'BLOCKED');assert.equal(wrongStrict.blocker.reason,'STRICT_PROOF_MISMATCH');
let calls=0;const lightweight=factory({...fake,fingerprintDraft:d=>{calls++;return fake.fingerprintDraft(d);}});lightweight.summary(lightweight.init());assert.equal(calls,0,'BUILD summary must not compile drafts');
console.log('Full draft/cohort identity, plan, migration and stale-worker proof checks passed');
const missingFingerprint=structuredClone(b);delete missingFingerprint.stages[0].strict.fingerprint;runner.upgradeAudit(missingFingerprint);const missingFingerprintSummary=runner.summary(missingFingerprint);assert.equal(missingFingerprint.phase,'BLOCKED');assert.equal(missingFingerprintSummary.counts.strict,1);assert.equal(missingFingerprintSummary.stages[0].status,'GROWTH_PASSED');
// Real orchestration shape: failing a predecessor must keep its draft and
// exact legal acquisition state, not misattribute failure to the target.
{
 const scenario={reason:"ACTIVE_ANSWER_FAILED",flags:["MONSTER_STUCK"],state:{seed:42},route:[[0,207,460]],witness:{reason:"CHASE_STUCK",nearby:[{col:3,row:-22}]},build:{left:"shotgun",right:"rifle"}};
 const F={...fake,regionalGrowth:()=>({audit:d=>d.id==="1-2"?{passed:false,flags:["GROWTH_PATH_REPLAY_FAILED"],errors:[{predecessor:"1-1",error:"predecessor replay failed 1-1",failure:scenario}]}:{passed:true,paths:{missing:[]},uniqueBuilds:1,rows:[]}})};
 const R=factory(F),q=R.init({attempts:5});
 for(let i=0;i<10&&q.phase!=="GROWTH";i++)R.step(q,{deferGrowth:true});
 assert.equal(q.phase,"GROWTH");
 const original=structuredClone(q.stages[0].draft);
 R.step(q,{targetId:"1-2"});
 const source=q.stages[0],target=q.stages[1];
 assert.equal(q.phase,"BUILD");assert.equal(source.draft,null);assert(target.draft);
 assert.deepEqual(source.repairCandidate.draft,original);
 assert.deepEqual(source.repairCandidate.growthScenario,scenario);
 assert(source.lastFlags.includes("MONSTER_STUCK"));
}
console.log("Cross-stage growth failure retains exact acquired state and original source draft for repair");

// An orchestration-only revision keeps exact local proofs, but must discard
// downstream growth/strict/curve evidence rather than relabel it.
let version="policy-a",localVersion="local-a",screens=0;
const scopedL={...fake,proofRevision:()=>version,localProofRevision:()=>localVersion,screenCandidate:d=>{screens++;return fake.screenCandidate(d);}};
const scoped=factory(scopedL),sb=scoped.init({attempts:5});
for(let i=0;i<30&&sb.phase!=="COMPLETE";i++)scoped.step(sb);
assert.equal(sb.phase,"COMPLETE");const oldLocal=structuredClone(sb.stages.map(s=>s.local)),oldScreens=screens;
version="policy-b";assert(!scoped.certified(sb));assert(scoped.upgradeAudit(sb));assert.equal(sb.phase,"GROWTH");assert.deepEqual(sb.stages.map(s=>s.local),oldLocal);assert.equal(screens,oldScreens);assert(sb.stages.every(s=>!s.growth&&!s.strict));assert(!sb.curve);assert.equal(scoped.summary(sb).counts.local,2);
localVersion="local-b";version="policy-c";assert(scoped.upgradeAudit(sb));assert.equal(sb.phase,"RECHECK");assert.equal(sb.recheckPending.length,2);assert.equal(scoped.summary(sb).counts.local,0);
console.log("Scoped proof revision: policy-only changes skip all local screens, evaluator changes recheck every local proof");

// A new locally valid stage fails a second acquired build during EARLY_GROWTH.
// Preserve the replacement, its real acquired state and failed route for the
// next automatic correction, not just a generic flag and build names.
{
 const scenario={reason:"ACTIVE_ANSWER_FAILED",flags:["ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN"],state:{seed:42,hands:[{equipped:"rifle"}]},route:[[0,207,460],[60,100,300]],build:{left:"rifle",right:"rifle"},evidence:{sources:[],unattributed:{amount:200,count:80}}};
 const F={...fake,candidateGrowth:()=>({audit:()=>({passed:false,flags:["GROWTH_ANSWER_FAIL"],errors:[],rows:[{policy:"rifle",build:scenario.build,failure:scenario}]})})};
 const R=factory(F),q=R.init({attempts:5}),s=q.stages.find(s=>s.id===q.blueprint.entry),d={id:s.id,seed:123};
 R.step(q,{targetId:s.id,candidateDraft:d});
 assert.deepEqual(s.repairCandidate.draft,d);assert.deepEqual(s.repairCandidate.growthScenario,scenario);
 assert(s.lastFlags.includes("GROWTH_PATH_REPLAY_FAILED"));assert(s.lastFlags.includes("PLAYTEST_HP_MARGIN"));
 assert.equal(s.local,null);assert.equal(s.history.at(-1).phase,"EARLY_GROWTH");
 const P=require("./candidate-policy.cjs");assert.deepEqual(P.plan(s).growthScenario,scenario);
 console.log("Early-growth target regression preserves exact acquired failure and source candidate");
}

// Independent strict diagnostic must be replayed on the current draft before
// invalidating local evidence. Retain the exact successful stationary input.
{
 const W={x:69,y:30,won:true},F={...fake,previewStatic:()=>({won:true,result:"won",kills:12})},R=factory(F),q=R.init({attempts:5}),s=q.stages[0];
 R.step(q,{targetId:s.id,deferGrowth:true});assert(s.local?.passed);
 const base=structuredClone(s.draft);
 assert(!factory({...F,previewStatic:()=>({won:false})}).recordStaticFailure(q,s.id,W));assert(s.local?.passed);
 assert(R.recordStaticFailure(q,s.id,W));assert.equal(s.local,null);assert.deepEqual(s.repairCandidate.draft,base);assert.equal(s.repairCandidate.staticWitness.x,69);assert.equal(s.repairCandidate.staticWitness.kills,12);
 console.log("Independent strict failure replays current draft and preserves static witness for automated repair");
}
