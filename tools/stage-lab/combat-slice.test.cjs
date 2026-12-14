"use strict";
const assert=require("node:assert/strict");
const slice=require("../combat-slice.cjs"),causal=require("./causal-learning.cjs");
const rows={};
let calls=0;
const replay=(seed=1)=>slice.sample(["route",seed],()=>({calls:++calls}));
slice.begin(rows);
replay();
slice.end();
slice.begin(rows,0);
assert.equal(replay().calls,1);
assert.throws(()=>replay(),/yield combat/);
assert(slice.end());
slice.begin(structuredClone(rows));
assert.equal(replay().calls,1);
assert.equal(replay().calls,2);
assert.equal(replay(2).calls,3);
assert(!slice.end());
const stats=causal.collect([{id:"s",causalLearning:[{
 revision:causal.REVISION,family:"idle",context:"miss",
 rows:Array(3).fill({kind:"bad",gain:1,fullPassed:false}).concat(Array(4).fill({kind:"unknown",gain:0}))
}]}]);
assert.deepEqual(causal.choose([{kind:"bad"},{kind:"unknown"}],stats,"idle","miss",0),[{kind:"unknown"}]);
console.log("Combat resume, independent repeats, seed isolation and strategy retirement passed");
