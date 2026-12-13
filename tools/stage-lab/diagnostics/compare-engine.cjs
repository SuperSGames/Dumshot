"use strict";
// node compare-engine.cjs <previous index.html> <display ID> [repeats]
const fs=require("node:fs"),assert=require("node:assert/strict");
const {loadCore}=require("../../stage-core.cjs"),L=require("../lab-core.cjs"),E=require("../economy.cjs");
const {replay}=require("./crowd-replay.cjs");
const batch=require("../region-batches/region-1-seed-42.json");
const s=batch.stages.find(x=>x.displayId===process.argv[3]);
const draft=s.draft??s.labRepairGate?.hold?.candidate??s.seedCandidate;
const {definition}=L.compile(draft),{state}=E.resolve(s.id,draft.progression??{});
const cores=[loadCore(fs.readFileSync(process.argv[2],"utf8")),loadCore()];
const repeats=Number(process.argv[4]??2);
assert(Number.isInteger(repeats)&&repeats>0);
const times=[0,0];
let ticks=0;
for(let i=0;i<=repeats;i++){
 const rows=[];
 for(const k of i%2?[1,0]:[0,1]){
  const t=performance.now();
  rows[k]=["real-no-input","authored","fixed-origin"].map(mode=>replay(cores[k],L,draft,definition,state,289971689,mode,true));
  if(i)times[k]+=performance.now()-t;
 }
 assert.deepStrictEqual(rows[0],rows[1]);
 if(i)ticks+=rows[0].reduce((n,r)=>n+r.ticks,0);
 if(i===0)console.log(JSON.stringify(rows[0][0]));
}
console.log(JSON.stringify({versions:cores.map(c=>c.version),repeats,ticks,times,ticksPerSecond:times.map(ms=>1000*ticks/ms),speedup:times[0]/times[1]}));
