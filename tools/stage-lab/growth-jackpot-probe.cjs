"use strict";
// Real first-clear and slot settlement; diagnostic only. No checkpoint or
// certification writes. Select actual seeds that generate +3 without editing skills.
const fs=require("node:fs"),assert=require("node:assert/strict");
function probe(checkpoint,displayId,output){
 const C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs"),P=require("./regional-growth.cjs");
 const b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),start=b.stages.find(s=>s.displayId==="1-1"),target=b.stages.find(s=>s.displayId===displayId);
 assert(start?.draft&&target?.draft&&start!==target);
 const d=L.compile(start.draft).definition,base=C.blank();base.seed=b.mapSeed;base.labEconomy=C.validateEconomy(start.draft.progression?.policy??C.economyPolicy);
 const g=C.verificationStart(base,start.id,d);g.labNoFX=true;let i=0,overlap=false;
 while(!g.result&&g.tick<(d.duration+45)*60){while(i+1<d.route.length&&d.route[i+1][0]<=g.tick)i++;[,g.targetX,g.targetY]=d.route[i];C.step(g,C.TICK);overlap ||= C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));}
 assert(g.result==="won"&&!overlap&&g.kills===d.spawns.length&&!g.escaped,"actual predecessor failed");
 const cases=[],prior=C.stageData[start.id];C.stageData[start.id]=d;
 try{for(let seed=1;seed<1000;seed++){const s=structuredClone(base);let r=seed;const rng=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;};
  assert(C.finish(s,{mode:"stage",node:structuredClone(g.node),earned:g.earned,kills:g.kills,time:g.time,settled:false},true,rng),"settlement failed");
  const slot=structuredClone(s.shop.slot);
  if(slot.kind==="jackpot"&&slot.after-slot.before===3&&!cases.some(x=>x.slot.id===slot.id)){cases.push({seed,slot,state:s});if(cases.length>=2)break;}
 }}finally{if(prior===undefined)delete C.stageData[start.id];else C.stageData[start.id]=prior;}
 assert(cases.length===2,"two distinct actual jackpots required");
 const def=L.compile(target.draft).definition,results=[];
 for(const {seed,slot,state} of cases){state.shop=null;state.discount=null;assert(C.pathOpen(state,C.node(b.mapSeed,...target.id.split("-").map(Number))),"unreachable target");
  const idle=L.idleDeathTest(target.draft,def,state,{allowCleanClear:true}),answer=L.candidateGrowth([]).answerFor(target.draft,def,state).answer;
  const row={mode:"shortest",policy:"save",shopSeed:seed,ledger:[{slot}],build:{skills:state.skills},idle};
  const cleanNonDeath=!idle.passed&&["IDLE_CLEAR","IDLE_SURVIVED"].includes(idle.reason)&&!idle.stuck&&!idle.overlap&&!idle.escaped;
  results.push({seed,slot,tier:P.growthTier(row),idle:{result:idle.result,reason:idle.reason,rows:idle.rows.length,cleanNonDeath,details:idle.rows.map(x=>({seed:x.seed,mode:x.mode,result:x.result,reason:x.reason,overlap:x.overlap,escaped:x.escaped}))},answer:{passed:answer.passed,hp:answer.hp,kills:answer.kills}});
  console.log(JSON.stringify(results.at(-1)));
 }
 const report={scope:"actual predecessor + real jackpot settlement diagnostic, not full growth proof",proofRevision:L.proofRevision(),target:target.displayId,predecessor:start.displayId,results};
 fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");return report;
}
if(require.main===module){const [checkpoint,id,output]=process.argv.slice(2);assert(checkpoint&&id&&output,"usage: growth-jackpot-probe.cjs checkpoint displayId output.json");assert.notEqual(require("node:path").resolve(checkpoint),require("node:path").resolve(output));probe(checkpoint,id,output);}
module.exports={probe};
