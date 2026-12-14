"use strict";
const assert=require("node:assert/strict");
const policy=require("./candidate-policy.cjs"),priors=require("./design-priors.cjs");
const stage={settings:{seed:73},attempts:0,tier:2,duration:45,difficulty:6};
function run(flag,after,duplicate=false,rates={}){
 const lab={
  draftCandidate:s=>({...s,tier:2,duration:45,difficulty:6}),
  previewRoute:(d,route)=>({...d,route}),
  repairCombatCandidate:(d,flags)=>({...d,repair:flags[0]}),
  similarities:d=>[{score:duplicate&&d.repair?1:0}],
  previewMargin(d,geometry,observed){
   if(d.repair||d.route!==0)return after;
   observed.flags=flag?[flag]:[];
   return flag==="IDLE_CLEAR"?-200:flag?-150:-50;
  }
 };
 return policy.propose(lab,stage,0,[],()=>({passed:true}),rates);
}
const idle=run("IDLE_CLEAR",50);
assert.equal(idle.draft.repair,"IDLE_CLEAR");
assert.equal(idle.draft.route,0);
const hard=run("ALL_KILLS_PLAYTEST_FAILED",43);
assert.equal(hard.probe,3);
assert.equal(hard.revisionTrial.accepted,true);
assert.equal(run(null,32).revisionTrial.method,"alternate-route");
assert.equal(run("PLAYTEST_HP_MARGIN",-200).draft.repair,undefined);
assert.equal(run("IDLE_CLEAR",50,true).revisionTrial.accepted,false);
const saved={draft:hard.draft,local:{passed:false},lastChoice:{...hard,passed:true}};
assert.deepEqual(priors.learned([saved]),[]);
saved.local.passed=true;
assert.equal(priors.learned([saved])[0].probe,3);
console.log("Preview repair, rollback, diversity and confirmed learning passed");
const lost={lastChoice:{...hard,passed:false}};
const history=policy.sharedRates([lost,lost,lost]);
assert.equal(run("ALL_KILLS_PLAYTEST_FAILED",50,false,history).revisionTrial,undefined);
assert.equal(run("IDLE_CLEAR",50,false,history).revisionTrial.accepted,true);
assert.equal(run("ALL_KILLS_PLAYTEST_FAILED",50,false,{outcomes:policy.trialOutcomes([lost,lost,saved])}).revisionTrial.accepted,true);
const report=require("./reports/fresh-50-v7.json");
const proof=require("./reports/fresh-50-v7-drafts.json").map(({stage,draft,fingerprint})=>{
 const row=report.rows.find(r=>r.stage===stage);
 assert.equal(row.fingerprint,fingerprint);
 return {draft,local:{passed:row.passed},lastChoice:{passed:row.passed,revisionTrial:row.trial}};
});
const learned=require("./design-priors-v7.json");
assert.equal(learned.length,proof.filter(s=>s.lastChoice.revisionTrial?.accepted).length);
for(const lesson of learned){
 const target={tier:lesson.tier,difficulty:lesson.difficulty,turrets:lesson.timing.map(t=>({kind:t.kind,fire:t.fire,col:4})),waves:[{screenPattern:true}]};
 priors.transferTiming(target,lesson);
 assert.equal(target.turrets[0].col,4);
 assert.equal(target.turrets[0].speed,lesson.timing[0].speed);
 assert.equal(target.waves[0].bulletSpeed,lesson.bulletSpeed);
}
