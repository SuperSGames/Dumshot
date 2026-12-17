'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const input=path.resolve(process.argv[2]||'index.html'), dir=path.resolve(process.argv[3]||'checkpoints');
const labels=(process.env.STAGES||'1-6,1-11,1-14,1-15,1-18,1-19,1-21,1-22,1-24').split(',');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const auditFile=path.join(__dirname,'audit-preview-lab-growth.cjs'),id=crypto.createHash('sha256').update([sha(input),sha(auditFile),sha(path.join(__dirname,'regional-growth.cjs'))].join(':')).digest('hex').slice(0,20);
const out=path.join(dir,id);fs.mkdirSync(out,{recursive:true});
const checkpoint=path.join(out,'progress.json');
const status=fs.existsSync(checkpoint)?JSON.parse(fs.readFileSync(checkpoint,'utf8')):{id,source:sha(input),started:new Date().toISOString(),stages:{}};
const lock=path.join(out,'running.lock');
if(fs.existsSync(lock)){
 const old=+fs.readFileSync(lock,'utf8');let running=false;
 try{process.kill(old,0);running=true;}catch(e){if(e.code!=='ESRCH')throw e;}
 if(running){console.log('Already running',id,old);process.exit(0);}
 fs.unlinkSync(lock);
}
fs.writeFileSync(lock,String(process.pid),{flag:'wx'});
const save=()=>{fs.writeFileSync(checkpoint+'.tmp',JSON.stringify(status,null,2)+'\n');fs.renameSync(checkpoint+'.tmp',checkpoint);};
let i=0;
async function work(){
 while(i<labels.length){
  const stage=labels[i++];if(['candidate','no_candidate'].includes(status.stages[stage]?.status))continue;
  const start=Date.now();status.stages[stage]={status:'running',at:new Date(start).toISOString()};save();
  const log=path.join(out,stage+'.jsonl'),proposal=path.join(out,stage+'.proposal.json');
  const fd=fs.openSync(log,'w');
  const rc=await new Promise(ok=>{
   const child=spawn(process.execPath,[auditFile,input,'--sweep'],{env:{...process.env,STAGES:stage,PROPOSAL_OUT:proposal},stdio:['ignore',fd,fd]});
   child.once('error',()=>ok(255));child.once('exit',(c,s)=>ok(c??s??1));
  });fs.closeSync(fd);
  const last=fs.readFileSync(log,'utf8').trim().split('\n').at(-1);let row={};try{row=JSON.parse(last)}catch{}
  const result=rc!==0||row.stage!==stage||!Number.isInteger(row.attempts)?'error':row.proposal&&fs.existsSync(proposal)?'candidate':'no_candidate';
  status.stages[stage]={status:result,proposal:row.proposal??null,attempts:row.attempts??0,ms:Date.now()-start};save();
  console.log(JSON.stringify({stage,...status.stages[stage]}));
 }
}
(async()=>{try{save();await Promise.all(Array.from({length:3},work));status.finished=new Date().toISOString();save();}finally{fs.unlinkSync(lock);}})().catch(e=>{console.error(e);process.exitCode=1});
