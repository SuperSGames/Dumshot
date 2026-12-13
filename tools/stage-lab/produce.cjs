"use strict";
// Resumable foreground producer. Ctrl+C stops after the current synchronous check.
const fs=require("node:fs"),path=require("node:path"),{dispatch}=require("./server.cjs");
function run(args=[],api=dispatch,io={log:console.log,save:(name,value)=>{const dir=path.join(__dirname,"region-batches");fs.mkdirSync(dir,{recursive:true});const f=path.join(dir,name),tmp=f+".tmp";fs.writeFileSync(tmp,JSON.stringify(value,null,2)+"\n");fs.renameSync(tmp,f);}},stop=()=>false){
 const opts={from:1,to:100,seed:42,attempts:100,maxSteps:10000,maxBudget:1000};
 for(let i=0;i<args.length;i+=2){const key=args[i].replace(/^--/,"");if(!Object.hasOwn(opts,key)||i+1>=args.length)throw Error("Unknown option: "+args[i]);opts[key]=Number(args[i+1]);}
 for(const [k,v] of Object.entries(opts))if(!Number.isInteger(v)||v<(k==="seed"?0:1))throw Error("Invalid "+k);
 if(opts.from>opts.to||opts.to>100||opts.attempts>opts.maxBudget||opts.maxBudget>1000||opts.seed>2147483647)throw Error("Invalid production bounds");
 let steps=0;
 for(let region=opts.from;region<=opts.to;region++){
  const a={region,mapSeed:opts.seed};let q=api("regionbatch",{...a,action:"start",attempts:opts.attempts});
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
  const bundle=api("regionbatch",{...a,action:"export"});io.save("region-"+region+"-seed-"+opts.seed+"-qualified.json",bundle);
  if(stop()||steps>=opts.maxSteps)return {status:"PAUSED",region:region+1,steps};
 }
 return {status:"COMPLETE",steps,from:opts.from,to:opts.to};
}
if(require.main===module){try{let stopping=false;process.on("SIGINT",()=>{stopping=true;});process.on("SIGTERM",()=>{stopping=true;});const r=run(process.argv.slice(2),dispatch,undefined,()=>stopping);console.log(JSON.stringify(r));if(r.status==="BLOCKED")process.exitCode=2;}catch(e){console.error(e.stack);process.exitCode=1;}}
module.exports={run};
