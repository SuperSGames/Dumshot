"use strict";
const assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawnSync}=require("node:child_process");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-publish-progress-"));
const sha=buffer=>crypto.createHash("sha1").update("blob "+buffer.length+"\0").update(buffer).digest("hex");
const write=(f,data)=>fs.writeFileSync(f,JSON.stringify(data));
const preloader=path.join(tmp,"mock-github.cjs");
fs.writeFileSync(preloader,`"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const f=JSON.parse(fs.readFileSync(process.env.LAB_MOCK_FIXTURE,"utf8"));
global.fetch=async (raw,options={})=>{
 const u=new URL(raw),method=options.method??"GET";
 assert.equal(u.origin,"https://api.github.com");
 const prefix="/repos/SuperSGames/Dumshot/";
 assert.ok(u.pathname.startsWith(prefix));
 const endpoint=u.pathname.slice(prefix.length);
 if(method==="GET"&&endpoint.startsWith("contents/"))assert.equal(u.searchParams.get("ref"),"lab-live-status");
 const body=options.body&&JSON.parse(options.body);
 const response=(status,value)=>({ok:status>=200&&status<300,status,json:async()=>value});
 if(method==="PUT"){
  const doc=JSON.parse(Buffer.from(body.content,"base64").toString("utf8"));
  assert.equal(body.branch,"lab-live-status");
  if(endpoint==="contents/learning/formation.json"){
   assert.equal(body.sha,f.meta.sha);assert.equal(doc.history,f.large.history);assert.equal(doc.publishedRunNumber,42);
  }
  fs.appendFileSync(process.env.LAB_MOCK_CALLS,JSON.stringify({method,endpoint,phase:doc.phase})+"\\n");
  return response(200,{});
 }
 fs.appendFileSync(process.env.LAB_MOCK_CALLS,JSON.stringify({method,endpoint})+"\\n");
 if(endpoint==="contents/status.json")return response(200,{sha:"status",encoding:"base64",content:Buffer.from('{"runNumber":1}').toString("base64")});
 if(endpoint==="contents/learning/horde.json")return response(200,{sha:"small",encoding:"base64",content:Buffer.from(JSON.stringify(f.small)).toString("base64")});
 if(endpoint==="contents/learning/formation.json")return response(200,f.meta);
 if(endpoint==="git/blobs/"+f.meta.sha){
  if(f.mode==="missing")return response(404,{});
  return response(200,{sha:f.meta.sha,size:f.meta.size,encoding:"base64",content:f.raw});
 }
 return response(404,{});
};`);
const script=path.join(tmp,"publish-progress.cjs");
fs.copyFileSync(path.join(__dirname,"publish-progress.cjs"),script);
fs.writeFileSync(path.join(tmp,"test-representative-stages.cjs"),`"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const base=process.env.LAB_LEARNING_DIR;
assert.equal(JSON.parse(fs.readFileSync(path.join(base,"horde.json"),"utf8")).observations[0].identity,"small-history");
assert.equal(JSON.parse(fs.readFileSync(path.join(base,"formation.json"),"utf8")).history.length,1070000);
console.log("SAMPLE_QUALITY "+JSON.stringify({ready:true}));`);
function run(mode){
 const runDir=fs.mkdtempSync(path.join(tmp,mode+"-")),learning=path.join(runDir,"learning"),logs=path.join(runDir,"calls.jsonl");
 fs.mkdirSync(learning);const form=path.join(learning,"formation.json");
 write(form,{schema:1,key:"formation",history:"local history"});
 const small={schema:1,key:"horde",observations:[{identity:"small-history"}]};
 const large={schema:1,key:"formation",history:"x".repeat(1070000),publishedRunNumber:mode==="newer"?43:41};
 const bytes=mode==="bad-json"?Buffer.from("["+"x".repeat(1070000)):Buffer.from(JSON.stringify(large));
 const send=mode==="short"?Buffer.from('{"schema":1,"key":"formation"}'):mode==="tampered"?Buffer.from(JSON.stringify({...large,history:"y"+large.history.slice(1)})):bytes;
 const meta={encoding:"none",content:"",sha:sha(bytes),size:bytes.length};
 assert.ok(meta.size>1048576);
 const fixture=path.join(runDir,"fixture.json");write(fixture,{mode,meta,small,large,raw:send.toString("base64")});
 const cli=spawnSync(process.execPath,["--require",preloader,script,"analysis",runDir],{encoding:"utf8",timeout:10000,env:{
  ...process.env,NODE_OPTIONS:"",GITHUB_TOKEN:"test-only",GITHUB_REPOSITORY:"SuperSGames/Dumshot",GITHUB_REF:"refs/heads/main",GITHUB_RUN_ID:"42",GITHUB_RUN_NUMBER:"42",GITHUB_RUN_ATTEMPT:"1",
  LAB_LEARNING_DIR:learning,LAB_MOCK_FIXTURE:fixture,LAB_MOCK_CALLS:logs,RUNNER_TEMP:runDir
 }});
 const calls=fs.readFileSync(logs,"utf8").trim().split("\n").map(x=>JSON.parse(x));
 return {cli,calls,form,meta,runDir};
}
try{
 for(const mode of ["normal","newer"]){
  const {cli,calls,form,meta,runDir}=run(mode);
  assert.equal(cli.status,0,cli.stderr);assert.match(cli.stdout,/SAMPLE_QUALITY/);
  assert.equal(JSON.parse(fs.readFileSync(form,"utf8")).history.length,1070000);
  assert.equal(calls.filter(x=>x.endpoint==="git/blobs/"+meta.sha&&x.method==="GET").length,2,"pull and push read the exact blob");
  assert.equal(calls.filter(x=>x.method==="PUT"&&x.endpoint==="contents/learning/formation.json").length,mode==="normal"?1:0);
  assert.ok(calls.some(x=>x.method==="PUT"&&x.phase==="browser-pending"));
  const state=JSON.parse(fs.readFileSync(path.join(runDir,"dumshot-lab-live-42.json"),"utf8"));
  assert.equal(state.sampleQualityReady,true);assert.equal(state.learningSyncError,undefined);
 }
 for(const [mode,error] of [["missing",/learning formation blob read 404/],["short",/learning formation blob size/],["tampered",/learning formation blob integrity/],["bad-json",/learning formation invalid JSON/]]){
  const {cli,calls,form}=run(mode);
  assert.equal(cli.status,1);assert.match(cli.stderr,error);assert.doesNotMatch(cli.stdout,/SAMPLE_QUALITY/);
  assert.equal(JSON.parse(fs.readFileSync(form,"utf8")).history,"local history");
  assert.ok(!calls.some(x=>x.method==="PUT"));
 }
 console.log("Lab publisher: small and >1 MiB learning, exact blob SHA, concurrent-run guard, corrupt records fail closed.");
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
