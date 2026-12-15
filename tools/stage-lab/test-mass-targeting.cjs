"use strict";
const assert=require("node:assert/strict"),B=require("./mass-battle.cjs");
const entries=[{id:"1-1",region:1},{id:"1-2",region:1},{id:"2-1",region:2},{id:"2-2",region:2}];
const prior=new Map([
 ["1-1",{flags:["MONSTER_STUCK"]}],
 ["1-2",{flags:["ALL_KILLS_PLAYTEST_FAILED"]}],
 ["2-1",{flags:["PLAYTEST_HP_MARGIN"]}],
 ["2-2",{passed:true,flags:[]}]
]);
assert.deepEqual(B.targeted(entries,prior,"active").map(e=>e.id),["1-2","2-1"]);
assert.deepEqual(B.targeted(entries,prior,"geometry").map(e=>e.id),["1-1"]);
assert.deepEqual(B.targeted(entries,prior,"all").map(e=>e.id),["1-1","2-1","1-2"]);
assert.throws(()=>B.targeted(entries,prior,"fake"),/target family/);
console.log("mass battle queue targets measured failure family without altering pass gates");
