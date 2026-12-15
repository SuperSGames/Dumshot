"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L),P=require("./pilot-cohort-recheck.cjs"),Route=require("./route-recovery-pilot.cjs");
const checkpoint=require("./region-batches/region-1-seed-50.json"),pilot=require("./reports/team-cycle-006-local-pilot-1-14.json");
const raw=structuredClone(checkpoint),stage=raw.stages.find(s=>s.id===pilot.id);
// Recheck a fixture via a nonpassing stage. This does not assert a local pass.
stage.local=null;stage.draft=null;stage.phase="BUILD";stage.repairCandidate={draft:structuredClone(pilot)};
raw.phase="BUILD";raw.blocker=null;delete raw.recheckPending;
const staged=P.stagePilots(L,R,raw,[pilot]),s=staged.stages.find(s=>s.id===pilot.id);
assert(staged.recheckPending.includes(s.id));assert.equal(s.local,null);assert.deepEqual(s.draft,pilot);assert(!s.repairCandidate);assert.equal(raw.stages.find(s=>s.id===pilot.id).draft,null);
assert.throws(()=>P.stagePilots(L,R,raw,[pilot,pilot]),/duplicate/);
for(const [key,v] of [["duration",pilot.duration+1],["difficulty",999],["terrain","unknown"],["pattern","unknown"],["progression",{...pilot.progression,mapSeed:999}]])
 assert.throws(()=>P.stagePilots(L,R,raw,[{...pilot,[key]:v}]),/blueprint/);
assert.throws(()=>P.stagePilots(L,R,raw,[{...pilot,displayId:"invalid"}]));
assert.throws(()=>P.stagePilots(L,R,raw,[{...pilot,tier:3}]));
const already=structuredClone(raw);already.stages.find(s=>s.id===pilot.id).draft=pilot;already.stages.find(s=>s.id===pilot.id).local={passed:true};assert.throws(()=>P.stagePilots(L,R,already,[pilot]),/already locally passed/);
const packed={attempts:0,lastFlags:["ALL_KILLS_PLAYTEST_FAILED"],seedCandidate:{packBurst:true,route:[[0,207,460],[60,250,400]]}};
assert.equal(Route.kindFor(packed),"pack-aware");
assert.equal(Route.kindFor({...packed,lastFlags:["IDLE_CLEAR"]}),null);
assert.equal(Route.kindFor({...packed,lastFlags:["MONSTER_STUCK"],history:[{flags:["MONSTER_STUCK"],detail:{idleScenario:{seed:50,mode:"real-no-input"}}}]}),null);
assert.equal(Route.kindFor({...packed,lastFlags:["INPUT_SENSITIVE"],seedCandidate:{...packed.seedCandidate,packBurst:false}}),"cluster-dodge");
console.log("Pilot staging rejects changed plan, duplicate, wrong tier/id, and existing local proof; exact pending revalidation only; route lane excludes idle failures");
