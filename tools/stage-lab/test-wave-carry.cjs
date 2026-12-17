'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{carrySample,waveCarry}=require('./wave-carry.cjs');
test('samples only active aged contacts with actual spawn ticks and never counts missing provenance as old',()=>{
 const e=(type,spawn,x,hp=1)=>({type,labSpawnTick:spawn,x,y:100,hp});
 const q=carrySample({tick:750,arenaTick:780,hp:31,x:100,y:100,kills:5,escaped:1,spawnIndex:10,enemies:[
  e('animal',240,140),e('runner',430,210),e('walker',0,320),e('tank',600,121),e('walker',50,120,0),e('animal',undefined,120)
 ]});
 a.equal(q.alive,5);a.equal(q.near,4);a.equal(q.aged,3);a.equal(q.agedNear,2);a.equal(q.unknownAge,1);a.equal(q.arena,false);
});
test('kill median comes from real ended lifetimes, with boss distinguished',()=>{
 const q=waveCarry([{event:'lab-life',type:'runner',age:40},{event:'lab-life',type:'runner',age:80},{event:'lab-life',type:'boss',age:500},{event:'lab-carry',tick:60}]);
 a.deepEqual(q.lifetimes.runner,{n:2,median:60,slow:0});a.deepEqual(q.lifetimes.boss,{n:1,median:500,slow:1});a.equal(q.samples[0].tick,60);
});
