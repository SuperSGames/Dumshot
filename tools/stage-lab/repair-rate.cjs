"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
function report(directory,file,failed,ref){
 const status=JSON.parse(fs.readFileSync(path.join(directory,"region-live-status.json")));
 const stages=JSON.parse(fs.readFileSync(path.join(directory,file))).stages;
 const rows=failed.map(id=>{
  const s=stages.find(x=>x.id===id);
  return {stage:s.displayId,passed:!!s.local?.passed,strategy:s.lastChoice?.strategy??s.labRepairGate?.lastReview?.fix,
   fingerprint:s.local?.fingerprint,flags:s.lastFlags,draft:s.local?.passed?s.draft:undefined};
 });
 if(status.finished!==failed.length||status.active.length||!failed.length)throw Error("Incomplete benchmark");
 const wins=rows.filter(s=>s.passed).length;
 const result={ref,scope:"Previously failed LOCAL stages, tuning cohort only",workers:4,
  elapsedMs:Date.parse(status.updatedAt)-status.startedAt,wins,total:failed.length,rate:wins/failed.length,rows};
 fs.writeFileSync(path.join(directory,"report.json"),JSON.stringify(result,null,2)+"\n");
 console.log(JSON.stringify(result,(key,value)=>key==="draft"?undefined:value));
 if(result.rate<0.7)process.exitCode=1;
}
async function main(){
 const file="region-1-seed-42.json",ref="1ee42f4";
 const b=JSON.parse(require("node:child_process").execFileSync("git",["show",ref+":tools/stage-lab/region-batches/"+file],{cwd:__dirname,maxBuffer:64000000}));
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"repair-rate-"));
 const out=path.join(directory,file),R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
 const failed=b.stages.filter(s=>!s.local?.passed).map(s=>s.id);
 R.upgradeAudit(b);
 b.phase="BUILD";
 fs.writeFileSync(out,JSON.stringify(b));
 console.log(directory,failed.length);
 const pool=require("./region-parallel.cjs").create(4,{directory});
 try{
  await pool.step(1,42,failed.length);
 }finally{
  await pool.close();
 }
 report(directory,file,failed,ref);
}
module.exports={report};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
