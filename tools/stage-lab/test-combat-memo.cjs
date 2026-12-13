"use strict";
const assert=require("node:assert/strict");
const cache=require("../combat-memo.cjs")(2);
const engine={version:"a"},d={spawns:[1],route:[0],design:{revision:1,balance:"old"}},state={hp:100,weapon:1};
let calls=0;
function run(def=d,actor=state,core=engine,seed=1,mode="idle"){
 return cache(core,"1-1",def,actor)([seed,mode],()=>({result:[++calls]}));
}
run().result[0]=-10;
assert.equal(run({...d,route:[2],design:{...d.design,revision:2}}).result[0],1);
assert.equal(run(d,state,engine,2).result[0],2);
assert.equal(run(d,state,engine,1,"fixed").result[0],3);
assert.equal(run(d,{...state,weapon:2}).result[0],4);
assert.equal(run({...d,spawns:[2]}).result[0],5);
assert.equal(run().result[0],6); // evicted
assert.equal(run({...d,design:{...d.design,balance:"new"}}).result[0],7);
assert.equal(run(d,state,{...engine}).result[0],8);
engine.version="b";
assert.equal(run().result[0],9);
console.log("Combat cache separates engines, seeds, modes, builds, balance and spawns");
