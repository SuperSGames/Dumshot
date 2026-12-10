"use strict";
const assert=require("node:assert/strict"),{factory,repairSettings}=require("./region-batch.cjs");
const seed={routeStyle:"intercept",pattern:"mixed",terrain:"brick",attempt:0,seed:42};
assert.ok(repairSettings(seed,["MONSTER_STUCK"],1).settings.tuning.entryClear>12);
assert.ok(repairSettings(seed,["UPGRADED_IDLE_CLEAR"],1).settings.tuning.pressure>1);
assert.ok(repairSettings(seed,["GROWTH_ANSWER_FAIL"],1).settings.tuning.windup>1);
const plan=["1-1","1-2"].map(id=>({id,displayId:id,tier:1,boss:false,duration:30,difficulty:1}));
let fail=true;const fake={regionPlan:()=>plan,growthCatalog:()=>({policy:{}}),policyPreview:policy=>({policy}),draftCandidate:s=>({id:s.displayId}),screenCandidate:d=>({passed:true,baseline:{fingerprint:d.id},simpleWinRate:.2,basic:{passed:true}}),regionalGrowth:()=>({audit:d=>{if(d.id==="1-2"&&fail){fail=false;return {passed:false,flags:["GROWTH_ANSWER_FAIL"],rows:[],errors:[]};}return {passed:true,paths:{missing:[]},uniqueBuilds:1,rows:[]};}}),compile:d=>({definition:d}),assess:d=>({qualityPassed:true,fingerprint:d.id,strictWarnings:[]}),similarities:()=>[]};
const runner=factory(fake);let b=runner.init({attempts:5}),invalidated=false;for(let i=0;i<30&&b.phase!=="COMPLETE";i++){runner.step(b);if(b.stages[1].lastFlags.includes("GROWTH_ANSWER_FAIL")){assert.equal(b.stages[0].growth,null);invalidated=true;}b=JSON.parse(JSON.stringify(b));}
assert.equal(b.phase,"COMPLETE");assert.ok(invalidated);assert.equal(runner.exportBundle(b).stages.length,2);
const blocked=runner.init({attempts:1});for(const s of blocked.stages)s.attempts=1;runner.step(blocked);assert.equal(blocked.phase,"BLOCKED");assert.throws(()=>runner.exportBundle(blocked));runner.extend(blocked,2);assert.equal(blocked.phase,"BUILD");
console.log("region batch orchestration regression passed");
