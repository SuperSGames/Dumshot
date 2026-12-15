"use strict";
// Stage independently found candidates on a scratch checkpoint and submit
// them to the unchanged production RECHECK/merge pipeline. Never import a
// diagnostic "pass" bit or manufacture a local proof.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const gate=require("./lab-repair-gate.cjs");
function stagePilots(L,R,b,drafts){
 b=structuredClone(b);R.upgradeAudit(b);
 assert(["BUILD","RECHECK"].includes(b.phase),"local repair phase required");
 const seen=new Set();
 for(const d of drafts){
  assert(d&&typeof d.id==="string"&&!seen.has(d.id),"duplicate or invalid pilot");
  seen.add(d.id);
  const s=b.stages.find(x=>x.id===d.id),p=b.blueprint?.entries.find(x=>x.id===d.id)?.settings;
  assert(s&&p&&!s.local?.passed&&!gate.blocked(s),"unknown, already locally passed, or held stage");
  assert.equal(d.displayId,s.displayId);assert.equal(d.tier===3,!!s.boss);
  for(const k of ["duration","difficulty","pattern","terrain","progression"])assert.deepEqual(d[k],p[k],k+" does not match frozen blueprint");
  assert.equal(d.progression?.mapSeed,b.mapSeed);assert.deepEqual(d.progression?.policy,b.policy);
  const c=L.compile(d);assert(!c.unsupported.length,"unsupported combat");
  assert(L.spawnQuality(c.definition).passed,"spawn geometry");
  assert(L.densityQuality(d,c.definition).passed,"density");
  assert(!L.requiredComposition(d,c.definition).length,"required composition");
 }
 const pending=new Set(b.recheckPending??[]);
 for(const d of drafts){
  const s=b.stages.find(x=>x.id===d.id);s.draft=structuredClone(d);s.local=null;
  // Do not let the old failed answer outrank a newly tested draft on the next repair.
  delete s.repairCandidate;delete s.seedCandidate;delete s.activeRepairRound;
  s.history.push({phase:"IMPORT",action:"PENDING_REVALIDATION_OF_PILOT_DRAFT"});
  if(s.history.length>30)s.history.shift();pending.add(s.id);
 }
 b.phase="RECHECK";b.recheckPending=[...pending];b.cohort++;b.curve=null;
 for(const s of b.stages){s.growth=null;s.strict=null;}
 return b;
}
async function run({checkpoint,directory,files,workers=3}){
 const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L);
 const initial=JSON.parse(fs.readFileSync(checkpoint,"utf8")),drafts=files.map(f=>JSON.parse(fs.readFileSync(f,"utf8")));
 const b=stagePilots(L,R,initial,drafts),name="region-"+b.region+"-seed-"+b.mapSeed+".json",out=path.resolve(directory,name);
 assert.notEqual(path.resolve(checkpoint),out,"use a separate scratch checkpoint");
 assert(!fs.existsSync(out),"scratch checkpoint already exists; resume normally instead of overwriting");
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(out,JSON.stringify(b,null,2)+"\n");
 console.log(JSON.stringify({start:true,counts:R.summary(b).counts,pending:b.recheckPending.map(id=>b.stages.find(s=>s.id===id).displayId)}));
 const cache=require("./replay-cache-transfer.cjs"),src=cache.directory(checkpoint),dst=cache.directory(out);
 console.log(JSON.stringify({cacheImport:cache.transfer(src,dst)}));
 const pool=require("./region-parallel.cjs").create(workers,{directory}),t=performance.now();
 try{const r=await pool.step(b.region,b.mapSeed,b.recheckPending.length);
  console.log(JSON.stringify({end:true,elapsedMs:Math.round(performance.now()-t),steps:r.steps,counts:r.summary.counts,stages:r.summary.stages.map(s=>[s.displayId,s.status,s.lastFlags]),output:out}));
  return r;
 }finally{await pool.close();console.log(JSON.stringify({cacheExport:cache.transfer(dst,src)}));}
}
module.exports={stagePilots,run};
if(require.main===module){
 const [checkpoint,directory,workers,...files]=process.argv.slice(2);
 if(!checkpoint||!directory||!files.length||!Number.isInteger(Number(workers)))throw Error("usage: node pilot-cohort-recheck.cjs checkpoint scratch-dir workers draft.json ...");
 run({checkpoint,directory,workers:Number(workers),files}).catch(e=>{console.error(e.stack);process.exitCode=1;});
}
