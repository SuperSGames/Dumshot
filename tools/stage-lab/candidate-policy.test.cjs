"use strict";
const assert=require("node:assert/strict");
const policy=require("./candidate-policy.cjs");
const flags=["MONSTER_STUCK"], witness={nearby:[{}]};
const stage={id:"x",attempts:0,settings:{seed:1},lastFlags:flags,history:[{flags,detail:{witness}}],seedCandidate:{v:99}};
const batch={schema:3,productionRevision:522,phase:"BUILD",steps:0,cohort:0,budget:10,stages:[stage],auditRevision:"collision-cache-10"};
let screens=0;
const L={
 proofRevision:()=>"mock-candidate-proof",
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

// An observed idle-clear must give a real causal repair an early trial.
// The worker still sends the selected draft through the regular full verifier.
const repeated={...idleStage,attempts:1,lastFlags:["IDLE_CLEAR"],history:[
 {flags:["IDLE_CLEAR"],detail:{idle:"won",idleScenario:failedInput}}
]};
let diagnoses=0;
const measured={...idleCandidates,
 previewIdle:(draft,scenario)=>{assert.deepEqual(scenario,failedInput);return draft.v===3?{passed:true}:{passed:false,seed:scenario.seed,mode:scenario.mode,reason:"IDLE_CLEAR"};},
 measuredRepair:(base,report,others,memory,turn)=>{
  diagnoses++;assert.equal(turn,1);assert.equal(report.basic.minimum.reason,"IDLE_CLEAR");
  return {improved:true,draft:{v:3},report:{passed:true},learning:{selected:"reachable-fan",tried:["center-lane"]}};
 },
 previewMargin:()=>50
};
const proposed=[0,1,2].map(i=>policy.propose(measured,repeated,i,[],()=>({passed:true})));
assert.equal(diagnoses,1);
assert.equal(policy.choose(proposed).strategy,"measured-idle");
assert.equal(policy.choose(proposed).revisionTrial.learning.selected,"reachable-fan");
assert.equal(policy.choose(proposed).revisionTrial.fullPassed,true);
console.log("First observed no-input failure routes to measured causal repair before blind tuning");

const learner={...repeated,id:"learner",causalLearning:[]};
const lesson={revision:require("./causal-learning.cjs").REVISION,family:"idle-pressure",context:"no-hit",scenario:"fixed",rows:[{kind:"tracked-cadence",gain:-1,fullPassed:false}]};
const failed={...measured,measuredRepair:()=>({improved:false,learning:lesson})};
const rejected=policy.propose(failed,learner,0,[],()=>({passed:true}));
assert.deepEqual(rejected.lessons,[lesson]);
policy.learn(learner,rejected.lessons);policy.learn(learner,rejected.lessons);
assert.equal(learner.causalLearning.length,1);
assert.equal(policy.sharedRates([learner]).causal["idle-pressure|no-hit|tracked-cadence"].attempts,1);
console.log("Failed causal experiment is retained once and informs other candidates");

const causal=require("./causal-learning.cjs"),laterGate={passed:false,flags:["PLAYTEST_HP_MARGIN"]};
assert.equal(causal.repairRegressed(["MONSTER_STUCK"],laterGate,false),true);
assert.equal(causal.repairRegressed(["MONSTER_STUCK"],laterGate,true),false);
assert.equal(laterGate.passed,false);
console.log("A corrected failed scenario may expose a later gate, but never becomes a pass");

// One bounded adaptive slot for authored-route failures; unchanged window
// and other tactical alternatives, no new route for an idle failure.
const routeCalls=[];
const adaptive={...probes,previewRoute:(_,v)=>{routeCalls.push(v);return {v:10+v};},previewMargin:()=>55};
const a0=policy.propose(adaptive,fragile,0,[],()=>({passed:true}));
assert.equal(a0.strategy,"adaptive-route-4");assert.equal(a0.probe,4);
assert.equal(policy.propose(adaptive,fragile,1,[],()=>({passed:true})).strategy,"window-1");
assert.equal(policy.propose(adaptive,fragile,2,[],()=>({passed:true})).probe,5);
assert.deepEqual(routeCalls,[4,5]);
const short={...fragile,lastFlags:["ALL_KILLS_PLAYTEST_FAILED"],seedCandidate:{route:[[0,207,460],[60,250,400]]}};
assert.notEqual(policy.propose(adaptive,short,0,[],()=>({passed:true})).strategy,"adaptive-route-4");
assert.equal(policy.propose(adaptive,short,1,[],()=>({passed:true})).probe,4);
console.log("Adaptive route candidate coverage without duplicate probes or replacing other slots passed");
