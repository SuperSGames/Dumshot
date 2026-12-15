"use strict";
// Diagnostic only: keep measured upgraded build, exact route and full failure
// witness/ledger. No local/growth proof flags are attached to a checkpoint.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
function probe({checkpoint,displayId,output,maxSlices=12,shortestOnly=false}){
 const L=require("./lab-core.cjs"),C=require("./region-certification.cjs"),S=require("../combat-slice.cjs"),J=require("./replay-journal.cjs"),T=require("./replay-cache-transfer.cjs");
 const b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),s=b.stages.find(s=>s.displayId===displayId);
 assert(s?.draft&&C.localMatches(L,b,s),"current local proof required");
 assert(b.stages.every(s=>C.localMatches(L,b,s)),"complete current local cohort required");
 assert(Number.isInteger(maxSlices)&&maxSlices>=1&&maxSlices<=1000);
 assert.notEqual(path.resolve(checkpoint),path.resolve(output),"diagnostic cannot overwrite checkpoint");
 const candidates=[...(b.older??[]),...(b.previous??[]),...b.stages.map(s=>s.draft)].filter(Boolean),session=L.candidateGrowth(candidates),def=L.compile(s.draft).definition;
 const options={fast:true,shortestOnly};
 const journal=J.open({directory:T.directory(checkpoint),revision:J.revision("raw")}),rows={},progress={},started=performance.now();
 let evidence;
 for(let i=0;i<maxSlices;i++){
  S.begin(rows,12000,progress,journal);
  let result,error;
  try{result=session.audit(s.draft,def,options);}catch(e){error=e;}
  const telemetry=S.status(),yielded=S.end();
  assert(!telemetry.conflict,"conflicting deterministic replay");
  console.log(JSON.stringify({slice:i+1,elapsedMs:Math.round(performance.now()-started),telemetry,yielded}));
  if(yielded)continue;
  if(error)throw error;
  const pack=session.buildStates(s.draft,result.scope?.startsWith("shortest path rejected")?{...options,shortestOnly:true}:options);
  evidence={displayId,proofRevision:L.proofRevision(),cohort:b.cohort,cohortDigest:C.cohortDigest(L,b),fingerprint:L.fingerprintDraft(s.draft),
   passed:result.passed,flags:result.flags,balance:result.balance??null,paths:result.paths,errors:result.errors,rows:result.rows.map(row=>({...row,state:pack.states.find(x=>x.mode===row.mode&&x.policy===row.policy&&x.shopSeed===row.shopSeed)?.state??null})),
   scope:shortestOnly?"diagnostic shortest-path early gate; not full growth or certification":"diagnostic exact target audit; not a certification",elapsedMs:Math.round(performance.now()-started)};
  break;
 }
 if(!evidence)evidence={displayId,proofRevision:L.proofRevision(),cohort:b.cohort,incomplete:true,scope:"durable complete replays retained; no result",elapsedMs:Math.round(performance.now()-started)};
 fs.writeFileSync(output,JSON.stringify(evidence,null,2)+"\n");
 console.log(JSON.stringify({displayId,flags:evidence.flags,passed:evidence.passed,incomplete:evidence.incomplete,output}));
 return evidence;
}
module.exports={probe};
if(require.main===module){const [checkpoint,displayId,output,maxSlices="12",mode="full"]=process.argv.slice(2);if(!checkpoint||!displayId||!output)throw Error("usage: growth-evidence-probe.cjs checkpoint display-id output.json [maxSlices] [full|shortest]");try{probe({checkpoint,displayId,output,maxSlices:Number(maxSlices),shortestOnly:mode==="shortest"});}catch(e){console.error(e.stack);process.exitCode=1;}}
