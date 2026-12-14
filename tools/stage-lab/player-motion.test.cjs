"use strict";
const assert=require("node:assert/strict"),C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs");
const practice=process.argv.includes("--practice");
const rows=practice?require("./reports/movement-532-drafts.json"):require("./reports/fresh-50-v7-drafts.json");
assert(rows.length);
let ticks=0,peak=0;
for(const {stage,draft} of rows){
 const {id,state,definition}=L.playtestPrepare(draft);
 for(const mode of ["route","corner"]){
  const g=C.verificationStart({...structuredClone(state),seed:1},id,structuredClone(definition));
  let i=0,held=0,run=0;
  while(!g.result&&g.tick<(draft.duration+45)*60){
   const route=draft.route;
   while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
   g.targetX=mode==="route"?route[i][1]:402;
   g.targetY=mode==="route"?route[i][2]:668;
   const {x,y,distance}=g,limit=g.stats.speed*C.TICK;
   C.step(g,C.TICK);
   const d=Math.hypot(x-g.x,y-g.y);
   assert(d<=limit+1e-7,stage+" speed "+g.tick+" "+d);
   assert(!C.blocked(g,g.x,g.y),stage+" collision "+g.tick);
   assert(g.x>=12-1e-7&&g.x<=402+1e-7&&g.y>=12-1e-7&&g.y<=668+1e-7);
   run=g.tick<g.arenaTick&&g.distance===distance?run+1:0;
   held=Math.max(held,run);peak=Math.max(peak,d);ticks++;
  }
  assert(held<60,stage+" scroll stalled "+held);
  if(practice&&mode==="route")assert.equal(g.result,"won",stage);
  console.log(stage,mode,g.result??"timeout",held);
 }
}
console.log({ticks,peak});
