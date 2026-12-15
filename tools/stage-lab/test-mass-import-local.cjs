"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),zlib=require("node:zlib");
const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),R=require("./region-batch.cjs").factory(L),M=require("./mass-import-local.cjs");
const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-025-batch-001.json.gz")));
const row=archive.battle.find(r=>r.displayId==="1-4"),b=structuredClone(require("./region-batches/region-1-seed-50.json"));
const stage=b.stages.find(s=>s.id===row.id);stage.draft=null;stage.local=null;
const others=b.stages.filter(s=>s.id!==row.id&&s.draft).map(s=>s.draft);
const candidate=M.recover(L,row,others);
assert.equal(candidate.passed,true);
assert(candidate.source.endsWith("+repair"));
assert(R.adoptCandidate(b,candidate.draft),"regional gate must independently recheck the recovered draft");
assert(b.stages.find(s=>s.id===row.id).local?.passed);
console.log("mass route recovery independently passes regional local gate");
const local24=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-026-region-1-growth-routes24.json.gz")));
for(const [displayId,level] of [["1-7",3],["1-11",5]]){
 const mass=archive.battle.find(r=>r.displayId===displayId),state=C.blank();
 state.seed=mass.draft.progression.mapSeed;state.labEconomy=C.validateEconomy(mass.draft.progression.policy);
 for(const hand of state.hands){hand.owned.shotgun=level;hand.equipped="shotgun";}
 const peers=local24.stages.filter(s=>s.id!==mass.id&&s.draft).map(s=>s.draft);
 const growth=M.recoverGrowth(L,mass,state,peers);
 assert(growth.passed,displayId+" should recover both exact-build combat and local route stability");
 assert(growth.answer?.passed);
}
const current=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-026-region-1-growth-failure23.json.gz")));
const missing=current.stages.find(s=>s.displayId==="1-11"),attained=missing.repairCandidate?.growthScenario?.state;
assert(attained,"regional failure must retain its exact acquired state");
assert(attained.hands.every(h=>h.equipped==="shotgun"&&h.owned.shotgun===2));
const hard=archive.battle.find(r=>r.displayId==="1-11");
const peers=current.stages.filter(s=>s.id!==hard.id&&s.draft).map(s=>s.draft);
const rejected=M.recoverGrowth(L,hard,attained,peers);
assert.equal(rejected.passed,false,"unplayable attained build cannot be imported");
assert(rejected.answer?.flags?.includes("ALL_KILLS_PLAYTEST_FAILED"));
console.log("attained-build route recovery independently passes regional local gates");
