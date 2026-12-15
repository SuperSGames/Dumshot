"use strict";
// Three frozen actual candidates; compare the complete local screening report
// across fresh processes, never replace a stage/region certification.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),v8=require("node:v8"),assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const J=require("./replay-journal.cjs"),slice=require("../combat-slice.cjs"),L=require("./lab-core.cjs");
const samples=[
 ...require("./reports/throughput-534-drafts.json").filter(x=>x.stage==="1-16"),
 ...require("./reports/fresh-50-v7-drafts.json").filter(x=>["1-3","1-14"].includes(x.stage))
];
function measure(directory,mode){
 const journal=J.open({directory,revision:J.revision("raw")}),reports=[];
 for(const {stage,draft}of samples){
  const start=performance.now();slice.begin({},600000,{},journal);
  let proof,telemetry;try{proof=L.screenCandidate(draft);telemetry=slice.status();}finally{assert(!slice.end(),"benchmark unexpectedly yielded");}
  const row={stage,ms:Math.round(performance.now()-start),passed:proof.passed,flags:proof.flags,telemetry};reports.push({row,proof});
  console.log(JSON.stringify(row));
 }
 fs.writeFileSync(path.join(directory,mode+".bin"),v8.serialize(reports));
}
if(process.argv[2]==="--child")measure(process.argv[3],process.argv[4]);
else{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-proof-bench-"));
 try{
  for(const mode of ["cold","warm"])execFileSync(process.execPath,[__filename,"--child",directory,mode],{stdio:"inherit"});
  const a=v8.deserialize(fs.readFileSync(path.join(directory,"cold.bin"))),b=v8.deserialize(fs.readFileSync(path.join(directory,"warm.bin")));
  for(let i=0;i<a.length;i++)assert.deepEqual(a[i].proof,b[i].proof);
  const coldMs=a.reduce((n,r)=>n+r.row.ms,0),warmMs=b.reduce((n,r)=>n+r.row.ms,0);
  const result={scope:"Actual v5.34 engine local screens, fresh process vs restarted process with exact replay evidence. Not fresh stage generation or final certification.",engine:require("../stage-core.cjs").loadCore().version,revision:J.revision("raw"),coldMs,warmMs,speedup:coldMs/Math.max(1,warmMs),equalReports:a.length,rows:a.map((x,i)=>({stage:x.row.stage,cold:x.row,warm:b[i].row}))};
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result));
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
}
