"use strict";
// Workers never write checkpoints. The coordinator merges results from one
// immutable cohort, and runs shared dependency/diversity checks centrally.
const fs=require("node:fs"),path=require("node:path"),{Worker}=require("node:worker_threads");
const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
const gate=require("./lab-repair-gate.cjs");
const makeQueue=require("./work-queue.cjs").create;
const workerSource=`const {parentPort,workerData}=require("node:worker_threads");
try{const R=require(workerData.module).factory(require(workerData.core));parentPort.on("message",m=>{try{const b=m.batch;R.step(b,{targetId:m.id,deferGrowth:true,repairVariant:m.variant??0,candidateOnly:!!m.candidateOnly,candidateDraft:m.candidateDraft??null});// Only regional dependency checks can replace an entire batch.
const batch=m.basePhase==="BUILD"||m.basePhase==="RECHECK"
 ?{auditRevision:b.auditRevision,productionRevision:b.productionRevision,stages:b.stages.filter(s=>s.id===m.id)}
 :b;
parentPort.postMessage({id:m.id,batch,baseCohort:m.baseCohort,basePhase:m.basePhase,baseSteps:m.baseSteps,baseStage:m.baseStage});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}`;
function slot(){
 const w=new Worker(workerSource,{eval:true,workerData:{module:require.resolve("./region-batch.cjs"),core:require.resolve("./lab-core.cjs")}});let failure=null,pending=null;
 w.on("message",m=>{if(!pending){if(m.error)failure=Error(m.error);return;}const p=pending;pending=null;m.error?p.reject(Error(m.error)):p.resolve(m);});
 w.on("error",e=>{failure=e;if(pending){pending.reject(e);pending=null;}});
 w.on("exit",code=>{failure=Error("regional worker exited "+code);if(pending){pending.reject(failure);pending=null;}});
 return {run(m){if(failure)return Promise.reject(failure);return new Promise((resolve,reject)=>{pending={resolve,reject};w.postMessage(m);});},close:()=>w.terminate(),terminate:()=>w.terminate()};
}
function create(workers=5){
 if(!Number.isInteger(workers)||workers<1||workers>24)throw Error("workers 1..24");
 const COMBAT_TIMEOUT_MS=60000;
 const startedAt=Date.now(),jobs=new Map(),timings=new Map(),errors=[];
 const engine=require("../stage-core.cjs").loadCore().version;
 const policy=[require("./causal-learning.cjs").REVISION,require("./adaptive-review.cjs").POLICY].join(" / ");
 let finished=0;
 let pool=Array.from({length:workers},slot);let stopping=false;const stop=()=>{stopping=true;};process.on("SIGTERM",stop);process.on("SIGINT",stop);
 async function step(region,mapSeed,remaining=workers){
  const f=path.join(__dirname,"region-batches","region-"+region+"-seed-"+mapSeed+".json");
  let b=JSON.parse(fs.readFileSync(f,"utf8"));R.upgradeAudit(b);
  const phase=b.phase,active=new Map(),reserved=new Set(),attempted=new Set(),work=makeQueue(),candidateWaves=new Map(),limit=remaining;let completed=0,scheduled=0;
  const save=()=>{fs.writeFileSync(f+".tmp",JSON.stringify(b,null,2)+"\n");fs.renameSync(f+".tmp",f);};
  const live=()=>{
   const now=Date.now(),pending=new Set(b.recheckPending??[]);
   const status={region,mapSeed,engine,policy,commit:process.env.LAB_COMMIT??process.env.GITHUB_SHA,
    startedAt,checkpointAt:fs.statSync(f).mtimeMs,finished,errors,jobs:[...jobs.values()],
    rate:finished*60000/Math.max(1,now-startedAt),runId:process.env.GITHUB_RUN_ID??null,updatedAt:new Date().toISOString(),phase:b.phase,cohort:b.cohort,steps:b.steps,workers,active:[...reserved].map(id=>b.stages.find(s=>s.id===id)?.displayId),auditRevision:b.auditRevision,blocker:b.blocker,counts:R.summary(b).counts,recheckPending:(b.recheckPending??[]).map(id=>b.stages.find(s=>s.id===id)?.displayId??id),stages:b.stages.map(s=>({id:s.displayId,timing:timings.get(s.id),pending:pending.has(s.id),attempts:s.attempts,totalAttempts:s.totalAttempts??0,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed,flags:s.lastFlags,escalation:s.labAdaptive?.escalation,labRepairGate:gate.summary(s),labAdaptive:s.labAdaptive?{revision:s.labAdaptive.revision,last:s.labAdaptive.last,stats:s.labAdaptive.stats}:null,repair:s.history?.at(-1)?.action,learning:s.causalLearning?.at(-1)?{family:s.causalLearning.at(-1).family,context:s.causalLearning.at(-1).context,selected:s.causalLearning.at(-1).selected,rows:s.causalLearning.at(-1).rows,fullPassed:s.causalLearning.at(-1).fullPassed}:null}))};status.counts.local=status.stages.filter(s=>s.local&&!s.pending).length;
   const out=process.env.LAB_LIVE_PATH||path.join(path.dirname(f),"region-live-status.json");
   fs.writeFileSync(out+".tmp",JSON.stringify(status)+"\n");fs.renameSync(out+".tmp",out);
  };
  function fill(){
   if(b.phase!==phase||stopping){live();return;}
   const allow=process.env.LAB_TARGET_IDS?new Set(process.env.LAB_TARGET_IDS.split(",").filter(Boolean)):null;
   for(const id of R.parallelTargets(b,b.stages.length).filter(id=>!reserved.has(id)&&(!allow||allow.has(id)))){const s=b.stages.find(x=>x.id===id),kind=gate.blocked(s)?"repair":"stage";const variants=phase==="BUILD"?[0,1,2]:[s?.attempts??0];for(const variant of variants)work.push({id,kind,variant});}
   const units=work.take(pool.length),candidates=units.map(x=>x.targetId??x.id);
   if(phase==="BUILD"){for(const id of new Set(candidates)){const n=candidates.filter(x=>x===id).length;if(n>1)candidateWaves.set(id,{expected:n,results:[]});}}
   for(let i=0;i<pool.length&&scheduled<limit;i++){
    if(active.has(i)||!candidates.length)continue;
    const id=candidates.shift(),unit=units.find(x=>(x.targetId??x.id)===id&&!x._claimed);if(!unit)continue;unit._claimed=true;const s=b.stages.find(x=>x.id===id);reserved.add(id);attempted.add(id);scheduled++;
    console.log("REGION_WORKER_START "+JSON.stringify({phase,worker:i,stage:s.displayId,cohort:b.cohort}));
    const started=Date.now();
    jobs.set(i,{worker:i,stage:s.displayId,task:gate.blocked(s)?"LAB_REVIEW":phase,started});
    const payload={id,variant:unit.variant,batch:b,baseCohort:b.cohort,basePhase:b.phase,baseSteps:b.steps,baseStage:R.targetStamp(s,phase),candidateOnly:phase==="BUILD"&&candidateWaves.has(id)};
    const run=pool[i].run(payload);const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Object.assign(Error("job exceeded 30s"),{timeout:true})),30000));
    active.set(i,Promise.race([run,timeout]).then(result=>({i,id,result,ms:Date.now()-started}),async error=>{if(error.timeout){await pool[i].close();pool[i]=slot();}return {i,id,error,unit,ms:Date.now()-started};}));
   }
   live();
  }
  fill();
  const timer=setInterval(live,15000);
  try{
  if(!active.size){if(process.env.LAB_RECHECK_ONLY==="1"||process.env.LAB_REPAIR_ONLY==="1"){save();live();return {summary:R.summary(b),steps:0};}R.step(b);save();live();return {summary:R.summary(b),steps:1};}
   while(active.size){
   let x=await Promise.race(active.values());active.delete(x.i);
   jobs.delete(x.i);
   const wave=candidateWaves.get(x.id);
   if(wave){wave.results.push(x);if(wave.results.length<wave.expected){live();continue;}candidateWaves.delete(x.id);const score=y=>{if(y.error)return -1e9;const s=y.result?.batch?.stages?.find(z=>z.id===x.id);return (s?.candidatePreview?100000:0)-(s?.lastFlags?.length??0)*100-(y.ms/1000);};x=wave.results.slice().sort((a,z)=>score(z)-score(a))[0];
    const preview=x.result?.batch?.stages?.find(z=>z.id===x.id)?.candidatePreview;
    if(preview){const s=b.stages.find(z=>z.id===x.id),started=Date.now();jobs.set(x.i,{worker:x.i,stage:s.displayId,task:"combat-verify",started,timeoutMs:COMBAT_TIMEOUT_MS});const payload={id:x.id,variant:0,batch:b,baseCohort:b.cohort,basePhase:b.phase,baseSteps:b.steps,baseStage:R.targetStamp(s,phase),candidateOnly:false,candidateDraft:preview.draft};const run=pool[x.i].run(payload),timeout=new Promise((_,reject)=>setTimeout(()=>reject(Object.assign(Error("combat verify exceeded bounded 60s"),{timeout:true})),COMBAT_TIMEOUT_MS));active.set(x.i,Promise.race([run,timeout]).then(result=>({i:x.i,id:x.id,result,ms:Date.now()-started}),async error=>{if(error.timeout){await pool[x.i].close();pool[x.i]=slot();}return {i:x.i,id:x.id,error,unit:{variant:0,retry:0,candidateDraft:preview.draft},ms:Date.now()-started};}));live();continue;}
    reserved.delete(x.id);completed++;}
   else{reserved.delete(x.id);completed++;}
   if(x.error){
    // Drain healthy slots and preserve their work before reporting a failed wave.
    if(x.error.timeout){if(x.unit?.candidateDraft){const held=b.stages.find(s=>s.id===x.id);if(held)held.repairCandidate={draft:x.unit.candidateDraft,round:held.activeRepairRound??0,timeout:true};}work.push({id:x.id,kind:phase==="BUILD"?"repair":"stage",variant:x.unit?.variant??0,retry:(x.unit?.retry??0)+1});reserved.delete(x.id);save();live();fill();continue;}
    errors.push({worker:x.i,id:x.id,error:x.error.message});
    live();continue;
   }
   const timing=timings.get(x.id)??{checks:0,totalMs:0};
   timing.checks++;timing.totalMs+=x.ms;timing.lastMs=x.ms;timings.set(x.id,timing);
   finished++;
   const m=R.mergeCompleted(b,x.result);b=m.batch;save();
   const s=b.stages.find(y=>y.id===x.id);
   console.log("REGION_WORKER_DONE "+JSON.stringify({phase,worker:x.i,stage:s.displayId,elapsedMs:x.ms,accepted:m.accepted,flags:s.lastFlags,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed}));
   if(errors.length)live();else fill();
  }
  if(errors.length)throw Error(JSON.stringify(errors));
  return {summary:R.summary(b),steps:completed};
  }finally{clearInterval(timer);}
 }
 return {step,close:()=>{process.off("SIGTERM",stop);process.off("SIGINT",stop);return Promise.all(pool.map(x=>x.close()));}};
}
module.exports={create};
