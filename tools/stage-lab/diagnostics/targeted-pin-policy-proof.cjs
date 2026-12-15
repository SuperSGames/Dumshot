"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../..")),req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const L=req("lab-core"),Q=req("candidate-policy");
const b=require(path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json"));
function preflight(d){const c=L.compile(d),s=L.spawnQuality(c.definition),de=L.densityQuality(d,c.definition),flags=[...c.unsupported,...s.flags,...de.flags,...L.requiredComposition(d,c.definition)];return {passed:!flags.length&&s.passed&&de.passed,flags};}
for(const id of (process.env.LAB_TARGET_IDS??"1-2,1-3").split(",")){
 const start=performance.now(),s=b.stages.find(x=>x.displayId===id),others=b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft),planSettings=b.blueprint.entries.find(x=>x.id===s.id).settings;
 const row=Q.propose(L,s,2,others,preflight,{profiles:[],planSettings});
 assert.equal(row.strategy,"targeted-pin-redesign");assert(row.pinTrial.accepted);
 if(process.env.LAB_SAVED_PASSES)assert.deepEqual(row.draft,JSON.parse(fs.readFileSync(path.join(process.env.LAB_SAVED_PASSES,id+"-targeted-pin.json"))));
 console.log(JSON.stringify({id,strategy:row.strategy,margin:row.margin,pinTrial:row.pinTrial,elapsedMs:Math.round(performance.now()-start)}));
 const r=L.screenCandidate(row.draft,others);
 console.log(JSON.stringify({id,passed:r.passed,flags:r.flags,primaryIdle:r.basic?.primary?.passed,minimumIdle:r.basic?.minimum?.passed,fingerprint:r.baseline?.fingerprint,elapsedMs:Math.round(performance.now()-start),regionTested:false}));
 assert(r.passed,"full local proof failed");
}
