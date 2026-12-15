"use strict";
// Run identical real draft in separate cold processes, comparing all decisive
// gate evidence. Full portfolio measurements remain mandatory at strict.
const assert=require("node:assert/strict"),{execFileSync}=require("node:child_process"),fs=require("node:fs");
if(process.argv[2]==="--child"){
 const mode=process.argv[3],stage=process.argv[4],V=require("../verify-stages.cjs"),old=V.verifyStage;
 if(mode==="baseline")V.verifyStage=(C,id,d,state,opt)=>old(C,id,d,state,{...opt,deferExploratory:false});
 const L=require("./lab-core.cjs"),batch=require("./region-batches/region-1-seed-50.json"),row=batch.stages.find(s=>s.displayId===stage);
 const start=performance.now(),r=L.screenCandidate(row.draft,batch.stages.filter(s=>s!==row).map(s=>s.draft)),ms=Math.round(performance.now()-start);
 console.log(JSON.stringify({mode,stage,ms,passed:r.passed,flags:r.flags,rate:r.simpleWinRate??null,deferred:!!r.portfolioDeferred,baseline:r.baseline,basic:r.basic}));
}else{
 const stage=process.argv[2]??"1-1",timeout=Number(process.env.BENCH_TIMEOUT_MS??90000);
 assert(Number.isFinite(timeout)&&timeout>=1000);
 function run(mode){
  try{return JSON.parse(execFileSync(process.execPath,[__filename,"--child",mode,stage],{encoding:"utf8",maxBuffer:64000000,timeout}));}
  catch(e){if(e.code!=="ETIMEDOUT")throw e;return {mode,stage,status:"TIMEOUT",timeoutMs:timeout};}
 }
 const baseline=run("baseline"),scoped=run("scoped");
 const bothComplete=!baseline.status&&!scoped.status;
 if(bothComplete){
  assert.equal(scoped.passed,baseline.passed);
  if(baseline.passed){
   assert(scoped.deferred&&!baseline.deferred);
   for(const key of ["fingerprint","seedAudit","robustness"])assert.deepEqual(baseline.baseline[key],scoped.baseline[key]);
   assert.deepEqual(baseline.basic,scoped.basic);
  }
 }
 const summarize=r=>r.status?r:({ms:r.ms,passed:r.passed,flags:r.flags,rate:r.rate,deferred:r.deferred,candidates:r.baseline?.candidates,seedCount:r.baseline?.seedAudit?.length,jitterCount:r.baseline?.robustness?.length});
 const compared=bothComplete&&baseline.passed&&scoped.passed;
 const result={scope:"real local screen only; full portfolio deferred to strict, no certification",stage,baseline:summarize(baseline),scoped:summarize(scoped),speedup:compared?baseline.ms/Math.max(1,scoped.ms):null,identicalMandatoryEvidence:compared?true:null};
 if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
 console.log(JSON.stringify(result));
}
