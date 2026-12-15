"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{create}=require("./region-parallel.cjs");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const summary=b=>({phase:b.phase,counts:{total:b.stages.length,local:b.stages.filter(s=>s.local?.passed).length,certified:0},stages:b.stages});
async function test(phase,invalidates){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-stale-proof-")),file=path.join(directory,"region-1-seed-50.json");
 const b={region:1,mapSeed:50,phase,steps:0,cohort:10,stages:[1,2,3,4].map(i=>({id:"1-"+i,displayId:"1-"+i,local:{passed:true}}))};fs.writeFileSync(file,JSON.stringify(b));
 const events=[];
 const runner={upgradeAudit:()=>false,summary,certified:()=>false,parallelTargets:b=>b.stages.map(s=>s.id),targetStamp:s=>JSON.stringify(s),proofContext:b=>String(b.cohort),
  mergeCompleted(b,r){assert.equal(r.baseCohort,b.cohort);if(r.id==="1-1"&&invalidates){b.phase="BUILD";b.cohort++;b.stages[0].local=null;}else b.stages.find(s=>s.id===r.id).proof=true;b.steps++;return {accepted:true,batch:b};}};
 function slotFactory(){return {async run(m){events.push({id:m.id,resume:m.resumeReplay});await sleep(m.id==="1-1"?5:20);
  if(m.id==="1-2"&&!m.resumeReplay)return {rows:{completed:1},replayPending:true};
  return {id:m.id,baseCohort:m.baseCohort,basePhase:m.basePhase,baseStage:m.baseStage,batch:m.batch};},close:async()=>{}};}
 const pool=create(2,{directory,runner,slotFactory});
 try{
  const r=await pool.step(1,50,4),saved=JSON.parse(fs.readFileSync(file)),live=JSON.parse(fs.readFileSync(path.join(directory,"region-live-status.json")));
  if(invalidates){assert.equal(r.steps,1);assert.equal(saved.phase,"BUILD");assert.equal(saved.cohort,11);assert.equal(live.discardedStale,3);assert.deepEqual(events.map(e=>e.id),["1-1","1-2"]);assert(!saved.stages.some(s=>s.proof));}
  else{assert.equal(r.steps,4);assert.equal(live.discardedStale,0);assert.equal(events.filter(e=>e.id==="1-2").length,2);assert(saved.stages.every(s=>s.proof));}
 }finally{await pool.close();fs.rmSync(directory,{recursive:true,force:true});}
}
(async()=>{for(const phase of ["GROWTH","STRICT"]){await test(phase,true);await test(phase,false);}console.log("Stale cohort queues and suspended slices discarded; unchanged cohort resumes all proof jobs");})().catch(e=>{console.error(e);process.exitCode=1;});
