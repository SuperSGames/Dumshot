"use strict";
// Bounded early growth triage across independent stages. Shortest clear-path
// failures guide repairs before spending on 23-stage extended paths. A pass
// here is never a complete growth proof.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{Worker}=require("node:worker_threads");
function targets(L,C,b,directory,maxJobs){
 const digest=C.cohortDigest(L,b),revision=L.proofRevision();
 return b.stages.filter(s=>C.localMatches(L,b,s)&&!s.growth?.passed).filter(s=>{
  const out=path.join(directory,s.displayId+".json");
  if(!fs.existsSync(out))return true;
  try{const x=JSON.parse(fs.readFileSync(out,"utf8"));return x.incomplete||x.proofRevision!==revision||x.cohortDigest!==digest||x.displayId!==s.displayId||x.scope!=="diagnostic shortest-path early gate; not full growth or certification"||typeof x.passed!=="boolean";}catch{return true;}
 }).slice(0,maxJobs);
}
async function run({checkpoint,directory,workers=3,maxJobs=6,maxSlices=6}){
 const L=require("./lab-core.cjs"),C=require("./region-certification.cjs"),b=JSON.parse(fs.readFileSync(checkpoint,"utf8"));
 for(const [v,max] of [[workers,24],[maxJobs,24],[maxSlices,1000]])assert(Number.isInteger(v)&&v>=1&&v<=max,"invalid bounds");
 assert(b.stages.every(s=>C.localMatches(L,b,s)),"complete current local cohort required");
 fs.mkdirSync(directory,{recursive:true});const todo=targets(L,C,b,directory,maxJobs),results=[],started=performance.now();
 const workerCode='const {parentPort,workerData}=require("node:worker_threads");try{const r=require(workerData.module).probe(workerData.args);parentPort.postMessage({id:r.displayId,passed:r.passed,incomplete:r.incomplete,flags:r.flags,elapsedMs:r.elapsedMs});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}';
 let index=0;
 async function drain(){
  while(index<todo.length){const s=todo[index++],output=path.join(directory,s.displayId+".json"),args={checkpoint:path.resolve(checkpoint),displayId:s.displayId,output:path.resolve(output),maxSlices,shortestOnly:true};
   const w=new Worker(workerCode,{eval:true,workerData:{module:require.resolve("./growth-evidence-probe.cjs"),args}});
   try{const r=await new Promise((resolve,reject)=>{w.once("message",resolve);w.once("error",reject);w.once("exit",code=>reject(Error("worker exited "+code)));});if(r.error)throw Error(r.error);results.push(r);console.log(JSON.stringify({result:r}));}finally{await w.terminate();}
  }
 }
 await Promise.all(Array.from({length:Math.min(workers,todo.length)},drain));
 return {scope:"shortest-path diagnostic only",elapsedMs:Math.round(performance.now()-started),results};
}
module.exports={targets,run};
if(require.main===module){const [checkpoint,directory,workers="3",maxJobs="6",maxSlices="6"]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: growth-shortest-cohort.cjs checkpoint scratch-dir [workers] [maxJobs] [maxSlices]");run({checkpoint,directory,workers:Number(workers),maxJobs:Number(maxJobs),maxSlices:Number(maxSlices)}).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});}
