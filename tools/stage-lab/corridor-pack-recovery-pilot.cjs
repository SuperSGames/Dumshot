"use strict";
// Geometry and combat are separate causal gates. A candidate must fix exact
// no-input geometry before the tighter pack route can even be tried.
const fs=require("node:fs"),path=require("node:path"),Q=require("./candidate-policy.cjs"),P=require("./route-recovery-pilot.cjs");
function propose(L,C,E,stage,others=[]){
 const {base,witness,idleScenario,flags}=Q.plan(stage);
 if(!base?.packBurst||!witness?.nearby?.length||!flags.some(f=>["MONSTER_STUCK","MONSTER_OVERLAP"].includes(f)))return {reason:"no measured pack geometry failure"};
 const trials=[],seen=new Set();
 for(const method of ["repairBlockerCorridor","repairBlockerEntrances"])for(const round of [0,1,2,3,4,5]){
  const d=L[method](base,witness,round);if(!d)continue;
  const key=JSON.stringify([d.obstacles,d.waves]);if(seen.has(key))continue;seen.add(key);
  const c=L.compile(d);
  if(c.unsupported.length||!L.spawnQuality(c.definition).passed||!L.densityQuality(d,c.definition).passed||L.requiredComposition(d,c.definition).length||L.similarities(d,others).some(x=>x.score>=.85))continue;
  const exact=idleScenario?L.previewIdle(d,idleScenario):{passed:true};if(!exact.passed||!L.previewIdle(d).passed){trials.push({method,round,idle:false,reason:exact.reason});continue;}
  const state=E.resolve(d.id,d.progression??{}).state,short=state.hands.filter(h=>h.equipped==="shotgun").length;
  const profile={desired:(short===2?105:short===1?150:215)-25,charge:.3,near:75,avoid:5,move:.06,group:5},r=P.drive(C,d.id,c.definition,state,"pack-aware",profile);
  if(!r.proof.won||r.proof.minHpPercent<30||r.route.length<2||r.route.length>40){trials.push({method,round,idle:true,drive:false,hp:r.proof.minHpPercent});continue;}
  const q=structuredClone(d);q.route=r.route;q.routeStyle="custom";q.revision++;q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"pack-burst probe"}))};
  const margin=L.previewMargin(q,true);trials.push({method,round,margin,groups:r.groups});
  if(margin>=25)return {draft:q,margin,trials,profile};
 }
 return {reason:"bounded corridor pack variants exhausted",trials};
}
async function run(checkpoint,directory,workers=3){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),gate=require("./lab-repair-gate.cjs"),b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),files=[];
 fs.mkdirSync(directory,{recursive:true});
 for(const s of b.stages.filter(s=>!s.local?.passed&&!gate.blocked(s)&&s.lastFlags?.some(f=>["MONSTER_STUCK","MONSTER_OVERLAP"].includes(f)))){
  const r=propose(L,C,E,s,b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft));console.log(JSON.stringify({id:s.displayId,reason:r.reason,margin:r.margin,trials:r.trials}));
  if(r.draft){const f=path.join(directory,"pilot-"+s.displayId+".json");fs.writeFileSync(f,JSON.stringify(r.draft,null,2)+"\n");files.push(f);}
 }
 return files.length?require("./pilot-cohort-recheck.cjs").run({checkpoint,directory:path.join(directory,"cohort"),files,workers}):{noEligiblePassingPreview:true};
}
module.exports={propose,run};
if(require.main===module){const [checkpoint,directory,workers="3"]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: corridor-pack-recovery-pilot.cjs checkpoint scratch-dir [workers]");run(checkpoint,directory,Number(workers)).catch(e=>{console.error(e.stack);process.exitCode=1;});}
