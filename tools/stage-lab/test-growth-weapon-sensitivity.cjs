"use strict";
const assert=require("node:assert/strict"),{factory}=require("./regional-growth.cjs");
const C={validateEconomy:p=>structuredClone(p),fingerprint:JSON.stringify},E={key:JSON.stringify,build:s=>({left:"shotgun",right:"rifle",leftLevel:2,rightLevel:1,skills:{}})};
const state={coins:17,labEconomy:{weaponStats:{pistol:{damage:24,delay:.27,count:1,damageGrowth:.28},shotgun:{damage:10,delay:.8,count:4,damageGrowth:.28},rifle:{damage:9,delay:.19,count:1,damageGrowth:.28}}},skills:{},seed:50};
const before=structuredClone(state),route=[[0,207,460],[60,150,400]],calls=[];
const session=factory(C,E,null,null,(d,def,s)=>{
 assert.deepEqual(d.route,route);assert.equal(s.coins,17);assert.equal(s.seed,50);assert.equal(s.labEconomy.weaponStats.pistol.damage,24);
 const damage=s.labEconomy.weaponStats.shotgun.damage;calls.push(damage);return {passed:damage>=12,hp:damage>=12?60:0,kills:damage>=12?100:50,flags:damage>=12?[]:["ALL_KILLS_PLAYTEST_FAILED"]};
},()=>[]);
const r=session.weaponSensitivity({id:"test",route},{duration:1,route}, {state,route});
assert(r.experimentalOnly);assert.deepEqual(calls,[10,11,12]);assert.equal(r.rows.at(-1).passed,true);assert.deepEqual(state,before);assert.equal(r.rows.at(-1).factor,1.2);
console.log("Weapon sensitivity modifies only copied equipped nonstarter damage; no attained or certified pass.");
