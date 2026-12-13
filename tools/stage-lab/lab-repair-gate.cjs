"use strict";
// A stage may not spend more than 15 failed repair rounds under an unchanged Lab policy.
const LIMIT=15;
const approvals=require("./lab-repair-approvals.json");
const clone=x=>JSON.parse(JSON.stringify(x));
function hold(s,b,detail,candidate){
 const g=s.labRepairGate;if(g.hold)return;
 const token=[b.region,b.mapSeed,s.id,g.epoch,g.failures,b.auditRevision].join(":");
 g.hold={token,reason:"LAB_REPAIR_REQUIRED",failures:g.failures,flags:clone(s.lastFlags??[]),evidence:detail??s.history?.at(-1)?.detail??null,history:clone((s.history??[]).slice(-30)),learning:clone((s.causalLearning??[]).slice(-8)),candidate:candidate??s.repairCandidate?.draft??s.seedCandidate??s.draft??null};
 s.phase="LAB_REVIEW";
}
function refresh(b,permits=approvals){
 let changed=false,released=false;
 for(const s of b.stages){
  if(!s.labRepairGate){const failed=!s.local?.passed&&s.lastFlags?.length; s.labRepairGate={epoch:0,failures:failed?(s.attempts??0)+(s.totalAttempts??0):0,hold:null};changed=true;}
  const g=s.labRepairGate;
  if(!s.local?.passed&&!g.hold&&g.failures>=LIMIT){hold(s,b);changed=true;}
  const a=g.hold&&permits[g.hold.token];
  if(a&&typeof a.diagnosis==="string"&&a.diagnosis.trim()&&typeof a.fix==="string"&&a.fix.trim()&&typeof a.regression==="string"&&a.regression.trim()){
   if(g.hold.candidate)s.seedCandidate=clone(g.hold.candidate);g.lastReview={...a,token:g.hold.token,failures:g.failures};g.epoch++;g.failures=0;g.hold=null;s.phase="BUILD";s.totalAttempts=(s.totalAttempts??0)+(s.attempts??0);s.attempts=0;delete s.activeRepairRound;delete s.repairCandidate;delete s.prototype;delete s.causalTried;delete s.causalLearning;changed=true;released=true;
  }
 }
 if(released&&b.phase==="BLOCKED"&&b.blocker?.reason==="LAB_REPAIR_REQUIRED"){b.phase="BUILD";b.blocker=null;changed=true;}
 return changed;
}
function record(b,s,detail,candidate){if(!s.labRepairGate)s.labRepairGate={epoch:0,failures:0,hold:null};const g=s.labRepairGate;if(g.hold)return true;g.failures++;if(g.failures>=LIMIT)hold(s,b,detail,candidate);return !!g.hold;}
function acceptAdaptive(s,r){const g=s.labRepairGate;if(!g?.hold||!r.passed||!r.report?.fingerprint)throw Error("Adaptive review requires full local screen proof");g.lastReview={token:g.hold.token,failures:g.failures,diagnosis:g.hold.flags,fix:r.kind,regression:"Full local screen passed",fingerprint:r.report.fingerprint,policyRevision:r.revision};g.epoch++;g.failures=0;g.hold=null;s.totalAttempts=(s.totalAttempts??0)+s.attempts;s.attempts=0;delete s.seedCandidate;delete s.repairCandidate;delete s.prototype;delete s.activeRepairRound;}
function blocked(s){return !!s.labRepairGate?.hold;}
function summary(s){const g=s.labRepairGate;return g?{failures:g.failures,limit:LIMIT,epoch:g.epoch,hold:g.hold?{token:g.hold.token,reason:g.hold.reason,flags:g.hold.flags}:null,lastReview:g.lastReview??null}:null;}
if(require.main===module){
 const assert=require("node:assert/strict"),s={id:"1-1",attempts:0,lastFlags:["MONSTER_STUCK"],history:[]},b={region:1,mapSeed:42,auditRevision:"a",phase:"BUILD",stages:[s]};
 refresh(b,{});for(let i=0;i<14;i++)assert.equal(record(b,s,{},null),false);assert.equal(record(b,s,{witness:1},{id:"candidate"}),true);assert.equal(s.labRepairGate.failures,15);assert.equal(record(b,s),true);assert.equal(s.labRepairGate.failures,15);assert.equal(blocked(s),true);
 const token=s.labRepairGate.hold.token;b.phase="BLOCKED";b.blocker={reason:"LAB_REPAIR_REQUIRED"};refresh(b,{[token]:{diagnosis:"x"}});assert.equal(blocked(s),true);refresh(b,{[token]:{diagnosis:"cause",fix:"code",regression:"passed test"}});assert.equal(blocked(s),false);assert.equal(s.labRepairGate.failures,0);assert.equal(b.phase,"BUILD");refresh(b,{[token]:{diagnosis:"cause",fix:"code",regression:"passed test"}});assert.equal(s.labRepairGate.epoch,1);
 const old={id:"1-2",attempts:156,totalAttempts:10,lastFlags:["IDLE_CLEAR"]};const c={region:1,mapSeed:42,auditRevision:"a",phase:"BUILD",stages:[old]};refresh(c,{});assert.equal(blocked(old),true);assert.equal(old.labRepairGate.failures,166);assert.equal(old.phase,"LAB_REVIEW");console.log("Lab repair gate tests passed");
}
module.exports={LIMIT,refresh,record,blocked,summary,acceptAdaptive};
