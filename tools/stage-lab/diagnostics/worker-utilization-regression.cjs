"use strict";
// Diagnostic-only regression for live worker busy time; no combat or repo writes.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const root=path.resolve(process.env.DUMSHOT_REPO??process.argv[2]??process.cwd());
const {create}=require(path.join(root,"tools/stage-lab/region-parallel.cjs"));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-live-utilization-"));
const file=path.join(dir,"region-1-seed-50.json"),status=()=>JSON.parse(fs.readFileSync(path.join(dir,"region-live-status.json")));
const stages=["1-1","1-2"].map(id=>({id,displayId:id,attempts:0,history:[],lastFlags:[]}));
fs.writeFileSync(file,JSON.stringify({region:1,mapSeed:50,phase:"RECHECK",stages,cohort:0,steps:0,auditRevision:"test"}));
const runner={
 upgradeAudit:()=>false,certified:()=>false,
 summary:b=>({phase:b.phase,counts:{total:b.stages.length}}),
 parallelTargets:b=>b.stages.filter(s=>!s.local?.passed).map(s=>s.id),
 targetStamp:s=>JSON.stringify(s),
 mergeCompleted(b,r){const i=b.stages.findIndex(s=>s.id===r.id);assert(i>=0);b.stages[i]=r.batch.stages[0];b.steps++;return {accepted:true,batch:b};}
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pool=create(2,{directory:dir,runner,slotFactory:()=>({
 async run(m){const stage=structuredClone(m.batch.stages.find(s=>s.id===m.id));await sleep(stage.id==="1-1"?6000:750);stage.local={passed:true};return {id:m.id,batch:{stages:[stage]}};},close:async()=>{}
})});
(async()=>{
 const job=pool.step(1,50,2);let mid,end;
 try{
  await sleep(5200);
  mid=status();await job;end=status();
  console.log(JSON.stringify({mid:{jobs:mid.jobs,busy:mid.workerBusyMs,utilization:mid.workerUtilization,finished:mid.finished,at:mid.updatedAt},end:{jobs:end.jobs,busy:end.workerBusyMs,utilization:end.workerUtilization,finished:end.finished,at:end.updatedAt}}));
  assert.equal(mid.jobs.length,1,"long job must still be running at 5-second heartbeat");
  assert.equal(mid.finished,1,"short job must already be complete");
  const {worker,started}=mid.jobs[0],elapsed=Date.parse(mid.updatedAt)-started;
  assert(mid.workerBusyMs[worker]>=elapsed-50,"in-flight elapsed busy time is missing");
  assert(mid.workerUtilization>.5&&mid.workerUtilization<.7,"live utilization must include long job and completed short job");
  assert.equal(end.finished,2);assert.equal(end.jobs.length,0);
  assert(end.workerUtilization>.5&&end.workerUtilization<.7,"total utilization invalid after completion");
  console.log("Live mixed completed/in-flight worker utilization regression passed");
 }finally{await job.catch(()=>{});await pool.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
