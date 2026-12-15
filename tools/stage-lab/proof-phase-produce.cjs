"use strict";
// Foreground bounded proof worker. Keep the source immutable, resume only the
// same source/revision, and retain completed replay rows across interruptions.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
function prepare(checkpoint,directory,L,R){
 const source=fs.readFileSync(checkpoint),b=JSON.parse(source),out=path.resolve(directory,"region-"+b.region+"-seed-"+b.mapSeed+".json"),manifest=path.resolve(directory,"proof-run.json");
 assert.notEqual(path.resolve(checkpoint),out,"use a distinct scratch directory");
 const expected={sourceSHA:sha(source),revision:L.proofRevision(),region:b.region,mapSeed:b.mapSeed};
 fs.mkdirSync(directory,{recursive:true});
 if(fs.existsSync(out)){
  assert(fs.existsSync(manifest),"untracked scratch checkpoint; use a new directory");
  assert.deepEqual(JSON.parse(fs.readFileSync(manifest,"utf8")),expected,"source or proof revision changed");
 }else{
  assert(!fs.existsSync(manifest),"orphaned manifest; use a new directory");
  R.upgradeAudit(b);
  assert(["RECHECK","GROWTH","STRICT","CURVE"].includes(b.phase),"proof phase required");
  fs.writeFileSync(out,JSON.stringify(b)+"\n",{flag:"wx"});
  fs.writeFileSync(manifest,JSON.stringify(expected)+"\n",{flag:"wx"});
 }
 return {out,b:JSON.parse(fs.readFileSync(out,"utf8"))};
}
async function run({checkpoint,directory,workers=4,maxJobs=4,maxMs=120000}){
 const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L),cache=require("./replay-cache-transfer.cjs");
 assert(Number.isInteger(maxJobs)&&maxJobs>=1&&maxJobs<=24);assert(Number.isInteger(maxMs)&&maxMs>=1000&&maxMs<=3600000);
 const {out,b}=prepare(checkpoint,directory,L,R),src=cache.directory(checkpoint),dst=cache.directory(out);
 if(!["RECHECK","GROWTH","STRICT","CURVE"].includes(b.phase))return {phase:b.phase,counts:R.summary(b).counts,output:out,requiresRepair:true};
 console.log(JSON.stringify({cacheImport:cache.transfer(src,dst),phase:b.phase,counts:R.summary(b).counts}));
 const pool=require("./region-parallel.cjs").create(workers,{directory}),started=performance.now(),timer=setTimeout(()=>pool.requestStop(),maxMs);
 try{
  const r=await pool.step(b.region,b.mapSeed,maxJobs);
  console.log(JSON.stringify({elapsedMs:Math.round(performance.now()-started),phase:r.summary.phase,counts:r.summary.counts,steps:r.steps,output:out}));
  return r;
 }finally{clearTimeout(timer);await pool.close();console.log(JSON.stringify({cacheExport:cache.transfer(dst,src)}));}
}
module.exports={prepare,run};
if(require.main===module){const [checkpoint,directory,workers="4",jobs="4",ms="120000"]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: proof-phase-produce.cjs checkpoint scratch-dir [workers] [maxJobs] [maxMs]");run({checkpoint,directory,workers:Number(workers),maxJobs:Number(jobs),maxMs:Number(ms)}).catch(e=>{console.error(e.stack);process.exitCode=1;});}
