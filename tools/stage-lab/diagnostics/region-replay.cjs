"use strict";
// Independent diagnostics only. Never modifies a batch or authorizes a release.
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const fs=require("node:fs");
const batch=JSON.parse(fs.readFileSync(process.argv[2]||require.resolve("../region-batches/region-1-seed-50.json")));
if(isMainThread){
 const workers=Number(process.argv[3]||3);
 if(!Number.isInteger(workers)||workers<1||workers>24)throw Error("invalid worker count");
 const queue=batch.stages.map(s=>s.id);
 const started=performance.now();
 let ticks=0,completed=0;
 for(let i=0;i<workers;i++){
  const w=new Worker(__filename,{argv:process.argv.slice(2),workerData:i});
  function next(){
   if(queue.length)w.postMessage(queue.shift());
   else w.postMessage(null);
  }
  w.on("message",row=>{
   console.log(JSON.stringify(row));
   if(row.error)process.exitCode=1;
   ticks+=row.ticks||0;
   if(row.done){
    if(++completed===batch.stages.length){
     const ms=performance.now()-started;
     console.log(JSON.stringify({completed,workers,ticks,ms,ticksPerSecond:ticks*1000/ms}));
    }
    next();
   }
  });
  next();
 }
}else{
 const C=require("../../stage-core.cjs").loadCore(),L=require("../lab-core.cjs"),E=require("../economy.cjs");
 const {replay}=require("./crowd-replay.cjs");
 parentPort.on("message",id=>{
  if(id===null)return parentPort.close();
  const s=batch.stages.find(x=>x.id===id),start=performance.now();
  const meta={worker:workerData,id,display:s.displayId,engine:C.version,cohort:batch.cohort};
  try{
   const d=s.draft??s.labRepairGate?.hold?.candidate??s.seedCandidate??s.repairCandidate?.draft;
   if(!d?.route?.length)throw Error("missing route");
   const built=L.compile(d);
   if(built.unsupported.length)throw Error(built.unsupported.join(","));
   meta.fingerprint=C.fingerprint(built.definition);
   const primary=E.resolve(id,d.progression??{});
   if(E.key(primary.build)!==E.key(d.loadout))throw Error("loadout mismatch");
   const variants=[["primary",primary.state]];
   if(process.argv[4]==="full")variants.push(["minimum",E.resolve(id,{...d.progression,endlessRuns:[]},"boss","save").state]);
   for(const [build,state] of variants){
    const seeds=process.argv[4]==="full"?new Set([state.seed,42,12345,289971689,314159265,987654321].filter(Number.isInteger)):[42];
    for(const seed of seeds)for(const mode of ["real-no-input","fixed-origin","authored"]){
     const t=performance.now(),row=replay(C,L,d,built.definition,state,seed,mode,true);
     parentPort.postMessage({...meta,build,...row,ms:performance.now()-t});
    }
   }
  }catch(e){parentPort.postMessage({...meta,error:e.message});}
  parentPort.postMessage({...meta,done:true,stageMs:performance.now()-start});
 });
}
