"use strict";
// The 500-stage target spans complete regions. Count a stage only after its
// regional certificate and exact exported bundle are both present.
const fs=require("node:fs"),path=require("node:path"),L=require("./lab-core.cjs"),P=require("./mass-production.cjs");
const defaultCertifier=require("./region-batch.cjs").factory(L);
function plan({seed=50,count=500}={}){return P.plan(L,{seed,count});}
function scan(directory,{seed=50,count=500,planner=plan,certifier=defaultCertifier}={}){
 const target=planner({seed,count}),regions=[];
 let certifiedStages=0,firstIncomplete=null,local=0,growth=0,strict=0;
 for(const item of target.regions){
  const stem="region-"+item.region+"-seed-"+seed;
  const file=path.join(directory,stem+".json"),qualified=path.join(directory,stem+"-qualified.json");
  let status="MISSING",counts=null;
  if(fs.existsSync(file)){
   const batch=JSON.parse(fs.readFileSync(file,"utf8"));
   if(batch.region!==item.region||batch.mapSeed!==seed||(batch.stages?.length??batch.count)!==item.count)throw Error("regional checkpoint identity mismatch: "+stem);
   counts=certifier.summary(batch).counts;
   local+=counts.local??0;growth+=counts.growth??0;strict+=counts.strict??0;
   status=batch.phase;
   if(certifier.certified(batch)&&fs.existsSync(qualified)){
    try{
     const exported=JSON.parse(fs.readFileSync(qualified,"utf8"));
     if(JSON.stringify(certifier.exportBundle(batch))===JSON.stringify(exported))status="CERTIFIED";
     else status="EXPORT_MISMATCH";
    }catch{status="EXPORT_INVALID";}
   }
  }
  if(status==="CERTIFIED")certifiedStages+=item.count;
  else if(firstIncomplete===null)firstIncomplete=item.region;
  regions.push({region:item.region,stages:item.count,status,counts});
 }
 return {requested:count,targetStages:target.actual,targetRegions:target.regions.length,certifiedStages,local,growth,strict,firstIncomplete,done:certifiedStages===target.actual,regions};
}
module.exports={plan,scan};
if(require.main===module){const [directory=path.join(__dirname,"region-batches"),count="500",seed="50"]=process.argv.slice(2);console.log(JSON.stringify(scan(directory,{count:+count,seed:+seed})));}
