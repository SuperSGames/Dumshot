"use strict";
const {Worker,isMainThread,parentPort}=require("node:worker_threads");
const assert=require("node:assert/strict");
if(isMainThread){
 (async()=>{
  let expected;
  for(const count of [1,2,3,4]){
   const pool=Array.from({length:count},()=>new Worker(__filename));
   const once=(w,seed)=>new Promise((resolve,reject)=>{
    const done=row=>{w.off("error",reject);resolve(row);};
    w.once("message",done);w.once("error",reject);w.postMessage(seed);
   });
   try{
    await Promise.all(pool.map(w=>once(w,42)));
    const start=performance.now(),rows=[];
    for(let i=0;i<12;i+=count)rows.push(...await Promise.all(pool.map((w,j)=>once(w,[42,12345,289971689,987654321][(i+j)%4]))));
    const ms=performance.now()-start;
    if(expected)assert.deepStrictEqual(rows,expected);else expected=rows;
    const ticks=rows.reduce((sum,r)=>sum+r.ticks,0);
    console.log(JSON.stringify({count,ms,ticks,ticksPerSecond:ticks*1000/ms}));
   }finally{await Promise.all(pool.map(w=>w.terminate()));}
  }
 })().catch(e=>{console.error(e);process.exitCode=1;});
}else{
 const C=require("../../stage-core.cjs").loadCore(),L=require("../lab-core.cjs");
 const {replay}=require("./crowd-replay.cjs"),d=require("./short-fan.json");
 const state=require("../economy.cjs").resolve(d.id,d.progression).state;
 const {definition}=L.compile(d);
 parentPort.on("message",seed=>parentPort.postMessage(replay(C,L,d,definition,state,seed,"real-no-input")));
}
