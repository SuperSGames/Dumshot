"use strict";
const assert=require("node:assert/strict"),path=require("node:path");
const root=path.resolve(process.env.DUMSHOT_REPO??process.argv[2]??process.cwd());
const {factory}=require(path.join(root,"tools/stage-lab/region-batch.cjs"));
const cert=require(path.join(root,"tools/stage-lab/region-certification.cjs"));
const plan=["1-1","1-2"].map(id=>({id,displayId:id,tier:1,boss:false,duration:30,difficulty:1}));
let checks=0,planCalls=0,builds=0,audits=0;
const L={
 proofRevision:()=>"performance-test-revision",regionPlan:()=>{planCalls++;return plan;},growthCatalog:()=>({policy:{}}),policyPreview:policy=>({policy}),
 fingerprintDraft:d=>{checks++;return JSON.stringify(d);},compile:d=>({definition:d}),
 candidateGrowth:candidates=>{builds++;return {audit(){audits++;return {passed:true,paths:{missing:[]},uniqueBuilds:1,rows:[]};}};},
 spawnQuality:()=>({passed:true}),densityQuality:()=>({passed:true})
};
const R=factory(L),make=()=>{
 const b=R.init({attempts:4});
 for(const s of b.stages){s.draft={id:s.id,value:1};s.local={passed:true,fingerprint:JSON.stringify(s.draft),proofSchema:cert.PROOF_SCHEMA,proofEngineRevision:L.proofRevision(),draftDigest:cert.draftDigest(L,b,s.draft)};}
 return b;
};
const b=make();
planCalls=0;
const start=performance.now();
for(const phase of ["BUILD","RECHECK","GROWTH","STRICT","CURVE","BLOCKED"]){b.phase=phase;for(let i=0;i<50;i++)assert.equal(R.certified(b),false);}
assert.equal(checks,0);assert.equal(planCalls,0);
console.log(JSON.stringify({incompleteChecks:300,compiledFingerprints:checks,planCalls,ms:Math.round(performance.now()-start)}));
b.phase="COMPLETE";const context=R.proofContext(b);b.curve={passed:true,cohort:b.cohort,evidenceRevision:1,cohortDigest:context};
for(const s of b.stages){s.growth={passed:true,cohort:b.cohort,cohortDigest:context};s.strict={passed:true,cohort:b.cohort,cohortDigest:context,fingerprint:s.local.fingerprint};}
assert.equal(R.certified(b),true);assert.equal(checks,2);
const changed=structuredClone(b);changed.stages[0].draft.value=2;
assert.equal(R.certified(changed),false);
const bad=structuredClone(b);bad.stages.pop();
assert.equal(R.certified(bad),false);
console.log(JSON.stringify({completeProof:true,changedDefinitionRejected:true,partialCohortRejected:true,compiledFingerprints:checks}));
const g=make();g.phase="GROWTH";
R.step(g,{targetId:"1-1"});R.step(g,{targetId:"1-2"});
assert(g.stages.every(s=>s.growth?.passed));assert.equal(builds,1);assert.equal(audits,2);
const extra=structuredClone(g);extra.previous.push({id:"0-1",value:1});for(const s of extra.stages)s.growth=null;
R.step(extra,{targetId:"1-2"});assert.equal(builds,2);
const extraChanged=structuredClone(extra);extraChanged.previous[0].value=2;for(const s of extraChanged.stages)s.growth=null;
R.step(extraChanged,{targetId:"1-2"});assert.equal(builds,3);
const policyChanged=structuredClone(extraChanged);policyChanged.policy={...policyChanged.policy,testOnly:1};for(const s of policyChanged.stages)s.growth=null;
R.step(policyChanged,{targetId:"1-2"});assert.equal(builds,4);
const repeat=structuredClone(policyChanged);repeat.stages[1].growth=null;
R.step(repeat,{targetId:"1-2"});assert.equal(builds,4);assert.equal(audits,6);
console.log(JSON.stringify({actualRunnerGrowthAudits:audits,constructedSessions:builds,cacheHitUnchangedSnapshot:true,priorAddedInvalidates:true,priorEditedInvalidates:true,policyEditedInvalidates:true}));
