"use strict";
const assert=require("node:assert/strict");
const policy=require("./candidate-policy.cjs");
const flags=["MONSTER_STUCK"], witness={nearby:[{}]};
const stage={id:"x",attempts:0,settings:{seed:1},lastFlags:flags,history:[{flags,detail:{witness}}],seedCandidate:{v:99}};
const batch={schema:3,phase:"BUILD",steps:0,cohort:0,budget:10,stages:[stage],auditRevision:"collision-cache-10"};
let screens=0;
const L={
 repairCombatCandidate:(base,f,v,w)=>{assert.deepEqual(w,witness);return {v};},
 draftCandidate:({seed})=>({v:seed}),
 compile:d=>({definition:d}),spawnQuality:()=>({passed:true}),densityQuality:()=>({passed:true}),
 similarities:d=>[{score:[.7,.1,.5][d.v]??0}],
 screenCandidate:d=>{screens++;assert.equal(d.v,1);return {passed:true,baseline:{fingerprint:"test"}};}
};
const R=require("./region-batch.cjs").factory(L);
const rows=[2,0,1].map(repairVariant=>{
 const b=structuredClone(batch);
 R.step(b,{candidateOnly:true,targetId:"x",repairVariant});
 return b.stages[0].candidatePreview;
});
assert.equal(screens,0);
assert.equal(new Set(rows.map(x=>x.hash)).size,3);
const choice=policy.choose(rows);
const parallel=structuredClone(batch);
R.step(parallel,{targetId:"x",choice});
R.step(batch,{targetId:"x"});
assert.equal(screens,2);
assert.deepEqual(batch,parallel);
assert(stage.local.passed);
for(let i=0;i<5;i++)policy.record(stage,stage.lastChoice,false);
assert(stage.repairStats[choice.key].retired);
const fragile={attempts:0,lastFlags:["INPUT_SENSITIVE"],settings:{seed:1},
 seedCandidate:{route:Array(12).fill([0,207,460])}};
const probes={...L,similarities:()=>[],previewRoute:()=>({v:2}),
 refineWindow:(_,variant)=>({v:variant}),previewMargin:d=>[-200,52,21][d.v]};
const choices=[0,1,2].map(i=>policy.propose(probes,fragile,i,[],()=>({passed:true})));
assert.equal(policy.choose(choices).strategy,"window-1");
assert.equal(policy.choose(choices.reverse()).margin,52);
console.log("Mock design, witness, selection, single verification and retirement passed");

const failedInput={seed:12345,mode:"fixed-origin",minimum:true};
const idleStage={...fragile,lastFlags:["MONSTER_STUCK"],history:[
 {flags:["MONSTER_STUCK"],detail:{idle:"stuck",idleScenario:failedInput}}
]};
const idleCandidates={
 ...probes,
 repairCombatCandidate:(_base,_flags,variant)=>({v:variant}),
 previewRoute:()=>assert.fail("A new player's route cannot fix a no-input failure"),
 previewIdle:(draft,scenario)=>{
  assert.deepEqual(scenario,failedInput);
  return {passed:draft.v===2,reason:"MONSTER_STUCK"};
 },
 previewMargin:()=>32
};
const repairs=[0,1,2].map(i=>policy.propose(idleCandidates,idleStage,i,[],()=>({passed:true})));
assert.equal(policy.choose(repairs).variant,2);
