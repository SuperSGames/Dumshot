"use strict";
// Candidate economy migration, never modifies game defaults or grants proof.
// The original batch remains immutable; each draft is re-screened under the
// single common policy before any downstream growth certification.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
function migrate(L,C,R,base,policy,label){
 const b=structuredClone(base);
 b.policy=C.validateEconomy(policy);
 const planned=R.init({region:b.region,mapSeed:b.mapSeed,policy:b.policy,attempts:b.budget,previous:b.previous,older:b.older});
 b.blueprint=planned.blueprint;b.phase="RECHECK";b.blocker=null;b.curve=null;b.cohort++;b.proofPolicyRevision=L.proofRevision();
 b.recheckPending=[];delete b.trialOutcomes;delete b.designPriors;
 for(const s of b.stages){
  const raw=s.draft??s.repairCandidate?.draft??s.seedCandidate;assert(raw,"no available draft "+s.displayId);
  const d=structuredClone(raw);d.progression={...d.progression,policy:structuredClone(b.policy)};
  // Re-key old routes as input suggestions only; actual growth solver still
  // independently replays every route under the newly acquired state.
  const def=L.compile(d).definition,prefix=d.id+"|"+C.fingerprint(def)+"|",suffix="|"+C.fingerprint(b.policy);
  d.growthAnswerHints=(raw.growthAnswerHints??[]).flatMap(h=>{
   const first=h.key?.indexOf("|"),second=h.key?.indexOf("|",first+1),last=h.key?.lastIndexOf("|");
   if(!(first>=0&&second>first&&last>second)||!Array.isArray(h.route))return [];
   return [{key:prefix+h.key.slice(second+1,last)+suffix,route:structuredClone(h.route)}];
  });
  s.settings={...s.settings,progression:{...s.settings.progression,policy:structuredClone(b.policy)}};
  s.draft=d;s.local=null;s.growth=null;s.strict=null;s.phase="RECHECK";s.lastFlags=[];
  s.totalAttempts=(s.totalAttempts??0)+(s.attempts??0);s.attempts=0;
  s.history=[{phase:"POLICY_MIGRATION",action:"RECHECK_COMMON_WEAPON_BALANCE",trial:label}];
  for(const key of ["repairCandidate","seedCandidate","prototype","activeRepairRound","repairStats","causalLearning","triedCandidates","lastChoice","lastDiagnosis","labRepairGate"])delete s[key];
  b.recheckPending.push(s.id);
 }
 return b;
}
function variant(L,C,R,base,factor){
 assert(Number.isFinite(factor)&&factor>=1&&factor<=1.3,"bounded trial");
 const policy=structuredClone(base.policy);
 for(const id of ["shotgun","rifle"]){assert(policy.weaponStats[id]);policy.weaponStats[id].damage=Math.round(policy.weaponStats[id].damage*factor*1000)/1000;}
 return migrate(L,C,R,base,policy,{factor});
}
module.exports={variant,migrate};
if(require.main===module){
 const [source,directory,f="1.2"]=process.argv.slice(2);if(!source||!directory)throw Error("usage: weapon-balance-cohort.cjs checkpoint scratch-dir [factor]");
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),R=require("./region-batch.cjs").factory(L),b=variant(L,C,R,JSON.parse(fs.readFileSync(source)),Number(f));
 fs.mkdirSync(directory,{recursive:true});const out=path.join(directory,"region-"+b.region+"-seed-"+b.mapSeed+".json");fs.writeFileSync(out,JSON.stringify(b)+"\n",{flag:"wx"});console.log(JSON.stringify({output:out,counts:R.summary(b).counts,recheck:b.recheckPending.length,policy:b.policy.weaponStats}));
}
