"use strict";
// Autonomous foreground production loop: no LLM calls, no publication,
// durable per-stage checkpoints and measured repair-policy feedback.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),B=require("./mass-battle.cjs");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const atomic=(f,o)=>{const t=f+".tmp-"+process.pid;fs.writeFileSync(t,JSON.stringify(o)+"\n");fs.renameSync(t,f);};
async function supervise(directory,{minutes=30,workers=7,wave=72,maxRounds=100}={}){
 assert(minutes>0&&minutes<=1440&&Number.isInteger(workers)&&workers>=1&&workers<=12&&Number.isInteger(wave)&&wave>0&&wave<=2500);
 assert(Number.isInteger(maxRounds)&&maxRounds>=1&&maxRounds<=1000);
 const t=performance.now(),deadline=t+minutes*60000,out=path.join(directory,"battle");
 fs.mkdirSync(out,{recursive:true});const lock=path.join(out,"SUPERVISOR.lock"),battleLock=path.join(out,"RUN.lock"),status=path.join(out,"supervisor.json");
 fs.closeSync(fs.openSync(lock,"wx"));let rounds=0,last=null,errors=0;
 function log(state){const row={state,rounds,elapsedMs:Math.round(performance.now()-t),budgetMs:minutes*60000,last,errors,aiCalls:0};atomic(status,row);console.log(JSON.stringify(row));return row;}
 try{
  if(fs.existsSync(battleLock))log("WAITING_FOR_IN_FLIGHT_WAVE");
  while(fs.existsSync(battleLock)&&performance.now()<deadline)await sleep(2000);
  if(fs.existsSync(battleLock))return log("BUDGET_WHILE_WAITING");
  while(rounds<maxRounds&&performance.now()<deadline){
   log("RUNNING");
   try{
    last=await B.run(directory,{workers:Math.max(1,workers-errors),jobs:wave,rounds:1,maxMs:Math.max(1,deadline-performance.now())});errors=0;
   }catch(e){
    errors++;last={error:String(e.message).slice(0,300)};
    if(errors>=3||/identity|conflict|EEXIST/.test(e.message))return log("CHECKPOINTED_ERROR");
    log("RETRY_WORKER_WAVE");await sleep(1000);continue;
   }
   rounds++;log("WAVE_COMPLETE");
   if(last.passed===last.planned)return log("DEVELOPMENT_SCREEN_COMPLETE");
   if(!last.done)return log("NO_ELIGIBLE_WORK");
  }
  return log("BUDGET_CHECKPOINTED");
 }finally{fs.unlinkSync(lock);}
}
module.exports={supervise};
if(require.main===module){const [directory,minutes="30",workers="7",wave="72"]=process.argv.slice(2);if(!directory)throw Error("usage: mass-supervisor.cjs directory [minutes workers wave]");supervise(directory,{minutes:+minutes,workers:+workers,wave:+wave}).catch(e=>{console.error(e.stack);process.exitCode=1;});}
