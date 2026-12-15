"use strict";
// Standalone, experimental A/B: not part of production proof binding.
// Compare exact completed predecessor settlement prefixes against the actual
// current growth implementation, including full ledger, state and shop RNG.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),{performance}=require("node:perf_hooks");
const root=path.resolve(__dirname,".."),L=require("../lab-core.cjs"),{loadCore}=require("../../stage-core.cjs"),economy=require("../economy.cjs"),{hash}=require("../proof-key.cjs");
const checkpoint=process.env.LAB_PREFIX_CHECKPOINT??path.join(root,"region-batches/region-1-seed-50.json");
const b=JSON.parse(fs.readFileSync(checkpoint,"utf8"));
assert(b.stages.every(s=>s.draft),"benchmark requires immutable complete draft list");
const drafts=structuredClone([...(b.older??[]),...(b.previous??[]),...b.stages.map(s=>s.draft)]);
const sourcePath=path.join(root,"regional-growth.cjs");
const source=fs.readFileSync(sourcePath,"utf8");
const fullPolicies=["save","weapon","shotgun","rifle","split","skill","mixed"];
const selectedPolicies=process.env.LAB_PREFIX_POLICIES?.split(",")??fullPolicies;
assert(selectedPolicies.length&&selectedPolicies.every(p=>fullPolicies.includes(p)),"unsupported fixture policy");
const cohortIdentity=hash(["growth-settlement-prefix-shadow-v1",L.proofRevision(),b.region,b.mapSeed,b.policy,b.cohort,drafts]);
function patch(src,a,z){
 assert.equal(src.split(a).length,2,"source anchor changed: "+a.slice(0,70));
 return src.replace(a,z);
}
function instrument(enabled){
 // Each factory owns its own prefix cache. No disk reuse or mutable references
 // across revisions/cohorts; cap prefix storage to avoid unbounded memory.
 let src=patch(source,"const policies="+JSON.stringify(fullPolicies)+";","const policies="+JSON.stringify(selectedPolicies)+";");
 src=patch(src,"const stateCache=new Map(),memo=new Map(),routeCache=new Map();let prepared=0,settlementReuses=0,settlementReplays=0;",
  "const stateCache=new Map(),memo=new Map(),routeCache=new Map(),prefixes=new Map();let prepared=0,settlementReuses=0,settlementReplays=0,settlementCalls=0,prefixHits=0,settlementMs=0;");
 src=patch(src,"const s=C.blank();s.seed=seed;s.labEconomy=C.validateEconomy(d.progression?.policy??C.economyPolicy);let r=shopSeed>>>0;const random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;},ledger=[];",
  "let s=C.blank();s.seed=seed;s.labEconomy=C.validateEconomy(d.progression?.policy??C.economyPolicy);let r=shopSeed>>>0;const random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;};let ledger=[];");
 src=patch(src,"for(const id of route){const source=known.get(id);",
  "for(let j=0;j<route.length;j++){const id=route[j],prefixKey="+(enabled?("JSON.stringify(["+JSON.stringify(cohortIdentity)+",seed,s.labEconomy,policy,shopSeed,route.slice(0,j+1)])"):"null")+";if(prefixKey&&prefixes.has(prefixKey)){const saved=structuredClone(prefixes.get(prefixKey));s=saved.state;r=saved.rng;ledger=saved.ledger;prefixHits++;continue;}const source=known.get(id);");
 src=patch(src,"const original=C.stageData[id],before=s.coins;C.stageData[id]=def;",
  "const startSettle=performance.now();settlementCalls++;const original=C.stageData[id],before=s.coins;C.stageData[id]=def;");
 src=patch(src,"s.shop=null;s.discount=null;\n    }\n    if(!C.pathOpen",
  "s.shop=null;s.discount=null;settlementMs+=performance.now()-startSettle;if(prefixKey){prefixes.set(prefixKey,structuredClone({state:s,rng:r,ledger}));if(prefixes.size>512)prefixes.delete(prefixes.keys().next().value);}}\n    if(!C.pathOpen");
 src=patch(src,"coins:s.coins,ledger,state:s}","coins:s.coins,ledger,state:s,diagnosticRng:r}");
 src=patch(src,"cachedTargets:stateCache.size","cachedTargets:stateCache.size,settlementCalls,prefixHits,settlementMs,prefixSize:prefixes.size");
 const module=new Module(sourcePath,moduleParent());
 module.filename=sourcePath;module.paths=Module._nodeModulePaths(root);module._compile(src,sourcePath);
 const localDrafts=structuredClone(drafts);
 return module.exports.factory(loadCore(),economy,L.compile,L.idleDeathTest,L.combatRhythm,()=>localDrafts);
}
function moduleParent(){return module}
function bench(enabled,targets){
 const f=instrument(enabled),started=performance.now(),records=[];
 for(const s of targets){
  const t=performance.now(),r=f.buildStates(s.draft,{shortestOnly:true});
  const row={id:s.displayId,path:r.paths.shortest.length,rows:r.states.length,errors:r.errors.map(x=>({policy:x.policy,error:x.error})),ms:Math.round(performance.now()-t),stats:f.stats()};
  console.log(JSON.stringify({mode:enabled?"shadow":"baseline",...row}));
  records.push({row,value:structuredClone(r)});
 }
 return {records,stats:f.stats(),ms:performance.now()-started};
}
const ids=process.argv.slice(2);
const stages=(ids.length?ids:["1-4","1-7","1-15"]).map(id=>{const s=b.stages.find(s=>s.displayId===id);assert(s,"unknown displayId "+id);return s});
const baseline=bench(false,stages),shadow=bench(true,stages);
for(let i=0;i<stages.length;i++)assert.deepEqual(shadow.records[i].value,baseline.records[i].value,stages[i].displayId+" exact growth state/ledger mismatch");
assert.equal(require("../replay-journal.cjs").revision(),L.proofRevision(),"engine/semantic source changed during A/B");
assert(shadow.stats.prefixHits>0,"no prefix reuse exercised");
assert(shadow.stats.settlementCalls<baseline.stats.settlementCalls,"no actual settlement reuse");
console.log(JSON.stringify({equal:true,revision:L.proofRevision(),targets:stages.map(s=>s.displayId),policies:selectedPolicies,baselineMs:Math.round(baseline.ms),shadowMs:Math.round(shadow.ms),baseline:baseline.stats,shadow:shadow.stats,totalRows:baseline.records.reduce((n,x)=>n+x.row.rows,0),totalErrors:baseline.records.reduce((n,x)=>n+x.row.errors.length,0)}));
