"use strict";
// Sequential repair, not a proof shortcut: fixing a camera pin can expose
// a previously hidden no-input clear. Only admit measured follow-on failures.
const fs=require("node:fs"),path=require("node:path"),Q=require("./candidate-policy.cjs"),D=require("./design-priors.cjs"),P=require("./route-recovery-pilot.cjs");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function propose(L,C,E,stage,plan){
 const {base,idleScenario,flags}=Q.plan(stage);
 if(!base||!idleScenario||!plan||!flags.some(f=>["MONSTER_STUCK","MONSTER_OVERLAP"].includes(f))||["asphalt","stone"].includes(base.terrain)||!base.obstacles?.some(o=>o.col===2))return {reason:"no measured pin failure"};
 const trace=L.previewCameraTrace(base,idleScenario);
 if(trace.passed||!["MONSTER_STUCK","MONSTER_OVERLAP"].includes(trace.reason)||!(trace.camera?.maxDrift>=24))return {reason:"camera pin not reproduced"};
 const d=L.draftCandidate({...plan,progression:base.progression,routeStyle:base.routeStyle==="custom"?plan.routeStyle:base.routeStyle,seed:base.seed,attempt:base.attempt,tuning:base.tuning,turretCount:base.turretCount,packBurst:base.packBurst,pinSafeCover:true});
 const large=d.waves.filter(w=>w.screenPattern),old=base.waves.filter(w=>w.screenPattern);
 if(large.length!==1||old.length!==1)return {reason:"unsupported pressure composition"};
 for(const k of ["cooldown","damageFactor","bulletSpeed"])if(Number.isFinite(old[0][k]))large[0][k]=old[0][k];
 D.transferTiming(d,{tier:base.tier,difficulty:base.difficulty,timing:base.turrets});
 if(!["id","displayId","tier","difficulty","duration","pattern","terrain","progression","criteria","rewards","tuning","turrets"].every(k=>same(d[k],base[k]))||!same(d.waves.map(w=>[w.type,w.count,w.screenPattern]),base.waves.map(w=>[w.type,w.count,w.screenPattern])))return {reason:"frozen blueprint mismatch"};
 const f=L.previewIdle(d,idleScenario);
 if(f.passed||!["IDLE_CLEAR","IDLE_SURVIVED"].includes(f.reason))return {reason:"no newly exposed idle pressure failure"};
 const w=large[0];if(w.attack!=="fan"||w.aimMode!=="track"||!Number.isFinite(w.cooldown)||w.bulletCount%2!==0||!(w.bulletLife<5))return {reason:"no supported short reach even fan"};
 const trials=[];
 for(const cooldown of [...new Set([w.cooldown,Math.max(1.6,w.cooldown*.6)])]){
  const q=structuredClone(d),z=q.waves.find(w=>w.screenPattern);z.cooldown=cooldown;z.bulletCount=Math.min(11,w.bulletCount+1);z.bulletLife=5;z.amplitude=Math.min(8,w.amplitude);q.revision++;
  const idle=L.previewIdle(q,idleScenario);if(!idle.passed||!L.previewIdle(q).passed){trials.push({cooldown,idle:idle.passed,reason:idle.reason});continue;}
  const def=L.compile(q).definition,r=P.drive(C,q.id,def,E.resolve(q.id,q.progression??{}).state,"pack-aware");
  if(!r.proof.won){trials.push({cooldown,won:false,hp:r.proof.minHpPercent});continue;}
  q.route=r.route;q.routeStyle="custom";q.answerPlan={version:1,method:"route-first",actions:r.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"visible-state tactical reposition"}))};
  const margin=L.previewMargin(q,true);trials.push({cooldown,margin,groups:r.groups});
  if(margin>=25)return {draft:q,margin,trials,maxDrift:trace.camera.maxDrift};
 }
 return {reason:"bounded pressure repair exhausted",trials};
}
async function run(checkpoint,directory,workers=3){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),gate=require("./lab-repair-gate.cjs"),b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),files=[];
 fs.mkdirSync(directory,{recursive:true});
 for(const s of b.stages.filter(s=>!s.local?.passed&&!gate.blocked(s)&&s.lastFlags?.some(f=>["MONSTER_STUCK","MONSTER_OVERLAP"].includes(f)))){
  const r=propose(L,C,E,s,b.blueprint.entries.find(e=>e.id===s.id)?.settings);console.log(JSON.stringify({id:s.displayId,reason:r.reason,margin:r.margin,trials:r.trials}));
  if(r.draft){const f=path.join(directory,"pilot-"+s.displayId+".json");fs.writeFileSync(f,JSON.stringify(r.draft,null,2)+"\n");files.push(f);}
 }
 return files.length?require("./pilot-cohort-recheck.cjs").run({checkpoint,directory:path.join(directory,"cohort"),files,workers}):{noEligiblePassingPreview:true};
}
module.exports={propose,run};
if(require.main===module){const [checkpoint,directory,workers="3"]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: pin-pressure-recovery-pilot.cjs checkpoint scratch-dir [workers]");run(checkpoint,directory,Number(workers)).catch(e=>{console.error(e.stack);process.exitCode=1;});}
