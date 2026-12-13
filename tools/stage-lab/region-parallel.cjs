"use strict";
// Workers never write checkpoints. The coordinator merges results from one
// immutable cohort, and runs shared dependency/diversity checks centrally.
const fs=require("node:fs"),path=require("node:path"),{Worker}=require("node:worker_threads");
const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
const workerSource=`const {parentPort,workerData}=require("node:worker_threads");
try{const R=require(workerData.module).factory(require(workerData.core));parentPort.on("message",m=>{try{const b=m.batch;R.step(b,{targetId:m.id,deferGrowth:true});parentPort.postMessage({id:m.id,batch:b,baseCohort:m.baseCohort,basePhase:m.basePhase,baseSteps:m.baseSteps});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}`;
function slot(){
 const w=new Worker(workerSource,{eval:true,workerData:{module:require.resolve("./region-batch.cjs"),core:require.resolve("./lab-core.cjs")}});let failure=null,pending=null;
 w.on("message",m=>{if(!pending){if(m.error)failure=Error(m.error);return;}const p=pending;pending=null;m.error?p.reject(Error(m.error)):p.resolve(m);});
 w.on("error",e=>{failure=e;if(pending){pending.reject(e);pending=null;}});
 w.on("exit",code=>{failure=Error("regional worker exited "+code);if(pending){pending.reject(failure);pending=null;}});
 return {run(m){if(failure)return Promise.reject(failure);return new Promise((resolve,reject)=>{pending={resolve,reject};w.postMessage(m);});},close:()=>w.terminate()};
}
function create(workers=5){
 if(!Number.isInteger(workers)||workers<1||workers>24)throw Error("workers 1..24");
 const pool=Array.from({length:workers},slot);
 async function step(region,mapSeed,remaining=workers){
  const f=path.join(__dirname,"region-batches","region-"+region+"-seed-"+mapSeed+".json");
  let b=JSON.parse(fs.readFileSync(f,"utf8"));R.upgradeAudit(b);
  const ids=R.parallelTargets(b,Math.min(workers,remaining)),phase=b.phase;
  if(!ids.length){R.step(b);}
  else{
   console.log("REGION_PARALLEL_START "+JSON.stringify({phase,cohort:b.cohort,stages:ids.map(id=>b.stages.find(s=>s.id===id).displayId),workers:ids.length}));
   const results=await Promise.all(ids.map((id,i)=>pool[i].run({id,batch:b,baseCohort:b.cohort,basePhase:b.phase,baseSteps:b.steps})));
   b=R.mergeParallel(b,results);
   console.log("REGION_PARALLEL_DONE "+JSON.stringify({phase,stages:ids.map(id=>{const s=b.stages.find(x=>x.id===id);return {id:s.displayId,flags:s.lastFlags,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed};})}));
  }
  fs.writeFileSync(f+".tmp",JSON.stringify(b,null,2)+"\n");fs.renameSync(f+".tmp",f);
  return {summary:R.summary(b),steps:Math.max(1,ids.length)};
 }
 return {step,close:()=>Promise.all(pool.map(x=>x.close()))};
}
module.exports={create};
