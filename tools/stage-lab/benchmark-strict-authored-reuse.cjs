"use strict";
// Real engine route verifier only, not a stage or region certificate.
// Use separate loaded engine instances and a shared replay journal so only
// the exact durable route evidence (not verifier/alternative memo) is reused.
const assert=require("node:assert/strict"),os=require("node:os"),fs=require("node:fs"),path=require("node:path"),{loadCore}=require("../stage-core.cjs"),slice=require("../combat-slice.cjs"),L=require("./lab-core.cjs"),E=require("./economy.cjs"),J=require("./replay-journal.cjs"),{verifyStage}=require("../verify-stages.cjs");
const displayId=process.argv[2]??"1-16",b=require("./region-batches/region-1-seed-50.json"),d=b.stages.find(s=>s.displayId===displayId).draft,def=L.compile(d).definition,state=E.resolve(d.id,d.progression).state;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"strict-authored-")),raw=J.revision("raw");
function run(mode,subdir){
 const C=loadCore(),start=performance.now(),journal=J.open({directory:path.join(dir,subdir),revision:raw});
 slice.begin({},600000,{},journal);
 let report,telemetry;try{report=verifyStage(C,d.id,def,state,mode==="local"?{fastReject:true,maxSimpleWinRate:1,deferExploratory:true}:{});telemetry=slice.status();}finally{assert(!slice.end());}
 const row={mode,ms:Math.round(performance.now()-start),telemetry,passed:report.passed,localPassed:report.localPassed,candidates:report.candidateCount,seedAudit:report.seedAudit.length,jitter:report.robustness.length};
 console.log(JSON.stringify(row));return {row,report};
}
try{
 const local=run("local","warm");assert(local.report.localPassed);
 const warm=run("strict-warm","warm"),cold=run("strict-cold","cold");
 assert.deepEqual(warm.report,cold.report);
 assert.equal(warm.row.telemetry.diskHits,11);
 assert.equal(cold.row.telemetry.completed-warm.row.telemetry.completed,11);
 const result={scope:"actual route portfolio only, not strict stage certification",stage:displayId,raw,exactFullReport:true,local:local.row,warm:warm.row,cold:cold.row,speedup:cold.row.ms/Math.max(1,warm.row.ms)};
 if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
 console.log(JSON.stringify(result));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
