'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {contactPressure}=require('./damage-attribution.cjs');
test('uses actual contact sources in the same time window, not nearby enemies cited by projectile pressure',()=>{
 const hit=(tick,kind,spawnIndex,hpRemoved)=>({event:'lab-damage',tick,kind,spawnIndex,hpRemoved});
 a.deepEqual(contactPressure([
 hit(109,'projectile',34,80),hit(108,'contact',2,7),hit(111,'contact',2,8),
 hit(117,'contact',9,4),hit(118,'contact',2,0),hit(122,'contact',10,10),
 hit(123,'contact',null,20),hit(130,'contact',17,1)
 ],{tickWindow:20}),[{tick:117,spawnIndexes:[2,9],weight:19},{tick:130,spawnIndexes:[10,17],weight:11}]);
});
test('samples are capped, deterministic, and ignore unknown source indexes',()=>{
 const r=(tick,spawnIndex)=>({event:'lab-damage',tick,kind:'contact',spawnIndex,hpRemoved:1});
 a.deepEqual(contactPressure([r(40,8),r(43,6),r(44,-1),r(45,11),r(4,2),r(5,3),r(6,4)],{tickWindow:20,limit:1}),[{tick:6,spawnIndexes:[2,3,4],weight:3}]);
 a.throws(()=>contactPressure([],{limit:9}),/limit/);
});
