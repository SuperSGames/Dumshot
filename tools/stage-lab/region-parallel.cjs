"use strict";
// Workers never write checkpoints. The coordinator merges results from one
// immutable cohort, and runs shared dependency/diversity checks centrally.
const fs=require("node:fs"),path=require("node:path"),{Worker}=require("node:worker_threads");
const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
const gate=require("./lab-repair-gate.cjs");
const makeQueue=require("./work-queue.cjs").create;
const workerSource=`const {parentPort,workerData}=require("node:worker_threads");
try{const R=require(workerData.module).factory(require(workerData.core));let progress;parentPort.on("message",m=>{try{const b=m.batch;const slice=require(workerData.slice);if(!m.resumeReplay)progress={};slice.begin(m.rows,12000,progress);let error;try{R.step(b,{targetId:m.id,deferGrowth:m.basicOnly,deferCrossStageRepair:true,repairVariant:m.variant??0,candidateOnly:!!m.candidateOnly,choice:m.choice});}catch(e){error=e;}if(slice.end()){parentPort.postMessage({rows:m.rows,replayPending:!!progress.iterator});return;}if(error)throw error;// Only regional dependency checks can replace an entire batch.
const batch=m.basePhase==="BUILD"||m.basePhase==="RECHECK"
 ?{auditRevision:b.auditRevision,productionRevision:b.productionRevision,stages:b.stages.filter(s=>s.id===m.id)}
 :b;
parentPort.postMessage({evidence:m.candidateOnly?m.rows:undefined,id:m.id,batch,baseCohort:m.baseCohort,basePhase:m.basePhase,baseSteps:m.baseSteps,baseStage:m.baseStage});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}`;
function slot(){
 const w=new Worker(workerSource,{eval:true,workerData:{slice:require.resolve("../combat-slice.cjs"),module:require.resolve("./region-batch.cjs"),core:require.resolve("./lab-core.cjs")}});let failure=null,pending=null;
 w.on("message",m=>{if(!pending){if(m.error)failure=Error(m.error);return;}const p=pending;pending=null;m.error?p.reject(Error(m.error)):p.resolve(m);});
 w.on("error",e=>{failure=e;if(pending){pending.reject(e);pending=null;}});
 w.on("exit",code=>{failure=Error("regional worker exited "+code);if(pending){pending.reject(failure);pending=null;}});
 return {run(m){if(failure)return Promise.reject(failure);return new Promise((resolve,reject)=>{pending={resolve,reject};w.postMessage(m);});},close:()=>w.terminate(),terminate:()=>w.terminate()};
}
function create(workers=5,{directory=path.join(__dirname,"region-batches"),basicOnly=false}={}){
 if(!Number.isInteger(workers)||workers<1||workers>24)throw Error("workers 1..24");

 const startedAt=Date.now(),jobs=new Map(),timings=new Map(),errors=[];
 const engine=require("../stage-core.cjs").loadCore().version;
 const policy=[require("./candidate-policy.cjs").revision,require("./causal-learning.cjs").REVISION,require("./adaptive-review.cjs").POLICY].join(" / ");
 let finished=0,newLocalPasses=0;
 let pool=Array.from({length:workers},slot);let stopping=false;const stop=()=>{stopping=true;};process.on("SIGTERM",stop);process.on("SIGINT",stop);
 async function step(region,mapSeed,remaining=workers,repairIds=null){
  const f=path.join(directory,"region-"+region+"-seed-"+mapSeed+".json");
  let source=fs.readFileSync(f,"utf8");
  let b=JSON.parse(source);
  R.upgradeAudit(b);
  const boundary={phase:b.phase,blocker:b.blocker};
  if(repairIds){
   if(!["BUILD","RECHECK"].includes(b.phase))throw Error("not in local repair phase");
   for(const id of repairIds){
    const s=b.stages.find(x=>x.id===id);
    if(!s||s.local?.passed||gate.blocked(s)||!s.lastFlags?.length||s.attempts>=b.budget)throw Error("ineligible repair "+id);
   }
   b.phase="BUILD";
  }
  const phase=b.phase,reserved=new Set(),work=makeQueue();
  let completed=0;
  const save=()=>{
   if(fs.readFileSync(f,"utf8")!==source)throw Error("checkpoint changed externally");
   const output=repairIds?{...b,...boundary}:b;
   if(repairIds&&output.recheckPending)output.recheckPending=output.recheckPending.filter(id=>!output.stages.find(s=>s.id===id)?.local?.passed);
   source=JSON.stringify(output,null,2)+"\n";
   fs.writeFileSync(f+".tmp",source);fs.renameSync(f+".tmp",f);
  };
  const previews=[];
  const live=()=>{
   const now=Date.now(),pending=new Set(b.recheckPending??[]);
   const status={region,mapSeed,engine,policy,previews,queued:work.size,commit:process.env.LAB_COMMIT??process.env.GITHUB_SHA,
    startedAt,checkpointAt:fs.statSync(f).mtimeMs,finished,errors,jobs:[...jobs.values()],
    rate:finished*60000/Math.max(1,now-startedAt),newLocalPasses,localPassesPerHour:newLocalPasses*3600000/Math.max(1,now-startedAt),certifiedStages:R.certified(b)?b.stages.length:0,runId:process.env.GITHUB_RUN_ID??null,updatedAt:new Date().toISOString(),phase:b.phase,cohort:b.cohort,steps:b.steps,workers,active:[...reserved].map(id=>b.stages.find(s=>s.id===id)?.displayId),auditRevision:b.auditRevision,blocker:b.blocker,counts:R.summary(b).counts,recheckPending:(b.recheckPending??[]).map(id=>b.stages.find(s=>s.id===id)?.displayId??id),stages:b.stages.map(s=>({id:s.displayId,timing:timings.get(s.id),pending:pending.has(s.id),choice:s.lastChoice,repairStats:s.repairStats,attempts:s.attempts,totalAttempts:s.totalAttempts??0,local:!!s.local?.passed,growth:!!s.growth?.passed,strict:!!s.strict?.passed,flags:s.lastFlags,escalation:s.labAdaptive?.escalation,labRepairGate:gate.summary(s),labAdaptive:s.labAdaptive?{revision:s.labAdaptive.revision,last:s.labAdaptive.last,stats:s.labAdaptive.stats}:null,repair:s.history?.at(-1)?.action,learning:s.causalLearning?.at(-1)?{family:s.causalLearning.at(-1).family,context:s.causalLearning.at(-1).context,selected:s.causalLearning.at(-1).selected,rows:s.causalLearning.at(-1).rows,fullPassed:s.causalLearning.at(-1).fullPassed}:null}))};status.counts.local=status.stages.filter(s=>s.local&&!s.pending).length;
   const out=process.env.LAB_LIVE_PATH||path.join(path.dirname(f),"region-live-status.json");
   fs.writeFileSync(out+".tmp",JSON.stringify(status)+"\n");fs.renameSync(out+".tmp",out);
  };
  const allowed=repairIds;
  const targets=repairIds??(process.env.LAB_RECHECK_ONLY==='1'?(b.recheckPending??[]):R.parallelTargets(b,b.stages.length,{basicOnly})).filter(id=>!allowed||allowed.includes(id)).slice(0,remaining);
  if(!targets.length){
   if(!allowed&&!process.env.LAB_RECHECK_ONLY&&!stopping){R.step(b);save();completed++;}
   live();return {summary:R.summary(b),steps:completed};
  }
  const waves=new Map();
  for(const id of new Set(targets)){
   const s=b.stages.find(x=>x.id===id);
   reserved.add(id);
   const base={id,batch:b,basicOnly,basePhase:phase,baseStage:R.targetStamp(s,phase),baseCohort:b.cohort,baseSteps:b.steps};
   if(phase==="BUILD"&&!gate.blocked(s)){
    waves.set(id,[]);
    for(const variant of [0,1,2])work.push({...base,kind:"repair-candidate",variant,candidateOnly:true});
   }else work.push({...base,kind:phase});
  }
  const snapshot=structuredClone(b);
  const lessons=new Map();
  const failures=[];
  function settlePreview(unit,stage,result){
   const {id,variant}=unit,wave=waves.get(id);
   const preview=result?.batch.stages[0].candidatePreview;
   wave.push({result,variant,preview});
   previews.push({stage,variant,margin:preview?.margin,fit:preview?.design?.fit?.score,
    flags:preview?.design?.observed?.flags??result?.batch.stages[0].lastFlags??["WORKER_FAILED"],trial:preview?.revisionTrial});
   if(wave.length<3)return null;
   waves.delete(id);
   lessons.delete(id);
   const best=require("./candidate-policy.cjs").choose(wave.map(row=>row.preview));
   const winner=best?wave.find(row=>row.preview===best):wave.filter(row=>row.result).sort((a,z)=>a.variant-z.variant)[0];
   if(!winner){
    failures.push({stage,kind:"repair-candidate",error:"all three candidate jobs failed"});
    return null;
   }
   if(!winner.preview)return winner.result;
   previews.find(row=>row.stage===stage&&row.variant===winner.variant).selected=true;
   work.push({...unit,kind:"combat-verify",candidateOnly:false,variant:winner.variant,
    choice:winner.preview,rows:winner.result.evidence??{},resumeReplay:false,retry:0});
   return null;
  }
  async function drain(i){
   // A suspended battle still owns its engine state and RNG on this worker.
   let resume;
   while((resume||work.size)&&!stopping){
    const unit=resume??work.take()[0];resume=null;
    const {id,kind,variant}=unit;
    // Freeze lessons at the first variant so retries and slices stay deterministic.
    if(unit.candidateOnly&&!lessons.has(id)){
     lessons.set(id,{
      designPriors:[...require("./design-priors.cjs").learned(b.stages),...(snapshot.designPriors??[])],
      trialOutcomes:require("./candidate-policy.cjs").trialOutcomes(b.stages)
     });
    }
    const input=unit.candidateOnly?{...snapshot,...lessons.get(id)}:snapshot;
    const stage=snapshot.stages.find(x=>x.id===id).displayId;
    const started=Date.now();
    jobs.set(i,{worker:i,stage,task:kind,variant,started});
    let timer,result;
    try{
     result=await Promise.race([pool[i].run({...unit,batch:input,rows:unit.rows??{}}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("30s timeout")),30000);})]);
    }catch(error){
     await pool[i].close();pool[i]=slot();
     errors.push({id,kind,error:error.message});
     if(!unit.retry)work.push({...unit,resumeReplay:false,retry:1});
     else if(unit.candidateOnly)result=settlePreview(unit,stage,null);
     else failures.push({stage,kind,error:error.message});
     if(!result)continue;
     unit.candidateOnly=false;
    }finally{clearTimeout(timer);jobs.delete(i);}
    const ms=Date.now()-started;
    console.log(JSON.stringify({stage,kind,variant,ms,resume:!!result.rows,replayPending:!!result.replayPending}));
    const timing=timings.get(id)??{jobs:0,totalMs:0,maxMs:0};
    timing.jobs++;timing.totalMs+=ms;timing.maxMs=Math.max(ms,timing.maxMs);
    timings.set(id,timing);
    if(result.rows){
     if(result.replayPending){
      resume={...unit,rows:result.rows,slice:(unit.slice??0)+1,resumeReplay:true,retry:0};
      continue;
     }
     if(Object.keys(result.rows).length>Object.keys(unit.rows??{}).length){
      work.push({...unit,rows:result.rows,slice:(unit.slice??0)+1,resumeReplay:false,retry:0});
      continue;
     }
     if(unit.candidateOnly)result=settlePreview(unit,stage,null);
     else failures.push({stage,kind,error:"no progress"});
     if(!result)continue;
     unit.candidateOnly=false;
    }
    if(unit.candidateOnly){
     result=settlePreview(unit,stage,result);
     if(!result)continue;
    }
    if((phase==="GROWTH"||phase==="STRICT")&&(b.phase!==phase||b.cohort!==result.baseCohort)){
     reserved.delete(id);
     continue;
    }
    const hadLocalPass=b.stages.find(s=>s.id===id)?.local?.passed;
    const merged=R.mergeCompleted(b,result);
    if(!merged.accepted){failures.push({stage,kind,error:"stale"});continue;}
    b=merged.batch;completed++;finished++;reserved.delete(id);
    const local=!!b.stages.find(s=>s.id===id)?.local?.passed;
    if(phase==="BUILD"&&local&&!hadLocalPass)newLocalPasses++;
    timing.lastMs=ms;
    save();live();
    console.log("REGION_WORKER_DONE "+JSON.stringify({stage,local}));
   }
  }
  live();
  const timer=setInterval(live,5000);
  try{
   await Promise.all(pool.map((_,i)=>drain(i)));
   if(failures.length)throw Error(JSON.stringify(failures));
   return {summary:R.summary(b),steps:completed};
  }finally{clearInterval(timer);live();}
 }
 return {step,close:()=>{process.off("SIGTERM",stop);process.off("SIGINT",stop);return Promise.all(pool.map(x=>x.close()));}};
}
module.exports={create};
