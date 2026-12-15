"use strict";
// Real fixed-tick settlement parity. Strip the terminal snapshot to force the
// old independent predecessor replay, then compare the entire acquisition panel.
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),E=require("./economy.cjs"),C=require("../stage-core.cjs").loadCore(),{factory}=require("./regional-growth.cjs");
const b=require("./region-batches/region-1-seed-50.json"),drafts=b.stages.map(s=>s.draft),displayId=process.argv[2]??"1-2",target=b.stages.find(s=>s.displayId===displayId).draft;
function run(legacy){
 const session=factory(C,E,L.compile,L.idleDeathTest,(...args)=>{
  const answer=L.combatRhythm(...args);
  if(legacy)delete answer.settlement;
  return answer;
 },()=>drafts);
 const start=performance.now(),panel=session.buildStates(target,{shortestOnly:true});
 return {panel,stats:session.stats(),elapsedMs:Math.round(performance.now()-start)};
}
const old=run(true),next=run(false);
assert.equal(old.panel.states.length,9);assert.deepEqual(old.panel.errors,[]);
assert.deepEqual(next.panel,old.panel,"all paths, currencies, slots, offers, purchases and attained states must match independent replay");
assert(old.stats.settlementReplays>0);assert.equal(next.stats.settlementReplays,0);
assert.equal(next.stats.settlementReuses,old.stats.settlementReplays);
console.log(JSON.stringify({scope:"actual short predecessor panel, not stage certification",displayId,rows:next.panel.states.length,independentReplayMs:old.elapsedMs,reusedReplayMs:next.elapsedMs,old:old.stats,new:next.stats}));
