"use strict";
// Resumable foreground producer. Ctrl+C stops after the current synchronous check.
const fs=require("node:fs"),path=require("node:path"),{dispatch}=require("./server.cjs");
function run(args=[],api=dispatch,io={log:console.log,save:(name,value)=>{const dir=path.join(__dirname,"region-batches");fs.mkdirSync(dir,{recursive:true});const f=path.join(dir,name),tmp=f+".tmp";fs.writeFileSync(tmp,JSON.stringify(value,null,2)+"\n");fs.renameSync(tmp,f);}},stop=()=>false){
 const opts={from:1,to:100,seed:50,attempts:100,maxSteps:10000,maxBudget:1000};
 for(let i=0;i<args.length;i+=2){const key=args[i].replace(/^--/,"");if(!Object.hasOwn(opts,key)||i+1>=args.length)throw Error("Unknown option: "+args[i]);opts[key]=Number(args[i+1]);}
 for(const [k,v] of Object.entries(opts))if(!Number.isInteger(v)||v<(k==="seed"?0:1))throw Error("Invalid "+k);
 if(opts.from>opts.to||opts.to>100||opts.attempts>opts.maxBudget||opts.maxBudget>1000||opts.seed>2147483647)throw Error("Invalid production bounds");
 let steps=0;
 let previous=[],older=[];
 for(let region=opts.from;region<=opts.to;region++){
  const a={region,mapSeed:opts.seed,previous,older};let q=api("regionbatch",{...a,action:"start",attempts:opts.attempts});
  const report=()=>io.log(JSON.stringify({region,phase:q.phase,counts:q.counts,steps,blocker:q.blocker,latest:q.stages?.filter(s=>s.lastFlags?.length).map(s=>({id:s.displayId,attempts:s.attempts,flags:s.lastFlags,repair:s.lastRepair}))}));
  report();
  while(q.phase!=="COMPLETE"){
   if(stop()||steps>=opts.maxSteps)return {status:"PAUSED",region,steps,counts:q.counts};
   if(q.phase==="BLOCKED"){
    if(q.blocker?.reason!=="CANDIDATE_BUDGET_EXHAUSTED")return {status:"BLOCKED",region,steps,blocker:q.blocker};
    q=q.budget>=opts.maxBudget?api("regionbatch",{...a,action:"recycle"}):api("regionbatch",{...a,action:"extend",more:Math.min(opts.attempts,opts.maxBudget-q.budget)});steps++;report();continue;
   }
   q=api("regionbatch",{...a,action:"step"});steps++;report();
  }
  const bundle=api("regionbatch",{...a,action:"export"});io.save("region-"+region+"-seed-"+opts.seed+"-qualified.json",bundle);older=previous;previous=bundle.stages.map(s=>s.draft);
  if(stop()||steps>=opts.maxSteps)return {status:"PAUSED",region:region+1,steps};
 }
 return {status:"COMPLETE",steps,from:opts.from,to:opts.to};
}
if(require.main===module&&!process.argv.includes("--workers")){try{let stopping=false;process.on("SIGINT",()=>{stopping=true;});process.on("SIGTERM",()=>{stopping=true;});const r=run(process.argv.slice(2),dispatch,undefined,()=>stopping);console.log(JSON.stringify(r));if(r.status==="BLOCKED")process.exitCode=2;}catch(e){console.error(e.stack);process.exitCode=1;}}
async function runParallel(args){
 const opts={from:1,to:1,seed:50,attempts:100,maxSteps:2000,maxBudget:1000,workers:5};
 for(let i=0;i<args.length;i+=2){const k=args[i].replace(/^--/,"");if(!Object.hasOwn(opts,k)||i+1>=args.length)throw Error("Unknown option "+args[i]);opts[k]=Number(args[i+1]);}
 for(const [k,v] of Object.entries(opts))if(!Number.isInteger(v)||v<(k==="seed"?0:1))throw Error("Invalid "+k);
 if(opts.from>opts.to||opts.to>100||opts.attempts>opts.maxBudget||opts.maxBudget>1000||opts.workers>24)throw Error("Invalid bounds");
 const started=Date.now();
 let stopping=false,steps=0,certifiedStages=0;
 const totals=()=>({certifiedStages,certifiedPerHour:certifiedStages*3600000/Math.max(1,Date.now()-started)});process.on("SIGINT",()=>{stopping=true;});process.on("SIGTERM",()=>{stopping=true;});
 let previous=[],older=[];
 const pool=require("./region-parallel.cjs").create(opts.workers);
 try{for(let region=opts.from;region<=opts.to;region++){
  const a={region,mapSeed:opts.seed,previous,older};let q=dispatch("regionbatch",{...a,action:"start",attempts:opts.attempts});
  const alreadyCertified=q.counts.certified===q.counts.total;
  while(q.phase!=="COMPLETE"){
   console.log(JSON.stringify({region,phase:q.phase,counts:q.counts,steps,...totals(),blocker:q.blocker,latest:q.stages.filter(s=>s.lastFlags?.length).map(s=>({id:s.displayId,attempts:s.attempts,flags:s.lastFlags,repair:s.lastRepair}))}));
   if(stopping||steps>=opts.maxSteps)return {status:"PAUSED",region,steps,counts:q.counts,...totals()};
   if(q.phase==="BLOCKED"){if(q.blocker?.reason!=="CANDIDATE_BUDGET_EXHAUSTED")return {status:"BLOCKED",region,steps,blocker:q.blocker,...totals()};q=opts.maxBudget<=q.budget?dispatch("regionbatch",{...a,action:"recycle"}):dispatch("regionbatch",{...a,action:"extend",more:Math.min(opts.attempts,opts.maxBudget-q.budget)});steps++;continue;}
   const next=await pool.step(region,opts.seed,opts.maxSteps-steps);q=next.summary;steps+=next.steps;
  }
  const bundle=dispatch("regionbatch",{...a,action:"export"}),f=path.join(__dirname,"region-batches","region-"+region+"-seed-"+opts.seed+"-qualified.json");fs.writeFileSync(f+".tmp",JSON.stringify(bundle,null,2)+"\n");fs.renameSync(f+".tmp",f);if(!alreadyCertified)certifiedStages+=bundle.stages.length;older=previous;previous=bundle.stages.map(s=>s.draft);
 }return {status:"COMPLETE",steps,...totals()};}finally{await pool.close();}
}
if(require.main===module&&process.argv.includes("--workers"))runParallel(process.argv.slice(2)).then(r=>{console.log(JSON.stringify(r));if(r.status==="BLOCKED")process.exitCode=2;}).catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={run,runParallel};
