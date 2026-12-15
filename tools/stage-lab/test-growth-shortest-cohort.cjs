"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{targets}=require("./growth-shortest-cohort.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-growth-triage-")),b={stages:[1,2,3,4,5,6].map(i=>({displayId:"1-"+i,local:{passed:i!==6},growth:{passed:i===1}}))},L={proofRevision:()=>"rev"},C={cohortDigest:()=>"cohort",localMatches:(l,b,s)=>s.local.passed};
try{
 const base={scope:"diagnostic shortest-path early gate; not full growth or certification",proofRevision:"rev",cohortDigest:"cohort"};
 for(const [id,data] of [["1-2",{passed:false}],["1-3",{passed:true}],["1-4",{passed:true,cohortDigest:"old"}],["1-5",{incomplete:true}]])fs.writeFileSync(path.join(dir,id+".json"),JSON.stringify({...base,displayId:id,...data}));
 assert.deepEqual(targets(L,C,b,dir,1).map(s=>s.displayId),["1-4"]);assert.deepEqual(targets(L,C,b,dir,6).map(s=>s.displayId),["1-4","1-5"]);assert(!b.stages[2].growth.passed);
 console.log("Early triage preserves complete proof boundary; stale/partial results are retried");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
