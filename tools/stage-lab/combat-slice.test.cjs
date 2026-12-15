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

// A single replay can exceed the slice timer before yielding any result rows.
const continuations={};
const battleRows={};
let ticks=0;
function* battle(){
 ticks++;yield;
 ticks++;return {ticks};
}
slice.begin(battleRows,0,continuations);
assert.throws(()=>slice.replay(["no-start"],battle),/yield combat/);
assert(slice.end());
assert.equal(ticks,0);
const perf=globalThis.performance;
let time=0;
globalThis.performance={now:()=>time};
try{
 slice.begin(battleRows,100,continuations);
 assert.throws(()=>slice.replay(["battle"],function*(){
  ticks++;
  time=101;
  yield;
  ticks++;return {ticks};
 }),/yield combat/);
 assert(slice.end());
 assert.equal(Object.keys(battleRows).length,0);
 assert.equal(ticks,1);
 slice.begin(battleRows,100,continuations);
 assert.deepEqual(slice.replay(["battle"],battle),{ticks:2});
 assert.equal(slice.status().kind,"battle");
 assert.equal(slice.status().completed,1);
 assert(!slice.end());
 assert.equal(continuations.iterator,undefined);
}finally{globalThis.performance=perf;}
console.log("A long simulation resumed without replaying prior ticks");
