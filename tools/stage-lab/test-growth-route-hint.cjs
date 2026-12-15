"use strict";
const assert=require("node:assert/strict"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),L=require("./lab-core.cjs");
const d=structuredClone(require("./reports/team-cycle-012-contact-production-screen.json").draft),state=require("./reports/team-cycle-010-1-4-shotgun-contact-evidence.json").original.state;
const route=require("./reports/team-cycle-011-1-4-exact-growth.json").route;
const def=L.compile(d).definition,key=[d.id,C.fingerprint(def),E.key(E.build(state)),C.fingerprint(state.labEconomy??C.economyPolicy)].join("|");
assert(Array.isArray(route));
d.growthAnswerHints=[{key,route}];
const session=L.candidateGrowth([]),start=performance.now(),r=session.answerFor(d,def,state),stats=session.stats();
assert(r.answer.passed);assert.equal(r.source,"design-hint");assert.equal(stats.hintAttempts,1);assert.equal(stats.hintWins,1);assert.equal(stats.authoredAttempts,0);
console.log(JSON.stringify({scope:"independent actual acquired-build hint replay only",id:d.id,elapsedMs:Math.round(performance.now()-start),source:r.source,kills:r.answer.kills,hp:r.answer.hp,flags:r.answer.flags,stats}));
// A physically valid but losing hint is not evidence; fall through to another
// search. An invalid hint never even gets its independent battle.
const {factory}=require("./regional-growth.cjs"),fakeC={fingerprint:JSON.stringify,verificationStart:()=>{throw Error("fallback called");}},fakeE={key:JSON.stringify,build:()=>({})},fakeState={hands:[],labEconomy:{}},fakeDef={duration:1,route:[[0,207,460]],design:{packBurst:true}},fakeKey=["test",fakeC.fingerprint(fakeDef),fakeE.key({}),fakeC.fingerprint({})].join("|");
for(const [r,n] of [[[[0,207,460],[60,100,200]],2],[[[0,207,460],[60,999,200]],1]]){
 let calls=0;const s=factory(fakeC,fakeE,null,null,()=>{calls++;return {passed:false,kills:0};},()=>[]);
 assert.throws(()=>s.answerFor({id:"test",growthAnswerHints:[{key:fakeKey,route:r}]},fakeDef,fakeState),/fallback called/);
 assert.equal(calls,n);assert.equal(s.stats().hintAttempts,n-1);assert.equal(s.stats().hintWins,0);assert.equal(s.stats().authoredAttempts,1);
}
