"use strict";
// Explicit bounded work units for the lab coordinator. A stage is no longer
// the only schedulable unit: cheap preflight and repair experiments can be
// queued independently and deduplicated before combat verification.
function create(){
 const ready=[],fresh=[],seen=new Set();
 let consecutive=0;
 return {
  push(job){
   if(!job?.id||!job.kind)throw Error("work unit requires id/kind");
   const key=[job.id,job.generation??0,job.kind,job.variant??0,job.retry??0,job.slice??0].join(":");
   if(seen.has(key))return false;
   seen.add(key);
   // Finish active comparisons before opening the entire region. Reserve
   // every third dispatch for new candidates if both queues are busy.
   const queue=job.kind==="combat-verify"||job.slice||job.retry?ready:fresh;
   queue.push({...job,key});
   return true;
  },
  take(limit=1){
   const jobs=[];
   while(jobs.length<limit&&(fresh.length||ready.length)){
    if(ready.length&&(!fresh.length||consecutive<2)){
     jobs.push(ready.shift());
     consecutive++;
    }else{
     jobs.push(fresh.shift());
     consecutive=0;
    }
   }
   return jobs;
  },
  get size(){return ready.length+fresh.length;},
  snapshot(){return [...ready,...fresh];}
 };
}
if(require.main===module){const assert=require("node:assert/strict"),q=create();assert.equal(q.push({id:"1-2",kind:"preflight"}),true);assert.equal(q.push({id:"1-2",kind:"preflight"}),false);q.push({id:"1-2",kind:"repair",variant:1});assert.equal(q.take(1).length,1);assert.equal(q.size,1);console.log("Work queue regression passed");}
module.exports={create};
if(require.main===module){
 const assert=require("node:assert/strict"),jobs=create();
 for(let i=1;i<=72;i++)jobs.push({id:String(i),kind:"repair-candidate"});
 for(let i=1;i<=3;i++)jobs.push({id:String(i),kind:"combat-verify"});
 assert.deepEqual(jobs.take(3).map(j=>j.kind),["combat-verify","combat-verify","repair-candidate"]);
 assert(jobs.push({id:"1",kind:"repair-candidate",slice:1}));
 assert(!jobs.push({id:"1",kind:"repair-candidate",slice:1}));
 assert.deepEqual(jobs.take(2).map(j=>j.kind),["combat-verify","repair-candidate"]);
 assert.equal(jobs.size,71);
 assert(jobs.push({id:"1",generation:1,kind:"repair-candidate"}));
 assert(!jobs.push({id:"1",generation:1,kind:"repair-candidate"}));
 console.log("Bounded priority, continuation and starvation checks passed");
}
