"use strict";
// Real cold local verification through the production candidate policy.
const assert=require("node:assert/strict"),path=require("node:path");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../..")),req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const L=req("lab-core"),Q=req("candidate-policy"),R=req("region-batch").factory(L);
const b=R.init({mapSeed:50}),s=b.stages.find(x=>x.displayId==="1-3"),checkpoint=require(path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json"));
const others=checkpoint.stages.filter(x=>x.id!==s.id&&x.draft).map(x=>x.draft);
function preflight(d){const c=L.compile(d),sp=L.spawnQuality(c.definition),de=L.densityQuality(d,c.definition),flags=[...c.unsupported,...L.requiredComposition(d,c.definition),...sp.flags,...de.flags];return {passed:!flags.length&&sp.passed&&de.passed,flags};}
const t=performance.now(),row=Q.propose(L,s,0,others,preflight,{profiles:[]});
console.log(JSON.stringify({strategy:row.strategy,probe:row.probe,margin:row.margin,pinTrial:row.pinTrial,elapsedMs:Math.round(performance.now()-t)}));
assert.equal(row.strategy,"pin-safe-redesign");assert(row.pinTrial.accepted);
const r=L.screenCandidate(row.draft,others);
console.log(JSON.stringify({passed:r.passed,flags:r.flags,idlePrimary:r.basic?.primary?.passed,idleMinimum:r.basic?.minimum?.passed,fingerprint:r.baseline?.fingerprint,elapsedMs:Math.round(performance.now()-t),scope:"full local only; no region certification"}));
assert(r.passed,"full local proof failed");
