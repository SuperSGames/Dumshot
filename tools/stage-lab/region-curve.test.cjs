"use strict";
const assert=require("node:assert/strict"),{factory}=require("./region-curve.cjs");
const draft={id:"1-1",displayId:"1-1",duration:30,route:[[0,207,460],[1,240,400]]};
const core={
 TICK:1/60,
 verificationStart:()=>({tick:0,hp:100,maxHp:100,escaped:0,kills:0,enemies:[]}),
 blocked:()=>false,
 step(g){g.tick++;if(g.tick<30)return;g.result=g.targetX===240?"won":"lost";g.bossKilled=g.result==="won";g.kills=1;}
};
const definition={duration:30,bossEncounter:true,spawns:Array(10)};
const curve=factory(core,{key:()=>"actual-build"},()=>({definition}));
const session={
 buildStates:()=>({states:[{build:{},mode:"shortest",policy:"save",shopSeed:42,state:{}}],paths:{missing:[]},errors:[]}),
 answerFor:()=>({route:draft.route})
};
const evidence=curve.initial([draft],session);
assert(evidence.passed);
assert.equal(evidence.measured.length,1);
assert.deepEqual(evidence.measured[0].rows.map(r=>r.keep),[50,75,100]);
assert.equal(evidence.measured[0].rows[2].kills,1);
const missing=curve.initial([draft],{...session,buildStates:()=>({...session.buildStates(),paths:{missing:["1-2"]}})});
assert.equal(missing.passed,false);
assert.deepEqual(missing.missing,["1-2"]);
const failed=curve.initial([draft],{...session,answerFor:()=>({route:[[0,207,460]]})});
assert.equal(failed.passed,false);
assert.equal(failed.failedId,"1-1");
console.log("Measured initial curve, missing path rejection and boss-clear handling passed");
// Rare jackpot and completionist builds must not bias ordinary difficulty.
const high={build:{skills:{power:3}},mode:"shortest",policy:"skill",shopSeed:21,ledger:[{slot:{kind:"jackpot",before:0,after:3}}],state:{}};
const extended={build:{skills:{}},mode:"extended",policy:"weapon",shopSeed:42,state:{}};
const separated=curve.initial([draft],{...session,buildStates:()=>({...session.buildStates(),states:[...session.buildStates().states,high,extended]})});
assert(separated.passed);assert.equal(separated.measured[0].stressStatesExcluded,2);
const onlyJackpot=curve.initial([draft],{...session,buildStates:()=>({...session.buildStates(),states:[high]})});
assert.equal(onlyJackpot.passed,false);assert.equal(onlyJackpot.reason,"NO_ORDINARY_GROWTH_PANEL");
console.log("Difficulty curve retains ordinary builds; high-growth-only evidence cannot certify it");
