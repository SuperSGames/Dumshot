"use strict";
// Reuse a previously screened regional design only after independent mass
// preflight and synthetic combat. This never imports a regional certificate.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const P=require("./mass-production.cjs"),B=require("./mass-battle.cjs"),F=require("./mass-factory.cjs"),Learning=require("./mass-learning.cjs");
const hash=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
const atomic=(f,x)=>{const t=f+".tmp-"+process.pid;fs.writeFileSync(t,JSON.stringify(x)+"\n");fs.renameSync(t,f);};
function samePlan(stage,entry,manifest){
 const d=stage.draft;
 return stage.local?.passed===true&&d?.id===entry.id&&d.pattern===entry.settings.pattern&&d.terrain===entry.settings.terrain&&d.duration===entry.settings.duration&&
  d.progression?.mapSeed===manifest.seed&&JSON.stringify(d.progression?.policy)===JSON.stringify(manifest.policy);
}
function status(manifest,battle,done,elapsedMs){
 const flags={};for(const r of battle)if(!r.passed)for(const f of r.flags??[])flags[f]=(flags[f]??0)+1;
 return {scope:"synthetic development combat; actual progression and strict certification pending",planned:manifest.actual,checked:battle.length,
  passed:battle.filter(r=>r.passed).length,failed:battle.filter(r=>!r.passed).length,certified:0,done,flags,elapsedMs,aiCalls:0};
}
function reuse(directory,source,{limit=Infinity}={}){
 for(const lock of ["RUN.lock","battle/RUN.lock","battle/SUPERVISOR.lock"])
  assert(!fs.existsSync(path.join(directory,lock)),"production is running: "+lock);
 const started=performance.now(),batch=F.snapshot(directory),manifest=batch.manifest.manifest,cohort=JSON.parse(fs.readFileSync(source,"utf8"));
 assert.equal(cohort.schema,3,"regional source schema");
 assert.equal(cohort.mapSeed,manifest.seed,"regional map seed");
 assert.deepEqual(cohort.policy,manifest.policy,"regional policy");
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),entries=new Map(manifest.entries.map(e=>[e.id,e]));
 const rows=new Map(batch.rows.map(r=>[r.id,r])),battle=new Map(batch.battle.map(r=>[r.id,r]));
 const signatures=new Map(batch.rows.filter(r=>r.signature).map(r=>[r.signature,r.id]));
 const result={source:path.basename(source),region:cohort.region,eligible:0,screened:0,adopted:[],rejected:[],keptPassing:0};
 for(const stage of cohort.stages){
  if(result.screened>=limit)break;
  const entry=entries.get(stage.id),old=rows.get(stage.id);
  if(!entry||entry.region!==cohort.region||!old||!samePlan(stage,entry,manifest))continue;
  result.eligible++;
  if(battle.get(entry.id)?.passed){result.keptPassing++;continue;}
  const shape=P.preflight(L,stage.draft);if(!shape.passed){result.rejected.push({id:entry.displayId,flags:shape.flags});continue;}
  const signature=hash(L.signature(stage.draft)),owner=signatures.get(signature);
  if(owner&&owner!==entry.id){result.rejected.push({id:entry.displayId,flags:["DUPLICATE"]});continue;}
  result.screened++;
  const trial=B.screen(L,C,entry,{draft:stage.draft,settings:stage.settings},null);
  if(!trial.passed){result.rejected.push({id:entry.displayId,flags:trial.flags});continue;}
  const previous=battle.get(entry.id),nextStage={...old,draft:structuredClone(stage.draft),settings:structuredClone(stage.settings),
   signature,attempt:(old.attempt??0)+1,action:"INDEPENDENT_COHORT_REUSE",state:"PREFLIGHT",flags:[],proof:null};
  const nextBattle={...trial,attempt:(previous?.attempt??0)+1,action:"INDEPENDENT_COHORT_REUSE",sourceBatch:result.source,
   trials:previous?.trials??[]};
  atomic(path.join(directory,"stages",entry.displayId+".json"),nextStage);
  atomic(path.join(directory,"battle",entry.displayId+".json"),nextBattle);
  rows.set(entry.id,nextStage);battle.set(entry.id,nextBattle);signatures.delete(old.signature);signatures.set(signature,entry.id);
  result.adopted.push(entry.displayId);
 }
 const all=[...battle.values()],elapsedMs=Math.round(performance.now()-started);
 atomic(path.join(directory,"battle","status.json"),status(manifest,all,result.screened,elapsedMs));
 atomic(path.join(directory,"battle","learning.json"),Learning.learn(all));
 return {...result,elapsedMs,checked:all.length,passed:all.filter(r=>r.passed).length,certified:0};
}
module.exports={samePlan,status,reuse};
if(require.main===module){const [directory,source,limit]=process.argv.slice(2);if(!directory||!source)throw Error("usage: mass-reuse.cjs directory regional-checkpoint.json [limit]");console.log(JSON.stringify(reuse(directory,source,{limit:limit===undefined?Infinity:+limit})));}
