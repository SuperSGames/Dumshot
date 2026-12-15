"use strict";
const assert=require("node:assert/strict"),P=require("./weapon-policy-search.cjs");
const C={validateEconomy:structuredClone},policy={weaponStats:{pistol:{damage:24,delay:.27,count:1,spread:.12},blaster:{damage:9,delay:.6,count:2,spread:.2},beam:{damage:12,delay:.4,count:1,spread:.1}}};
const scenario=(left,right)=>({state:{labEconomy:structuredClone(policy),coins:23,skills:{a:1}},route:[[0,207,460]],build:{left,right}});
const w=[{id:"mixed",role:"failure",scenario:scenario("blaster","beam")},{id:"control",role:"control",scenario:scenario("beam","beam")}],before=JSON.stringify(w),pol=JSON.stringify(policy);
let n=0;const out=P.search(C,policy,w,(w,s)=>{
 n++;assert.equal(s.coins,23);assert.equal(s.labEconomy.weaponStats.pistol.damage,24);const z=s.labEconomy.weaponStats;
 const pass=w.role==="failure"?z.blaster.delay<.6||z.beam.damage>12:z.beam.damage===12;
 return {passed:pass,hp:pass?90:0,kills:pass?100:50};
});
assert.equal(out.selected.name,"blaster:delay:0.85");assert(out.experimentalOnly);assert(out.trials.some(t=>t.fixed===1&&!t.retained&&!t.eligible));assert.equal(before,JSON.stringify(w));assert.equal(pol,JSON.stringify(policy));assert.equal(n,2*out.trials.length);
const blocked=P.search(C,policy,w,()=>({passed:false,hp:0,kills:0}));assert(!blocked.selected);assert(!blocked.baselineControlsPassed);
assert.throws(()=>P.search(C,policy,[w[0]],()=>{}),/require failure and passing control/);
console.log("Bounded catalog-independent shared policy search, baseline and control retention, immutable states, no certification passed.");
let calls=0;const early=P.search(C,policy,w,(w,s)=>{calls++;const z=s.labEconomy.weaponStats;const passed=w.role==="failure"?z.blaster.delay<.6||z.beam.damage>12:z.beam.damage===12;return {passed,hp:passed?90:0,kills:passed?100:50};},{fast:true});
assert.equal(early.selected.name,out.selected.name);assert(calls<n);assert(early.trials.some(t=>!t.complete&&!t.eligible));console.log("Early rejection avoids unnecessary counterfactual control replays without promoting an incomplete candidate.");
