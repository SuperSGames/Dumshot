"use strict";
// Admit only an independently replayed, unchanged held candidate after a new engine fix.
const fs=require("node:fs"),path=require("node:path");
const dir=path.join(__dirname,".."),batch=JSON.parse(fs.readFileSync(path.join(dir,"region-batches/region-1-seed-50.json"),"utf8"));
const report=JSON.parse(fs.readFileSync(process.argv[2],"utf8")),file=path.join(dir,"lab-repair-approvals.json");
const approvals=JSON.parse(fs.readFileSync(file,"utf8")),C=require("../../stage-core.cjs").loadCore(),L=require("../lab-core.cjs");
const valid=(r,s,fingerprint)=>r.complete===true&&r.passed===true&&r.expected>=30&&r.rows?.length===r.expected&&r.stuck===0&&r.overlap===0&&r.timeouts===0&&r.escaped===0&&r.rows.every(x=>!x.stuck&&!x.overlap&&x.result!=="timeout"&&!x.escaped)&&r.token===s.labRepairGate?.hold?.token&&r.version===C.version&&r.fingerprint===fingerprint;
let count=0;
for(const r of report.stages){
 const s=batch.stages.find(s=>s.id===r.id);if(!s?.labRepairGate?.hold?.candidate||approvals[r.token])continue;
 if(!s.labRepairGate.hold.flags.some(f=>/MONSTER_(STUCK|OVERLAP)/.test(f)))continue;
 // A repeat run of an unchanged old engine cannot qualify as a repair.
 if(!s.labRepairGate.hold.token.endsWith(":crowd-navigation-2")&&!s.labRepairGate.hold.token.endsWith(":crowd-navigation-3"))continue;
 const b=L.compile(s.labRepairGate.hold.candidate);if(b.unsupported.length||!valid(r,s,C.fingerprint(b.definition)))continue;
 approvals[r.token]={diagnosis:"Recorded crowd/entry movement failure under previous engine",fix:"Shared engine "+C.version+" crowd recovery and entry waypoint release",regression:"Independent full-combat crowd replay "+r.rows.length+"/"+r.expected+" collision-free; https://github.com/SuperSGames/Dumshot/actions/runs/"+report.runId,engineVersion:C.version,fingerprint:r.fingerprint,diagnosisRun:report.runId};count++;
}
if(count)fs.writeFileSync(file,JSON.stringify(approvals,null,2)+"\n");
console.log("Approved for full revalidation: "+count);
