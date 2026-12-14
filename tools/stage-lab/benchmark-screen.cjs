"use strict";
const {execFileSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const loader=require("../stage-core.cjs");
const ref=process.argv[2];
const read=file=>execFileSync("git",["show",ref+":"+file],{cwd:loader.root,encoding:"utf8",maxBuffer:64000000});
if(process.argv.includes("--baseline")){
 const core=loader.loadCore(read("index.html"));
 loader.loadCore=()=>core;
}
const lab=require("./lab-core.cjs");
const batch=JSON.parse(read("tools/stage-lab/region-batches/region-1-seed-42.json"));
for(const id of process.argv.slice(3).filter(x=>!x.startsWith("--"))){
 const s=batch.stages.find(x=>x.displayId===id);
 if(!s||s.local?.passed)throw Error("expected a failed stage");
 const draft=s.draft??s.seedCandidate??s.repairCandidate.draft;
 const others=batch.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft);
 const start=performance.now();
 const report=lab.screenCandidate(draft,others);
 console.log(JSON.stringify({id,ms:Math.round(performance.now()-start),passed:report.passed,flags:report.flags,
 digest:createHash("sha256").update(JSON.stringify(report)).digest("hex")}));
}
