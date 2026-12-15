"use strict";
const assert=require("node:assert/strict"),G=require("./regional-growth.cjs").coverage,L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
const core=G.corePlans(),actual=G.plans(C,{id:"2-1"});assert.equal(core.length,9);assert.deepEqual(actual.slice(0,9),core);
const keys=new Set(actual.filter(p=>p.kind==="pair").map(p=>p.left+":"+p.right));for(const k of ["pistol:shotgun","pistol:rifle","shotgun:pistol","rifle:pistol","rifle:shotgun"])assert(keys.has(k),k);
const large={weapons:Array.from({length:20},(_,i)=>({id:"weapon"+i})),skills:Array.from({length:20},(_,i)=>({id:"skill"+i}))};
const pairs=new Set(),skills=new Set(),synergies=new Set(),hybrids=new Set();let max=0;
for(let i=0;i<200;i++){
 const p=G.plans(large,{id:(Math.floor(i/5)+1)+"-"+i%5});max=Math.max(max,p.length);
 for(const x of p){if(x.kind==="pair")pairs.add(x.left+":"+x.right);if(x.kind==="skill")skills.add(x.skill);if(x.kind==="synergy")synergies.add(x.skills.join(":"));if(x.kind==="hybrid")hybrids.add(x.weapon+":"+x.skill);}
}
assert.equal(pairs.size,400);assert.equal(skills.size,20);assert.equal(synergies.size,190);assert.equal(hybrids.size,400);assert(max<=57);
const notAttained=G.describe(C,{id:"2-1"},[{mode:"shortest",policy:"pair:pistol:shotgun",build:{left:"pistol",right:"pistol"},passed:true}],{expectedModes:["shortest"]});
assert.equal(notAttained.extraAttained,0);assert.equal(notAttained.complete,false);assert.equal(notAttained.notAttained.length,1);
console.log(JSON.stringify({synthetic:{weapons:20,skills:20,orderedPairsCovered:pairs.size,skillsSampled:skills.size,skillPairs:synergies.size,weaponSkillPairs:hybrids.size,slots:200,maxPoliciesPerSlot:max},current:{core:core.length,expanded:actual.length}}));
// Real attained purchase states; actual predecessor combat and economy, not
// hand-constructed hypothetical maximum builds.
const batch=require("./region-batches/region-1-seed-50.json"),d=batch.stages.find(s=>s.displayId==="1-2").draft,session=L.candidateGrowth(batch.stages.map(s=>s.draft).filter(Boolean)),t=performance.now();
const base=session.buildStates(d,{shortestOnly:true}),p=session.buildStates(d,{shortestOnly:true,coreOnly:false});
assert.equal(base.states.length,9);assert.deepEqual(p.states.slice(0,9),base.states);assert.deepEqual(p.errors,[]);
const report=G.describe(C,d,p.states.map(r=>({...r,passed:false})),{expectedModes:["shortest"]});assert(report.complete);assert.equal(p.states.length,G.plans(C,d).length);
console.log(JSON.stringify({scope:"actual reachable purchase states only, no combat certification",ms:Math.round(performance.now()-t),states:p.states.length,distinctBuilds:new Set(p.states.map(r=>JSON.stringify(r.build))).size,extraAttained:report.extraAttained,notAttained:report.notAttained,stats:session.stats()}));
const old=require("./reports/team-cycle-017-split-failure.json"),source=require("./reports/team-cycle-012-contact-production-screen.json").draft;
const signals=G.weaponRisk(C,source,old.rows.map(r=>({...r,mode:"shortest",answer:{passed:r.passed,hp:r.hp,kills:r.kills}})));
assert(signals.risks.some(r=>r.policy==="split"));console.log(JSON.stringify({scope:"nominal damage risk from recorded actual combat; not causal proof",signals}));
