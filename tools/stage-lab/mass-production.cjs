"use strict";
// Autonomous pre-production. Draft and combat screens are not region
// certifications; only the existing certified regional pipeline may publish.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {Worker,isMainThread,parentPort}=require("node:worker_threads");
const hash=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex"),cp=structuredClone;
const {designRegion}=require("./region-design.cjs"),{repairSettings}=require("./region-batch.cjs");
const revision="mass-production-v2";
let terrainCore;
function plan(L,{seed=50,startRegion=1,count=500,policy=L.growthCatalog().policy}={}){
 assert(Number.isInteger(count)&&count>=1&&count<=2500);assert(Number.isInteger(startRegion)&&startRegion>=1);
 const entries=[],regions=[];
 for(let region=startRegion;entries.length<count;region++){
  assert(region<=100,"atlas limit");const p=L.regionPlan(region,seed),blue=designRegion(p,region,seed,policy);
  regions.push({region,count:p.length,entry:blue.entry});
  entries.push(...blue.entries.map(e=>({...e,region})));
 }
 assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
 return {revision,seed,startRegion,count,actual:entries.length,nextRegion:regions.at(-1).region+1,regions,policy,entries};
}
function preflight(L,d){
 const c=L.compile(d),flags=[...(c.unsupported??[])];if(flags.length)return {passed:false,flags:["INVALID_LAYOUT",...flags]};
 const t=L.terrainQuality(d.id,d.duration,(terrainCore??=require("../stage-core.cjs").loadCore()).background.forDraft(d)),s=L.spawnQuality(c.definition),n=L.densityQuality(d,c.definition),composition=L.requiredComposition(d,c.definition);
 flags.push(...(t.passed?[]:t.flags),...(s.passed?[]:["SPAWN_GEOMETRY",...s.flags??[]]),...(n.passed?[]:n.flags),...composition);
 return {passed:!flags.length,flags:[...new Set(flags)]};
}
function compact(r){return {passed:!!r.passed,flags:r.flags??[],fingerprint:r.baseline?.fingerprint??null,portfolioDeferred:!!r.portfolioDeferred,experience:r.basic?.rhythm?.experience??null};}
function runOne(L,{entry,previous,phase,others=[],knownSignatures=[]}){
 let settings=cp(previous?.settings??entry.settings),draft=previous?.draft??null,attempt=(previous?.attempt??0)+1,action="DESIGN";
 if(phase==="design"||previous?.state==="REPAIR"||!draft){
  if(previous?.flags?.length){const r=repairSettings(settings,previous.flags,attempt);settings=r.settings;action=r.action;}
  draft=L.draftCandidate(settings);
 }
 const structural=preflight(L,draft),signature=structural.passed?hash(L.signature(draft)):null;
 const dup=signature&&knownSignatures.includes(signature);
 if(!structural.passed||dup)return {id:entry.id,displayId:entry.displayId,region:entry.region,settings,draft,signature,attempt,action,state:"REPAIR",flags:dup?["DUPLICATE"]:structural.flags,proof:null};
 if(phase==="design")return {id:entry.id,displayId:entry.displayId,region:entry.region,settings,draft,signature,attempt,action,state:"PREFLIGHT",flags:[],proof:null};
 let r=L.screenCandidate(draft,others);
 // Existing automatic route repair first, but don't spend 500 deep searches
 // on the first pass. A later repair wave may opt into the full solver.
 if(!r.passed&&previous?.state==="REPAIR"&&L.repairLocalRoute&&attempt%3===0){
  const q=L.repairLocalRoute(draft,others,r);if(q?.report?.passed){draft=q.draft;r=q.report;action="VERIFIED_ROUTE_REPAIR";}
 }
 return {id:entry.id,displayId:entry.displayId,region:entry.region,settings,draft,signature:hash(L.signature(draft)),attempt,action,state:r.passed?"LOCAL_SCREEN":"REPAIR",flags:r.flags??[],proof:compact(r)};
}
function atomic(file,value){const tmp=file+".tmp-"+process.pid;fs.writeFileSync(tmp,JSON.stringify(value)+"\n");fs.renameSync(tmp,file);}
function summary(manifest,rows){
 const counts={planned:manifest.actual,preflight:0,local:0,repair:0,pending:0,certified:0},failures={},actions={};let attempts=0;
 for(const e of manifest.entries){const r=rows.get(e.id);if(!r){counts.pending++;continue;}attempts+=r.attempt??0;actions[r.action]=(actions[r.action]??0)+1;
  if(r.state==="PREFLIGHT"||r.state==="WAIT_GROWTH")counts.preflight++;else if(r.state==="LOCAL_SCREEN"){counts.preflight++;counts.local++;}else{counts.repair++;for(const f of r.flags)failures[f]=(failures[f]??0)+1;}}
 return {scope:"draft production; local screens only, no growth/strict/curve certification or deployment",counts,attempts,actions,failures:Object.fromEntries(Object.entries(failures).sort((a,b)=>b[1]-a[1])),nextRegion:manifest.nextRegion,aiCalls:0};
}
function load(directory,manifest){
 const rows=new Map();for(const e of manifest.entries){const f=path.join(directory,"stages",e.displayId+".json");if(fs.existsSync(f)){const r=JSON.parse(fs.readFileSync(f,"utf8"));assert.equal(r.id,e.id);rows.set(e.id,r);}}
 return rows;
}
function reconcile(manifest,rows,save){
 const signatures=new Map();
 for(const e of manifest.entries){const r=rows.get(e.id);if(!r||!["PREFLIGHT","LOCAL_SCREEN"].includes(r.state))continue;
  const other=signatures.get(r.signature);
  if(other){r.state="REPAIR";r.flags=["DUPLICATE"];r.proof=null;r.duplicateOf=other;save(r);}else signatures.set(r.signature,r.id);
 }
 return signatures;
}
function workerPool(n){
 const list=Array.from({length:n},()=>new Worker(__filename));let index=0;
 async function wave(tasks,onDone,deadline){
  index=0;await Promise.all(list.map(async w=>{while(index<tasks.length&&performance.now()<deadline){
   const task=tasks[index++],row=await new Promise((resolve,reject)=>{const error=e=>{w.off("message",message);reject(e);},message=r=>{w.off("error",error);resolve(r);};w.once("error",error);w.once("message",message);w.postMessage(task);});
   assert.equal(row.id,task.entry.id,"worker response identity mismatch");onDone(row);
  }}));return index;
 }
 return {wave,close:()=>Promise.all(list.map(w=>w.terminate()))};
}
async function produce({directory,seed=50,startRegion=1,count=500,workers=7,phase="design",rounds=3,maxMs=180000,maxJobs=Infinity}){
 assert(Number.isInteger(workers)&&workers>=1&&workers<=12);assert(["design","local"].includes(phase));assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=100);assert(maxMs>0);
 const L=require("./lab-core.cjs"),manifest=plan(L,{seed,startRegion,count}),identity={engine:L.proofRevision(),generator:hash(fs.readFileSync(__filename,"utf8")),plan:hash(manifest)};
 fs.mkdirSync(path.join(directory,"stages"),{recursive:true});const mf=path.join(directory,"manifest.json");
 if(fs.existsSync(mf))assert.deepEqual(JSON.parse(fs.readFileSync(mf,"utf8")).identity,identity,"production code/plan changed; new directory required");
 else atomic(mf,{identity,manifest});
 const lock=path.join(directory,"RUN.lock"),fd=fs.openSync(lock,"wx");fs.closeSync(fd);
 const rows=load(directory,manifest),save=r=>{rows.set(r.id,r);atomic(path.join(directory,"stages",r.displayId+".json"),r);};
 const t=performance.now(),deadline=t+maxMs,pool=workerPool(workers);let jobs=0;
 try{
  for(let round=0;round<rounds&&jobs<maxJobs&&performance.now()<deadline;round++){
   const seen=reconcile(manifest,rows,save);
   const eligible=manifest.entries.filter(e=>{const r=rows.get(e.id);return !r||r.state==="REPAIR"||(phase==="local"&&r.state==="PREFLIGHT");});
   // Breadth-first across regions and attempts; never wait for a hard stage.
   eligible.sort((a,b)=>(rows.get(a.id)?.attempt??0)-(rows.get(b.id)?.attempt??0)||a.region-b.region||a.displayId.localeCompare(b.displayId,undefined,{numeric:true}));
   if(!eligible.length)break;
   const tasks=eligible.slice(0,maxJobs-jobs).map(entry=>{
    const previous=rows.get(entry.id);
    const others=phase==="local"?manifest.entries.filter(e=>e.region===entry.region&&e.id!==entry.id).map(e=>rows.get(e.id)).filter(r=>r&&["PREFLIGHT","LOCAL_SCREEN"].includes(r.state)).map(r=>r.draft):[];
    return {entry,previous,phase,others,knownSignatures:[...seen].filter(([,id])=>id!==entry.id).map(([s])=>s)};
   });
   const completed=await pool.wave(tasks,row=>{save(row);jobs++;if(jobs%50===0)console.log(JSON.stringify({jobs,elapsedMs:Math.round(performance.now()-t),...summary(manifest,rows).counts}));},deadline);
   reconcile(manifest,rows,save);const status={round:round+1,jobs,elapsedMs:Math.round(performance.now()-t),...summary(manifest,rows)};atomic(path.join(directory,"status.json"),status);console.log(JSON.stringify(status));if(completed<tasks.length)break;
  }
  const result={jobs,elapsedMs:Math.round(performance.now()-t),...summary(manifest,rows)};atomic(path.join(directory,"status.json"),result);return result;
 }finally{await pool.close();fs.unlinkSync(lock);}
}
// Hand off complete regions only. Import no uncertified local flags as
// proof; the normal regional gate must independently verify the cohort.
function handoff(L,R,manifest,rows,region,{previous=[],older=[],attempts=100}={}){
 const b=R.init({region,mapSeed:manifest.seed,policy:manifest.policy,previous,older,attempts});
 for(const s of b.stages){const r=rows.get(s.id);assert(r?.state==="LOCAL_SCREEN","all local screens required");s.draft=cp(r.draft);s.settings=cp(r.settings);s.phase="RECHECK";s.local=null;}
 b.phase="RECHECK";b.recheckPending=b.stages.map(s=>s.id);return b;
}
module.exports={plan,preflight,runOne,summary,reconcile,produce,handoff};
if(!isMainThread&&require.main===module){const L=require("./lab-core.cjs");parentPort.on("message",task=>{try{parentPort.postMessage(runOne(L,task));}catch(e){const p=task.previous;parentPort.postMessage({id:task.entry.id,displayId:task.entry.displayId,region:task.entry.region,settings:p?.settings??task.entry.settings,draft:p?.draft??null,attempt:(p?.attempt??0)+1,action:"EXCEPTION",state:/uncertified stage|prior boss missing|missing certified stage/.test(e.message)?"WAIT_GROWTH":"REPAIR",flags:[/uncertified stage|prior boss missing|missing certified stage/.test(e.message)?"GROWTH_PATH_UNPROVEN":"WORKER_EXCEPTION"],error:String(e.message).slice(0,200),proof:null});}});}
if(isMainThread&&require.main===module){const [directory,phase="design",count="500",workers="7",rounds="3",maxMs="180000",maxJobs="100000",startRegion="1",seed="50"]=process.argv.slice(2);if(!directory)throw Error("usage: mass-production.cjs directory [design|local] [count] [workers] [rounds] [maxMs] [maxJobs] [startRegion] [seed]");produce({directory,phase,count:+count,workers:+workers,rounds:+rounds,maxMs:+maxMs,maxJobs:+maxJobs,startRegion:+startRegion,seed:+seed}).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});}
