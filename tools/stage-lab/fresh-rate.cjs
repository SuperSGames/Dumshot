"use strict";
const fs=require("node:fs"),path=require("node:path");
function report(directory){
 const live=JSON.parse(fs.readFileSync(path.join(directory,"region-live-status.json")));
 const {engine,policy,mapSeed,workers,errors}=live;
 const batch=JSON.parse(fs.readFileSync(path.join(directory,"region-1-seed-"+mapSeed+".json")));
 const rows=batch.stages.map(s=>({stage:s.displayId,attempts:s.attempts,strategy:s.lastChoice?.strategy,
  hash:s.lastChoice?.hash,trial:s.lastChoice?.revisionTrial,margin:s.lastChoice?.margin,
  experience:s.lastChoice?.design?.observed,fit:s.lastChoice?.design?.fit,passed:!!s.local?.passed,fingerprint:s.local?.fingerprint,flags:s.lastFlags}));
 if(!rows.length||live.finished!==rows.length||live.active.length||rows.some(s=>s.attempts!==1))throw Error("Incomplete first pass");
 const wins=rows.filter(r=>r.passed).length;
 const elapsedMs=Date.parse(live.updatedAt)-live.startedAt;
 const result={engine,policy,mapSeed,workers,errors,scope:"Fresh LOCAL only, one attempt per stage",
  elapsedMs,wins,total:rows.length,rate:wins/rows.length,
  passedPerHour:wins*3600000/Math.max(1,elapsedMs),localScreeningReached20PerHour:wins*3600000>=20*elapsedMs,certifiedStages:0,rows};
 fs.writeFileSync(path.join(directory,"report.json"),JSON.stringify(result,null,2)+"\n");
 return result;
}
async function main(){
 const mapSeed=Number(process.argv[2]??50);
 const directory=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"fresh-"));
 const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
 const b=R.init({mapSeed}),n=b.stages.length;
 const file=path.join(directory,"region-1-seed-"+mapSeed+".json");
 fs.writeFileSync(file,JSON.stringify(b));
 console.log(directory,n);
 const pool=require("./region-parallel.cjs").create(4,{directory,basicOnly:true});
 try{
  const result=await pool.step(1,mapSeed,n);
  const rows=JSON.parse(fs.readFileSync(file)).stages;
  if(result.steps!==n||rows.some(s=>s.attempts!==1))throw Error("Incomplete first pass");
  console.log(result.summary.counts,report(directory).rate);
 }finally{await pool.close();}
}
module.exports={report};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
