"use strict";
// Candidate-only recovery for measured short-range growth damage. Re-run
// actual combat and idle with the supplied legal state; never certify a
// growth path from a supplied state or candidate preview.
const fs=require("node:fs"),P=require("./route-recovery-pilot.cjs");
function propose(L,C,d,state){
 if(!d?.packBurst||!state?.hands?.some(h=>h.equipped==="shotgun"))return {reason:"not a short-range pack build"};
 const def=L.compile(d).definition,initial=L.combatRhythm(d,def,state,{growth:true});if(initial.passed)return {reason:"authored growth answer already passed"};
 const p=P.drive(C,d.id,def,state,"pack-aware");if(!p.proof.won)return {reason:"pack path did not clear"};
 const measured=L.combatRhythm({...d,route:p.route},{...def,route:p.route},state,{growth:true});if(measured.passed)return {reason:"pack path already passes; use route-only recovery",route:p.route};
 const source=measured.damageEvidence?.sources?.[0];
 if(source?.category!=="large"||!source.large||source.amount<(measured.damageEvidence?.unattributed?.amount??0))return {reason:"no dominant identified large actor"};
 const indices=d.waves.map((w,i)=>w.screenPattern&&w.tick===source.bornTick&&w.type===source.kind&&w.motion==="stationary"&&w.aimMode==="track"?i:-1).filter(i=>i>=0);
 if(indices.length!==1)return {reason:"ambiguous stationary actor",source};
 const i=indices[0],w=d.waves[i],trials=[];
 for(const add of [.6,.3]){
  if(!Number.isFinite(w.windup)||w.windup+add>2)continue;
  const q=structuredClone(d);q.waves[i].windup=Math.round((w.windup+add)*100)/100;q.revision=(q.revision??1)+1;
  const b=L.compile(q);if(b.unsupported.length||!L.spawnQuality(b.definition).passed||!L.densityQuality(q,b.definition).passed||L.requiredComposition(q,b.definition).length)continue;
  const drive=P.drive(C,q.id,b.definition,state,"pack-aware");
  if(!drive.proof.won||drive.route.length>40){trials.push({windup:q.waves[i].windup,won:false});continue;}
  const report=L.combatRhythm({...q,route:drive.route},{...b.definition,route:drive.route},state,{growth:true});if(!report.passed){trials.push({windup:q.waves[i].windup,flags:report.flags});continue;}
  const idle=L.idleDeathTest(q,b.definition,state);if(!idle.passed){trials.push({windup:q.waves[i].windup,idle:idle.reason});continue;}
  // Stock production growth solver must pass too, not just the external route.
  const stock=L.candidateGrowth([]).answerFor(q,b.definition,state);if(!stock.answer.passed){trials.push({windup:q.waves[i].windup,stock:stock.answer.flags});continue;}
  const margin=L.previewMargin(q,true);if(margin<25||!L.basicGate(q,b).passed){trials.push({windup:q.waves[i].windup,margin});continue;}
  return {draft:q,source,trials,margin,stockHP:stock.answer.hp,stockRoute:stock.route,packRoute:drive.route,upgradedIdleRows:idle.rows.length};
 }
 return {reason:"bounded dodge-window repair exhausted",source,trials};
}
module.exports={propose};
if(require.main===module){const [fixture,output]=process.argv.slice(2);if(!fixture||!output)throw Error("usage: growth-dodge-recovery-pilot.cjs actual-state-fixture.json candidate.json");const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),x=JSON.parse(fs.readFileSync(fixture,"utf8")),r=propose(L,C,x.draft,x.state);if(r.draft)fs.writeFileSync(output,JSON.stringify(r.draft,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify({...r,draft:!!r.draft,scope:"candidate only; production local and complete growth required"}));}
