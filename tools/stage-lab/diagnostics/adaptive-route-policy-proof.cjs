"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../..")),req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const L=req("lab-core"),Q=req("candidate-policy"),b=require(path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json"));
function preflight(d){const c=L.compile(d),a=L.spawnQuality(c.definition),v=L.densityQuality(d,c.definition),flags=[...c.unsupported,...a.flags,...v.flags,...L.requiredComposition(d,c.definition)];return {passed:!flags.length&&a.passed&&v.passed,flags};}
const s=b.stages.find(x=>x.displayId==="1-11"),others=b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft),start=performance.now(),rates=Q.sharedRates(b.stages);
const row=Q.propose(L,s,0,others,preflight,rates);
assert.equal(row.strategy,"adaptive-route-4");assert.equal(row.probe,4);
console.log(JSON.stringify({id:s.displayId,strategy:row.strategy,margin:row.margin,elapsedMs:Math.round(performance.now()-start)}));
if(process.env.LAB_ROUTE_CONTROL){
 const saved=JSON.parse(fs.readFileSync(process.env.LAB_ROUTE_CONTROL));
 const strip=d=>({...d,answerPlan:{...d.answerPlan,actions:d.answerPlan.actions.map(({intent,...a})=>a)}});
 assert.deepEqual(strip(row.draft),strip(saved));assert.deepEqual(L.compile(row.draft),L.compile(saved));
}
const r=L.screenCandidate(row.draft,others);
console.log(JSON.stringify({passed:r.passed,flags:r.flags,fingerprint:r.baseline?.fingerprint,elapsedMs:Math.round(performance.now()-start),regionTested:false}));
assert(r.passed);
