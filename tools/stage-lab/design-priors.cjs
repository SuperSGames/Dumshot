"use strict";
// Keep combat parameters only. Layout, seed, encounter and inputs always come from the new plan.
function profile(d){
 const large=d.waves?.find(w=>w.screenPattern);
 return {...(large?{cadence:large.cooldown,damageFactor:large.damageFactor}:{}),tier:d.tier,difficulty:d.difficulty,duration:d.duration,tuning:{...d.tuning}};
}
function learned(stages){
 return stages.filter(s=>s.local?.passed&&s.draft?.tuning&&s.lastChoice?.passed&&(s.lastChoice.revisionTrial?.accepted||s.lastChoice.key?.match(/^candidate-policy-\d+\/(?!initial\/)/))).map(s=>{
  const row=profile(s.draft);
  if(Number.isInteger(s.lastChoice.probe))row.probe=s.lastChoice.probe;
  if(s.lastChoice.revisionTrial?.accepted){
   const d=s.draft;
   row.bulletSpeed=d.waves?.find(w=>w.screenPattern)?.bulletSpeed;
   row.timing=d.turrets?.map(({kind,fire,windup,cooldown,speed})=>({kind,fire,windup,cooldown,speed}));
  }
  return row;
 });
}
function transferTiming(d,p){
 if(d.tier!==p.tier||d.difficulty!==p.difficulty)return;
 const large=d.waves?.find(w=>w.screenPattern);
 if(large&&Number.isFinite(p.bulletSpeed))large.bulletSpeed=p.bulletSpeed;
 for(const [i,t] of (d.turrets??[]).entries()){
  const old=p.timing?.[i];
  if(old&&old.kind===t.kind&&old.fire===t.fire){
   for(const k of ["windup","cooldown","speed"])if(Number.isFinite(old[k]))t[k]=old[k];
  }
 }
}
function select(stage,variant,recent=[]){
 const difficulty=stage.settings?.difficulty??stage.difficulty;
 const tier=stage.boss?3:Math.min(stage.tier,2);
 const distance=p=>Math.abs(p.difficulty-difficulty)*3+Math.abs(p.duration-stage.duration)/10+Number(p.tier!==tier)*5;
 const unique=new Map([...recent,...require("./design-priors-v7.json"),...require("./design-priors.json")].map(p=>[JSON.stringify(p),p]));
 const pool=[...unique.values()].sort((a,b)=>distance(a)-distance(b));
 return pool[variant%pool.length];
}
// Production checkpoints are the durable source. Only accepted repairs from
// compatible batches contribute; the benchmark uses an isolated directory.
function collect(directory,auditRevision,productionRevision){
 const fs=require("node:fs"),path=require("node:path");
 if(!fs.existsSync(directory))return [];
 const profiles=[];
 for(const name of fs.readdirSync(directory).sort()){
  if(!/^region-\d+-seed-\d+\.json$/.test(name))continue;
  const batch=JSON.parse(fs.readFileSync(path.join(directory,name),"utf8"));
  if(batch.auditRevision!==auditRevision||batch.productionRevision!==productionRevision)continue;
  profiles.push(...learned(batch.stages));
 }
 return profiles;
}
module.exports={transferTiming,profile,learned,select,collect};
