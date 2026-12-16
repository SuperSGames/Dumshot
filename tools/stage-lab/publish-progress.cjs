"use strict";
// Only public verification summaries are published. The workflow token never reaches the browser.
const fs=require("node:fs"),path=require("node:path"),{spawn}=require("node:child_process"),readline=require("node:readline"),{createHash}=require("node:crypto");
const phase=process.argv[2],out=process.argv[3],file=path.join(process.env.RUNNER_TEMP||require("node:os").tmpdir(),"dumshot-lab-live-"+process.env.GITHUB_RUN_ID+".json");
const id=String(process.env.GITHUB_RUN_ID||""),number=Number(process.env.GITHUB_RUN_NUMBER),attempt=Number(process.env.GITHUB_RUN_ATTEMPT||1),token=process.env.GITHUB_TOKEN;
const rows=[["horde","포위망 돌파"],["formation","편대 습격"],["blast","폭발통 연쇄 골목"],["barrage","교차 탄막 도로"],["boss","호위대 지휘관"]];
const branch="lab-live-status",api="https://api.github.com/repos/SuperSGames/Dumshot",url=api+"/contents/status.json";
if(!id||!Number.isInteger(number)||!token||process.env.GITHUB_REPOSITORY!=="SuperSGames/Dumshot"||process.env.GITHUB_REF!=="refs/heads/main")throw Error("main workflow credentials required");
let state=phase==="analysis"||!fs.existsSync(file)?{schema:1,runId:id,runNumber:number,runAttempt:attempt,commit:process.env.GITHUB_SHA,phase:"analysis",updatedAt:null,sampleQualityReady:null,browserComplete:false,stages:rows.map(([key,name])=>({key,name,state:"pending",attempt:0,budget:key==="boss"?16:36,winCount:0,flags:[],browser:false}))}:JSON.parse(fs.readFileSync(file,"utf8"));
const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"};
const compare=s=>Number(s.runNumber||0)-number||Number(s.runAttempt||0)-attempt;
let pending=Promise.resolve(),last=0,dirty=true;
function persist(){fs.writeFileSync(file,JSON.stringify(state));}
function publish(force=false){if(!force&&(!dirty||Date.now()-last<10000))return pending;dirty=false;last=Date.now();state.updatedAt=new Date().toISOString();persist();const snapshot=JSON.stringify(state,null,2)+"\n";
 pending=pending.catch(()=>{}).then(async()=>{for(let i=0;i<3;i++){
  const get=await fetch(url+"?ref="+branch,{headers});if(!get.ok)throw Error("status read "+get.status);
  const blob=await get.json(),old=JSON.parse(Buffer.from(blob.content,"base64").toString("utf8").replace(/\\n$/,""));if(compare(old)>0)return;
  const put=await fetch(url,{method:"PUT",headers,body:JSON.stringify({message:"Lab status run "+id+" "+state.phase,branch,sha:blob.sha,content:Buffer.from(snapshot).toString("base64")})});
  if(put.ok)return;if(put.status!==409&&put.status!==422)throw Error("status write "+put.status);
 }throw Error("status write conflict");});return pending;
}
const learningDir=process.env.LAB_LEARNING_DIR;
async function readLearningBlob(blob,key){
 let encoded=blob;
 // GitHub omits inline content once a file exceeds 1 MiB. Read the immutable
 // Git blob, not the mutable branch or a download URL, so the PUT uses the same SHA.
 if(blob.encoding==="none"){
  if(!/^[a-f0-9]{40}$/.test(blob.sha)||!Number.isSafeInteger(blob.size)||blob.size<1)throw Error("learning "+key+" invalid blob metadata");
  const response=await fetch(api+"/git/blobs/"+blob.sha,{headers});
  if(!response.ok)throw Error("learning "+key+" blob read "+response.status);
  encoded=await response.json();
  if(encoded.sha!==blob.sha||encoded.size!==blob.size)throw Error("learning "+key+" blob metadata mismatch");
 }
 if(encoded.encoding!=="base64"||typeof encoded.content!=="string"||!encoded.content)throw Error("learning "+key+" blob has no base64 content");
 const bytes=Buffer.from(encoded.content,"base64");
 if(encoded!==blob){
  if(bytes.length!==blob.size)throw Error("learning "+key+" blob size mismatch");
  const actual=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  if(actual!==blob.sha)throw Error("learning "+key+" blob integrity mismatch");
 }
 try{return JSON.parse(bytes.toString("utf8"));}
 catch(e){throw Error("learning "+key+" invalid JSON",{cause:e});}
}
async function syncLearning(direction,key){
 if(!learningDir)return;
 for(const [k] of rows){if(key&&k!==key)continue;const f=path.join(learningDir,k+".json"),endpoint=api+"/contents/learning/"+k+".json";
  if(direction==="push"&&!fs.existsSync(f))continue;
  for(let retry=0;retry<6;retry++){
  const response=await fetch(endpoint+"?ref="+branch,{headers});if(!response.ok&&response.status!==404)throw Error("learning read "+response.status);
  const blob=response.ok?await response.json():null,remote=blob?await readLearningBlob(blob,k):null;
  if(direction==="pull"){if(remote?.schema===1&&remote.key===k){fs.mkdirSync(learningDir,{recursive:true});fs.writeFileSync(f,JSON.stringify(remote));}break;}
  const db=JSON.parse(fs.readFileSync(f,"utf8"));if(Number(remote?.publishedRunNumber??0)>number||Number(remote?.publishedRunNumber??0)===number&&Number(remote?.publishedRunAttempt??0)>attempt)break;
  db.publishedRunNumber=number;db.publishedRunAttempt=attempt;
  const body={message:"Lab learned experience "+k+" run "+id,branch,content:Buffer.from(JSON.stringify(db)+"\n").toString("base64"),...(blob?{sha:blob.sha}:{})};
  const put=await fetch(endpoint,{method:"PUT",headers,body:JSON.stringify(body)});if(put.ok)break;if((put.status===409||put.status===422)&&retry<5){await new Promise(r=>setTimeout(r,250*(retry+1)));continue;}throw Error("learning write "+k+" "+put.status);
  }
 }
}
function update(line){let m;
 if((m=line.match(/^LAB_PROGRESS (.+)$/))){const e=JSON.parse(m[1]),r=state.stages.find(x=>x.key===e.key);if(e.type==="diversity"){state.phase="diversity";}
 else if(r&&e.type==="stage-start"){r.state="running";r.budget=e.budget;r.attempt=0;if(e.repair)state.phase="analysis";}
 else if(r&&e.type==="attempt"){r.attempt=e.attempt;r.last={reason:e.record.reason,action:e.record.action,qualityReasons:e.record.qualityReasons??[],cause:e.record.diagnosis?.kind??null,source:e.record.diagnosis?.source??null,repairOutcome:e.record.repairOutcome??null,error:e.record.error??null};}
 else if(r&&e.type==="stage-done"){Object.assign(r,{state:"done",attempt:e.attempt,flags:e.flags,winCount:e.winCount,best:e.best,reused:!!e.reused});}
 }else if((m=line.match(/^STAGE_RESULT (.+)$/))){const e=JSON.parse(m[1]),r=state.stages.find(x=>x.key===e.key);if(r)Object.assign(r,{state:"done",flags:e.flags,winCount:e.winCount,best:e.best.result,attempt:r.reused?0:e.search.attempted,hp:e.best.hp,maxHp:e.best.maxHp,idle:e.idle.result});}
 else if((m=line.match(/^SAMPLE_QUALITY (.+)$/))){state.sampleQualityReady=JSON.parse(m[1]).ready;}
 else if((m=line.match(/^BROWSER_STAGE (.+)$/))){const e=JSON.parse(m[1]),r=state.stages.find(x=>x.key===e.key);if(r){r.browser=true;r.hp=e.hp;r.browserRepair=e.repair;}}
 else if((m=line.match(/^BROWSER_DIAGNOSIS (.+)$/))){const e=JSON.parse(m[1]),r=state.stages.find(x=>x.key===e.key);if(r)r.browserDiagnosis=e;}
 else if((m=line.match(/^BROWSER_FAILURE (.+)$/))){const e=JSON.parse(m[1]),r=state.stages.find(x=>x.key===e.key);if(r)r.browserError=e.error;}
 else return;
 dirty=true;persist();publish().catch(e=>console.error("Lab status publish:",e.message));
}
async function run(){if(phase==="finish"){state.phase=out==="success"&&state.sampleQualityReady!==null&&state.browserComplete?"done":"error";if(state.phase==="error")state.error="CI "+out+" / 필수 검수 또는 브라우저 결과 누락";await publish(true);return;}
 if(!["analysis","browser"].includes(phase))throw Error("invalid phase");state.phase=phase;if(phase==="analysis")await syncLearning("pull");await publish(true);
 const script=phase==="analysis"?"test-representative-stages.cjs":"test-representative-browser.cjs",args=[path.join(__dirname,script),...(out?[out]:[])];
 const child=spawn(process.execPath,args,{stdio:["ignore","pipe","inherit"]});
 const lines=readline.createInterface({input:child.stdout});lines.on("line",line=>{console.log(line);try{update(line);}catch(e){console.error("Invalid progress line:",e.message);}});
 const timer=setInterval(()=>{dirty=true;publish().catch(e=>console.error("Lab status heartbeat:",e.message));},10000);
 let code;try{code=await new Promise((resolve,reject)=>{child.on("error",reject);child.on("close",resolve);});}finally{clearInterval(timer);}
 try{await syncLearning("push");}catch(e){state.learningSyncError=String(e.message);console.error("Learning sync failed; local cache retained:",e.message);await publish(true);}
 if(code!==0){state.phase="error";state.error=script+" exit "+code;await publish(true);process.exitCode=1;return;}
 if(phase==="analysis")state.phase="browser-pending";else {state.browserComplete=state.stages.every(r=>r.browser);state.phase="finalizing";}
 await publish(true);
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
