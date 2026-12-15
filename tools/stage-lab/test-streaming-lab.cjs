"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {create}=require("./region-parallel.cjs");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const events=[];
const summary=b=>({phase:b.phase,counts:{total:b.stages.length,local:b.stages.filter(s=>s.local?.passed).length,certified:0},stages:b.stages});
const runner={upgradeAudit:()=>false,summary,certified:()=>false,
 parallelTargets:b=>b.stages.filter(s=>!s.local?.passed).sort((a,b)=>a.attempts-b.attempts).map(s=>s.id),
 targetStamp:s=>JSON.stringify(s),
 mergeCompleted(b,r){const i=b.stages.findIndex(s=>s.id===r.id);if(JSON.stringify(b.stages[i])!==r.baseStage)return {accepted:false,batch:b};b.stages[i]=r.batch.stages[0];b.steps++;return {accepted:true,batch:b};}};
function fakeSlot(){return {async run(m){
 const s=structuredClone(m.batch.stages.find(s=>s.id===m.id));
 const attempt=s.attempts+1;
 if(m.candidateOnly){await sleep(2);s.candidatePreview={variant:m.variant,score:1-m.variant,draft:{id:s.id},hash:s.id+attempt};
  if(m.variant===1)s.causalLearning=[...(s.causalLearning??[]),{revision:"test",scenario:s.id+":"+attempt,rows:[]}];}
 else{assert(m.choice.lessons.some(row=>row.scenario===s.id+":"+attempt),"losing candidate lesson must reach final stage");require("./candidate-policy.cjs").learn(s,m.choice.lessons);events.push({event:"start",id:s.id,attempt,at:Date.now()});await sleep(s.id==="1-1"?180:6);s.attempts=attempt;s.local=s.id==="1-2"&&attempt===1?null:{passed:true};events.push({event:"end",id:s.id,attempt,at:Date.now()});}
 return {id:m.id,baseStage:m.baseStage,basePhase:m.basePhase,baseCohort:m.baseCohort,baseSteps:m.baseSteps,batch:{stages:[s]},evidence:{}};
 },close:async()=>{}};}
async function benchmark(streamingEnabled,basicOnly=false,localStreaming=false){
 events.length=0;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-scheduler-")),file=path.join(dir,"region-1-seed-50.json");
 const b={region:1,mapSeed:50,phase:"BUILD",steps:0,cohort:0,auditRevision:"test",stages:[1,2,3,4,5].map(i=>({id:`1-${i}`,displayId:`1-${i}`,attempts:0,lastFlags:[],history:[]}))};fs.writeFileSync(file,JSON.stringify(b));
 const pool=create(2,{directory:dir,streamingEnabled,basicOnly,localStreaming,runner,slotFactory:fakeSlot});const start=Date.now();
 try{
  let result=await pool.step(1,50,6);
  if(!streamingEnabled||(basicOnly&&!localStreaming))result=await pool.step(1,50,1);
  assert.equal(result.summary.counts.local,5);
  const saved=JSON.parse(fs.readFileSync(file));assert.equal(saved.steps,6);assert.equal(saved.stages.find(s=>s.id==="1-2").attempts,2);
  return {ms:Date.now()-start,events:structuredClone(events),proof:saved.stages.map(({id,attempts,local,causalLearning})=>({id,attempts,local,causalLearning}))};
 }finally{await pool.close();fs.rmSync(dir,{recursive:true,force:true});}
}
(async()=>{const baseline=await benchmark(false),streaming=await benchmark(true);
 assert.deepEqual(streaming.proof,baseline.proof);
 const done=streaming.events.find(e=>e.id==="1-1"&&e.event==="end"),retry=streaming.events.find(e=>e.id==="1-2"&&e.event==="start"&&e.attempt===2);
 assert(retry.at<done.at,"retry must start before unrelated straggler ends");
 const oldDone=baseline.events.find(e=>e.id==="1-1"&&e.event==="end"),oldRetry=baseline.events.find(e=>e.id==="1-2"&&e.event==="start"&&e.attempt===2);assert(oldRetry.at>=oldDone.at);
 const localBaseline=await benchmark(true,true,false),localStreaming=await benchmark(true,true,true);
 assert.deepEqual(localBaseline.proof,localStreaming.proof);
 const localDone=localStreaming.events.find(e=>e.id==="1-1"&&e.event==="end"),localRetry=localStreaming.events.find(e=>e.id==="1-2"&&e.event==="start"&&e.attempt===2);
 assert(localRetry.at<localDone.at,"local-only streaming must refill before straggler ends");
 console.log(JSON.stringify({benchmark:"synthetic scheduler straggler",baselineMs:baseline.ms,streamingMs:streaming.ms,localBaselineMs:localBaseline.ms,localStreamingMs:localStreaming.ms,sameProof:true,retryBeforeStraggler:true,stages:5,attempts:6}));
})().catch(e=>{console.error(e);process.exitCode=1;});
