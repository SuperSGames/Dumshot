"use strict";
const assert=require("node:assert/strict");
const C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs"),E=require("./economy.cjs");
const {replay}=require("./diagnostics/crowd-replay.cjs");
const {repair}=require("./pressure-reach.cjs");
const d=require("./diagnostics/short-fan.json"),state=E.resolve(d.id,d.progression).state;
const seed=289971689,old=L.compile(d).definition;
const baseline=replay(C,L,d,old,state,seed,"real-no-input",true);
assert.equal(baseline.result,"timeout");
assert.equal(baseline.stuck,null);
const {player,survivors,sources}=baseline.evidence;
const actors=survivors.filter(e=>e.pattern).map(e=>({large:true,bornTick:e.bornTick,launched:sources[e.uid].shots,hits:sources[e.uid].hits}));
assert.ok(actors.some(a=>a.launched>0&&!a.hits));
assert.equal(repair(d,{player:{y:200},sources:actors}).length,0);
const [{draft}]=repair(d,{player:{y:player[1]},sources:actors});
const built=L.compile(draft);
assert.deepEqual(built.unsupported,[]);
assert.equal(draft.waves.find(w=>w.screenPattern).damageFactor,d.waves.find(w=>w.screenPattern).damageFactor);
let rows=0;
for(const variant of [state,E.resolve(d.id,{...d.progression,endlessRuns:[]},"boss","save").state]){
 for(const value of new Set([variant.seed,42,12345,289971689,314159265,987654321].filter(Number.isInteger))){
  for(const mode of ["real-no-input","fixed-origin","authored"]){
   const r=replay(C,L,draft,built.definition,variant,value,mode);
   assert.equal(r.result,mode==="authored"?"won":"lost",JSON.stringify(r));
   assert.ok(!r.stuck&&!r.overlap&&!r.escaped);
   if(mode!=="authored")assert.equal(r.hp,0);
   rows++;
  }
 }
}
console.log("Short fan timeout reproduced and repaired",rows,"replays passed");
