"use strict";
// Check persisted proof against the *current* planned cohort and compiled
// definitions. A checkpoint is not authority for which stages belong to it.
const PRODUCTION_REVISION=522,AUDIT_REVISION="collision-cache-10";
const {hash}=require("./proof-key.cjs"),PROOF_SCHEMA=2;
let currentRevision,currentLocalRevision;
function engineRevision(){return currentRevision??=require("./replay-journal.cjs").revision();}
function localEngineRevision(){return currentLocalRevision??=require("./replay-journal.cjs").revision("local");}
function localRevision(L){return (L.localProofRevision??L.proofRevision)();}
// Hash the persisted JSON value, not ephemeral undefined properties. The
// canonical proof-key preserves array order (routes and predecessor order).
function digest(value){return hash(JSON.parse(JSON.stringify(value)));}
function epoch(L,b){const revision=L.proofRevision();if(!revision)throw Error("missing engine proof revision");return [PROOF_SCHEMA,revision,b.auditRevision,b.productionRevision];}
function draftDigest(L,b,d){return digest([[PROOF_SCHEMA,localRevision(L),b.auditRevision,b.productionRevision],d]);}
function cohortDigest(L,b){return digest([epoch(L,b),b.region,b.mapSeed,b.cohort,b.policy,b.blueprint,b.older??[],b.previous??[],b.stages.map(s=>[s.id,s.displayId,s.draft])]);}
function planMatches(L,b){
 try{
  const plan=L.regionPlan(b.region,b.mapSeed),blueprint=b.blueprint,stages=b.stages;
  if(!plan.length||!Array.isArray(stages)||stages.length!==plan.length||
   !Array.isArray(blueprint?.entries)||blueprint.entries.length!==plan.length||
   blueprint.revision!==PRODUCTION_REVISION||blueprint.region!==b.region||blueprint.mapSeed!==b.mapSeed)return false;
  const byId=new Map(plan.map(p=>[p.id,p])),stageIds=new Set(stages.map(s=>s.id)),blueprintIds=new Set(blueprint.entries.map(e=>e.id));
  if(byId.size!==plan.length||stageIds.size!==plan.length||blueprintIds.size!==plan.length)return false;
  const entry=plan.slice().sort((a,z)=>+a.displayId.split("-").at(-1)-+z.displayId.split("-").at(-1))[0].id;
  if(blueprint.entry!==entry)return false;
  if(!blueprint.entries.every(e=>{const p=byId.get(e.id);return p&&e.displayId===p.displayId&&e.settings?.regionBoss===!!p.boss;}))return false;
  return stages.every(s=>{const p=byId.get(s.id);return p&&s.displayId===p.displayId&&!!s.boss===!!p.boss&&s.draft?.id===s.id&&
    (s.draft.displayId===undefined||s.draft.displayId===p.displayId);});
 }catch{return false;}
}
function localCurrent(L,s){return s.local?.passed===true&&s.local.proofSchema===PROOF_SCHEMA&&s.local.proofEngineRevision===localRevision(L)&&typeof s.local.draftDigest==="string";}
function localMatches(L,b,s){try{return localCurrent(L,s)&&!!s.draft&&s.local.draftDigest===draftDigest(L,b,s.draft);}catch{return false;}}
function proofsMatch(L,b){
 try{
  if(!planMatches(L,b))return false;
  const context=cohortDigest(L,b);
  return b.stages.every(s=>{
   const fp=s.local?.fingerprint;
   return localMatches(L,b,s)&&s.strict?.passed===true&&s.strict.cohort===b.cohort&&s.strict.cohortDigest===context&&
    s.growth?.passed===true&&s.growth.cohort===b.cohort&&s.growth.cohortDigest===context&&
    typeof fp==="string"&&fp.length>0&&s.strict.fingerprint===fp&&L.fingerprintDraft(s.draft)===fp;
  });
 }catch{return false;}
}
function certified(L,b){
 return !!b&&b.schema===3&&b.productionRevision===PRODUCTION_REVISION&&b.auditRevision===AUDIT_REVISION&&b.phase==="COMPLETE"&&
  b.curve?.passed===true&&b.curve.evidenceRevision===1&&b.curve.cohort===b.cohort&&proofsMatch(L,b)&&b.curve.cohortDigest===cohortDigest(L,b);
}
module.exports={engineRevision,localEngineRevision,localRevision,digest,draftDigest,cohortDigest,planMatches,localCurrent,localMatches,certified,proofsMatch,PROOF_SCHEMA,PRODUCTION_REVISION,AUDIT_REVISION};
