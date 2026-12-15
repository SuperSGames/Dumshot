"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const Progress=require("./regional-progress.cjs");
const actual=Progress.plan();
assert.equal(actual.actual,506);
assert.equal(actual.regions.length,18);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-regional-progress-"));
const fakePlan=()=>({actual:5,regions:[{region:1,count:2},{region:2,count:3}]});
const certifier={summary:b=>({counts:{local:b.local, growth:b.growth,strict:b.strict,certified:b.phase==="COMPLETE"?b.count:0}}),certified:b=>b.phase==="COMPLETE",exportBundle:b=>({region:b.region,count:b.count})};
const scan=()=>Progress.scan(dir,{seed:50,planner:fakePlan,certifier});
const save=(region,count,phase)=>fs.writeFileSync(path.join(dir,"region-"+region+"-seed-50.json"),JSON.stringify({region,mapSeed:50,count,phase,local:count,growth:phase==="COMPLETE"?count:0,strict:phase==="COMPLETE"?count:0}));
const qualify=(region,count)=>fs.writeFileSync(path.join(dir,"region-"+region+"-seed-50-qualified.json"),JSON.stringify({region,count}));
try{
 assert.deepEqual({done:scan().done,certified:scan().certifiedStages,next:scan().firstIncomplete},{done:false,certified:0,next:1});
 save(1,2,"COMPLETE");
 assert.equal(scan().firstIncomplete,1,"a complete checkpoint without a matching export is pending");
 qualify(1,2);
 assert.deepEqual({certified:scan().certifiedStages,next:scan().firstIncomplete},{certified:2,next:2});
 save(2,3,"COMPLETE");qualify(2,3);
 assert.deepEqual({done:scan().done,certified:scan().certifiedStages,next:scan().firstIncomplete},{done:true,certified:5,next:null});
 fs.writeFileSync(path.join(dir,"region-2-seed-50-qualified.json"),JSON.stringify({region:2,count:2}));
 assert.equal(scan().done,false,"a stale qualified export cannot complete the 500-stage target");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log("500-target regional progress requires every exact certified checkpoint and export");
