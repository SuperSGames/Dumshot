"use strict";
const assert=require("node:assert/strict"),C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs"),E=require("./economy.cjs"),{simulate}=require("./route-probability.cjs"),{factory}=require("./weapon-route-probe.cjs"),slice=require("../combat-slice.cjs");
const {draft}=require("./reports/throughput-534-drafts.json").find(x=>x.stage==="1-16");
const def=L.compile(draft).definition,state=E.resolve(draft.id,draft.progression??{}).state,opts={force:true,tacticalOnly:true,start:4,limit:2},probe=factory(C,simulate);
let t=performance.now(),batch=probe.probe(draft.id,def,state,opts),baseline=L.candidateGrowth([]).repairWitness(draft,def,state,batch.rows[0].route).answer,oldMs=Math.round(performance.now()-t);
assert(baseline.passed);assert.equal(batch.rows.length,2);
let replays=0,checked=null;
t=performance.now();
const session=L.candidateGrowth([]),candidate=row=>{replays++;checked=session.repairWitness(draft,def,state,row.route)?.answer;return !!checked?.passed;};
const early=probe.probe(draft.id,def,state,{...opts,onCandidate:candidate}),newMs=Math.round(performance.now()-t);
assert(early.accepted);assert.equal(early.rows.length,1);assert.equal(replays,1);assert.equal(early.best.name,"tactical-4");assert.deepEqual(checked,baseline);
console.log(JSON.stringify({scope:"actual route probe and independent growth replay; not region certification",legacyDrives:batch.rows.length,streamingDrives:early.rows.length,legacyMs:oldMs,streamingMs:newMs,hp:checked.hp,kills:checked.kills}));
let rejected=0;const exhausted=probe.probe(draft.id,def,state,{...opts,onCandidate:row=>{rejected++;assert(row.proof.won);return false;}});
assert(rejected>0);assert(!exhausted.accepted);assert.deepEqual(exhausted,batch);
// The nested independent combat replay must survive a time-slice yield
// without changing the continuation key or skipping a candidate.
const rows={},progress={};let attempts=0,resumed;
while(!resumed&&attempts++<250){
 slice.begin(rows,15,progress);
 try{resumed=probe.probe(draft.id,def,state,{...opts,onCandidate:candidate});}
 catch(e){assert.equal(e.message,"yield combat slice");}
 finally{assert.equal(slice.status().conflict,false);slice.end();}
}
assert(resumed?.accepted);assert(attempts>1);assert.deepEqual(resumed.best,early.best);assert.deepEqual(checked,baseline);
console.log(JSON.stringify({negativeFallbackRows:exhausted.rows.length,resumedSlices:attempts,continuationConflict:false}));
