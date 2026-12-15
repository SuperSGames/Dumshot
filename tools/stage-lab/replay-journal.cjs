"use strict";
// Durable cache of completed deterministic combat replays only. Never a
// stage pass, a partial replay, an in-flight generator, or a certificate.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),v8=require("node:v8"),{threadId}=require("node:worker_threads");
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const {hash}=require("./proof-key.cjs");
const root=path.resolve(__dirname,"../..");
// Local screen evidence does not execute candidate generation or regional
// settlement. Keep these policy revisions separate; a changed evaluator,
// engine, local acceptance rule or draft still invalidates local proof.
const growthOnly=new Set(["regional-growth","route-recovery-pilot","growth-interior-corridor-pilot","growth-contact-repair","weapon-route-probe","candidate-policy","adaptive-review"]);
// These modules only choose inputs; no durable replay generator closes over
// their state. Exact draft/route/build/seed inputs and evaluator code stay bound.
const proposalOnly=new Set(["candidate-policy","adaptive-review","growth-contact-repair","growth-interior-corridor-pilot"]);
function dependencies(scope="full"){
 if(!["full","local","raw"].includes(scope))throw Error("unknown replay revision scope");
 return ["tools/combat-slice.cjs","tools/stage-lab/replay-journal.cjs","tools/stage-lab/proof-key.cjs",...[
  "precision","experience","design-audit","crowd-policy","region-curve","regional-growth","route-recovery-pilot","growth-interior-corridor-pilot","growth-contact-repair","route-probability","weapon-route-probe","economy","pressure-reach","region-batch","region-certification","candidate-policy","adaptive-review","causal-learning","design-priors"
 ].filter(n=>scope==="full"||(scope==="local"?!growthOnly.has(n):!proposalOnly.has(n))).map(n=>"tools/stage-lab/"+n+".cjs")];
}
function revision(scope="full",readFile=n=>fs.readFileSync(path.join(root,n))){
 const base=require("./measurement-revision.cjs");
 return sha(JSON.stringify(["combat-replay-journal-v2",scope,base.revision("deterministic-replay",readFile),dependencies(scope).map(n=>[n,sha(readFile(n))])]));
}
function open({directory,revision:rev}){
 if(!/^[a-f0-9]{64}$/.test(rev))throw Error("invalid replay revision");
 const dir=path.join(directory,rev);fs.mkdirSync(dir,{recursive:true});
 const file=id=>{if(!/^[a-f0-9]{64}:\d+$/.test(id))throw Error("invalid replay identity");return path.join(dir,id.replace(":","-")+".json");};
 function read(id){
  try{const row=JSON.parse(fs.readFileSync(file(id),"utf8"));
   if(row.schema!==1||row.revision!==rev||row.id!==id||typeof row.body!=="string"||row.checksum!==sha(row.body))return null;
   return {value:v8.deserialize(Buffer.from(row.body,"base64")),body:row.body};
  }catch{return null;}
 }
 function write(id,value){
  const body=v8.serialize(value).toString("base64");if(body.length>8*1024*1024)return;
  const f=file(id),prior=read(id);
  if(prior){return hash(prior.value)===hash(value)?undefined:{conflict:true};}
  const tmp=f+"."+process.pid+"."+threadId+"."+crypto.randomBytes(5).toString("hex")+".tmp";
  try{fs.writeFileSync(tmp,JSON.stringify({schema:1,revision:rev,id,checksum:sha(body),body}));
   // An exclusive link avoids overwriting evidence from a racing worker.
   // Corrupt rows are replaced only after removing the invalid file.
   try{fs.linkSync(tmp,f);}catch(e){if(e.code!=="EEXIST")throw e;const raced=read(id);if(raced){if(hash(raced.value)!==hash(value))return {conflict:true};}else{fs.renameSync(tmp,f);}}
  }catch{return {ioError:true};}finally{try{fs.unlinkSync(tmp);}catch{}}
 }
 return {read,write};
}
// Reclaim only old *completed cache rows*. Checkpoints and job files are not touched.
function prune(directory,{maxBytes=256*1024*1024,maxFiles=16000}={}){
 if(!fs.existsSync(directory))return;
 const rows=[];let bytes=0;
 for(const rev of fs.readdirSync(directory,{withFileTypes:true}))if(rev.isDirectory()&&/^[a-f0-9]{64}$/.test(rev.name))for(const f of fs.readdirSync(path.join(directory,rev.name),{withFileTypes:true})){
  if(!f.isFile()||!/^[a-f0-9]{64}-\d+\.json$/.test(f.name))continue;
  const name=path.join(directory,rev.name,f.name);try{const st=fs.statSync(name);rows.push({name,bytes:st.size,mtime:st.mtimeMs});bytes+=st.size;}catch{}
 }
 rows.sort((a,b)=>a.mtime-b.mtime);let count=rows.length;
 for(const row of rows){if(bytes<=maxBytes&&count<=maxFiles)break;try{fs.unlinkSync(row.name);bytes-=row.bytes;count--;}catch{}}
}
module.exports={revision,dependencies,open,prune};
