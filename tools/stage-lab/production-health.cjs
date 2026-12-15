"use strict";
const fs=require("node:fs");
function classify({exit,log="",preflight="OK",checkpoint="success"}){
 if(checkpoint==="failure")return {kind:"CHECKPOINT_WRITE_FAILED",retry:false,action:"Inspect git conflict and preserve actual progress"};
 if(/conflicting deterministic replay evidence|incomplete replay returned without yielding/i.test(log))return {kind:"REPLAY_INTEGRITY_FAILURE",retry:false,action:"Quarantine replay cache and compare independent battle outputs before resuming"};
 if(preflight!=="OK"||/core anchor changed|anchors changed|SyntaxError|Cannot find module|ReferenceError|TypeError/i.test(log))return {kind:"CODE_OR_ENGINE_FAILURE",retry:false,action:"Repair exact failing code and add a regression test"};
 if(/heap out of memory|ERR_WORKER_OUT_OF_MEMORY|allocation failed|regional worker exited/i.test(log)||exit===137)return {kind:"RESOURCE_OR_WORKER_FAILURE",retry:true,workers:2,action:"Resume checkpoint with fewer workers"};
 if(exit===2)return {kind:"PRODUCTION_BLOCKED",retry:false,action:"Analyze persisted blocker and repair policy"};
 if(exit===0||exit===124)return {kind:exit===124?"CHUNK_TIMEOUT":"CHUNK_ENDED",retry:false,action:"Continue unfinished production normally"};
 return {kind:"UNKNOWN_EXECUTION_FAILURE",retry:true,workers:2,action:"Retry once, then inspect original stack"};
}
if(require.main===module){
 if(process.argv.includes("--test")){
  const assert=require("node:assert/strict");
  assert.equal(classify({exit:1,log:"Error: movement core anchor changed"}).retry,false);
  assert.equal(classify({exit:1,log:"ERR_WORKER_OUT_OF_MEMORY"}).workers,2);
  assert.equal(classify({exit:137}).kind,"RESOURCE_OR_WORKER_FAILURE");
  assert.equal(classify({exit:124}).kind,"CHUNK_TIMEOUT");
  assert.equal(classify({exit:2}).kind,"PRODUCTION_BLOCKED");
  assert.equal(classify({exit:0,checkpoint:"failure"}).kind,"CHECKPOINT_WRITE_FAILED");
  assert.equal(classify({exit:0,preflight:"FAILED"}).retry,false);
  assert.equal(classify({exit:1}).retry,true);
  assert.equal(classify({exit:1,log:"conflicting deterministic replay evidence"}).kind,"REPLAY_INTEGRITY_FAILURE");
  assert.equal(classify({exit:1,log:"conflicting deterministic replay evidence"}).retry,false);
  console.log("Production health: 10 tests passed");
 }else{
  const read=p=>fs.existsSync(p)?fs.readFileSync(p,"utf8"):"";
  const log=read("/tmp/stage-lab-preflight.log")+"\n"+read("/tmp/stage-lab-production.log");
  const exit=process.env.PRODUCTION_EXIT===""||process.env.PRODUCTION_EXIT===undefined?null:Number(process.env.PRODUCTION_EXIT);
  const result={runId:process.env.GITHUB_RUN_ID,sha:process.env.GITHUB_SHA,time:new Date().toISOString(),exit,...classify({exit,log,preflight:process.env.PREFLIGHT_STATUS,checkpoint:process.env.CHECKPOINT_STATUS})};
  result.evidence=log.split("\n").filter(s=>/Error:|Error \[|FATAL ERROR|worker exited|BLOCKED|out of memory/i.test(s)).slice(-8).map(s=>s.slice(0,500));
  fs.writeFileSync("/tmp/stage-lab-health.json",JSON.stringify(result,null,2)+"\n");
  fs.appendFileSync(process.env.GITHUB_OUTPUT,"retry="+result.retry+"\nworkers="+(result.workers??5)+"\nkind="+result.kind+"\n");
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n## Lab execution health\n\n"+result.kind+" — "+result.action+"\n");
  console.log(JSON.stringify(result));
 }
}
module.exports={classify};
