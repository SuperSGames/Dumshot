"use strict";
// Workers never write checkpoints. The coordinator merges results from one
// immutable cohort, and runs shared dependency/diversity checks centrally.
const fs=require("node:fs"),path=require("node:path"),{Worker}=require("node:worker_threads");
const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
const gate=require("./lab-repair-gate.cjs");
const workerSource=`const {parentPort,workerData}=require("node:worker_threads");
try{const R=require(workerData.module).factory(require(workerData.core));parentPort.on("message",m=>{try{const b=m.batch;R.step(b,{targetId:m.id,deferGrowth:true});parentPort.postMessage({id:m.id,batch:b,baseCohort:m.baseCohort,basePhase:m.basePhase,baseSteps:m.baseSteps,baseStage:m.baseStage});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}`;
function slot(){
 const w=new Worker(workerSource,{eval:true,workerData:{module:require.resolve("./region-batch.cjs"),core:require.resolve("./lab-core.cjs")}});let failure=null,pending=null;
 w.on("message",m=>{if(!pending){if(m.error)failure=Error(m.error);return;}const p=pending;pending=null;m.error?p.reject(Error(m.error)):p.resolve(m);});
 w.on("error",e=>{failure=e;if(pending){pending.reject(e);pending=null;}});
 w.on("exit",code=>{failure=Error("regional worker exited "+code);if(pending){pending.reject(failure);pending=null;}});
 return {run(m){if(failure)return Promise.reject(failure);return new Promise((resolve,reject)=>{pending={resolve,reject};w.postMessage(m);});},close:()=>w.terminate()};
}
function create(workers=5){
 if(!Number.isInteger(workers)||workers<1||workers>24)throw Error("workers 1..24");
 const pool=Array.from({length:workers},slot);let stopping=false;const stop=()=>{stopping=true;};process.on("SIGTERM",stop);process.on("SIGINT",stop);
 async function step(region,mapSeed,remaining=workers){
  const f=path.join(__dirname,"region-batches","region-"+region+"-seed-"+mapSeed+".json");
  let b=JSON.parse(fs.readFileSync(f,"utf8"));R.upgradeAudit(b);
  const phase=b.phase,active=new Map(),reserved=new Set(),attempted=new Set(),limit=remaining;let completed=0,scheduled=0;
  const save=()=>{fs.writeFileSync(f+".tmp",JSON.stringify(b,null,2)+"\n");fs.renameSync(f+".tmp",f);};
  const live=()=>{const status={runId:process.env.GITHUB_RUN_ID??null,updatedAt:new Date().toISOString(),phase:b.phase,cohort:b.cohort,steps:b.steps,workers,active:[...reserved].map(id=>b.stages.find(s=>s.id===id)?.displayId),auditRevision:b.auditRevision,blocker:b.blocker,counts:R.summary(b).counts,recheckPending:(b.recheckPending??[]).map(id=>b.stages.find(s=>s.id===id)?.displayId??id),stages:b.stages.map(s=>({id:s.displayId,attempts:s.attempts,totalAttempts:s.totalAttempts??0,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed,flags:s.lastFlags,labRepairGate:gate.summary(s),labAdaptive:s.labAdaptive?{revision:s.labAdaptive.revision,last:s.labAdaptive.last,stats:s.labAdaptive.stats}:null,repair:s.history?.at(-1)?.action,learning:s.causalLearning?.at(-1)?{family:s.causalLearning.at(-1).family,context:s.causalLearning.at(-1).context,selected:s.causalLearning.at(-1).selected,rows:s.causalLearning.at(-1).rows,fullPassed:s.causalLearning.at(-1).fullPassed}:null}))};const out=path.join(path.dirname(f),"region-live-status.json");fs.writeFileSync(out+".tmp",JSON.stringify(status,null,2)+"\n");fs.renameSync(out+".tmp",out);};
  function fill(){
   if(b.phase!==phase||stopping){live();return;}
   const candidates=R.parallelTargets(b,b.stages.length).filter(id=>!reserved.has(id));
   candidates.sort((a,z)=>Number(attempted.has(a))-Number(attempted.has(z)));
   for(let i=0;i<pool.length&&scheduled<limit;i++){
    if(active.has(i)||!candidates.length)continue;
    const id=candidates.shift(),s=b.stages.find(x=>x.id===id);reserved.add(id);attempted.add(id);scheduled++;
    console.log("REGION_WORKER_START "+JSON.stringify({phase,worker:i,stage:s.displayId,cohort:b.cohort}));
    const started=Date.now();active.set(i,pool[i].run({id,batch:b,baseCohort:b.cohort,basePhase:b.phase,baseSteps:b.steps,baseStage:R.targetStamp(s,phase)}).then(result=>({i,id,result,ms:Date.now()-started}),error=>({i,id,error,ms:Date.now()-started})));
   }
   live();
  }
  fill();
  if(!active.size){R.step(b);save();live();return {summary:R.summary(b),steps:1};}
  while(active.size){
   const x=await Promise.race(active.values());active.delete(x.i);reserved.delete(x.id);completed++;
   if(x.error)throw x.error;
   const m=R.mergeCompleted(b,x.result);b=m.batch;save();
   const s=b.stages.find(y=>y.id===x.id);
   console.log("REGION_WORKER_DONE "+JSON.stringify({phase,worker:x.i,stage:s.displayId,elapsedMs:x.ms,accepted:m.accepted,flags:s.lastFlags,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed}));
   fill();
  }
  return {summary:R.summary(b),steps:completed};
 }
 return {step,close:()=>{process.off("SIGTERM",stop);process.off("SIGINT",stop);return Promise.all(pool.map(x=>x.close()));}};
}
module.exports={create};
