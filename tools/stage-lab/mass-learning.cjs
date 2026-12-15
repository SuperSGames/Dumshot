"use strict";
// Self-tuning repair policy. Only measured independent combat outcomes
// update recipe rankings; never change the acceptance rules or game config.
const {repairSettings}=require("./region-batch.cjs");
const crypto=require("node:crypto"),hash=x=>crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex");
const cp=structuredClone,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function family(flags=[]){
 if(flags.some(f=>/STUCK|OVERLAP|SPAWN|ENTRY|GEOMETRY/.test(f)))return "geometry";
 if(flags.some(f=>/IDLE|STATIC|NO_ESSENTIAL/.test(f)))return "idle";
 if(flags.some(f=>/KILLS|HP_MARGIN|ANSWER|INPUT|ROUTE/.test(f)))return "active";
 return "other";
}
function context(entry,prior){return [family(prior.flags),entry.role==="checkpoint"?"boss":"regular",entry.settings.pattern??"mixed"].join("/");}
const recipes={
 geometry:["targeted","entrance","corridor","open-lanes","regenerate","profile"],
 idle:["targeted","regenerate","pressure","profile"],
 active:["targeted","regenerate","relief","profile"],
 other:["regenerate","profile","targeted"]
};
function learn(rows){
 const stats={},seen=new Set();
 for(const row of rows)for(const t of row.trials??[]){
  const k=row.id+"|"+t.attempt;if(seen.has(k))continue;seen.add(k);
  if(!t.recipe||!t.context||typeof t.passed!=="boolean")continue;
  for(const c of [t.context,t.context.split("/").slice(0,2).join("/")]){
   const z=stats[c+"|"+t.recipe]??={attempts:0,passes:0,progress:0};z.attempts++;z.passes+=Number(t.passed);z.progress+=Number(!!t.progress);
  }
 }
 return stats;
}
function rank(entry,prior,stats){
 const c=context(entry,prior),f=family(prior.flags),available=recipes[f],history=prior.trials??[],parent=c.split("/").slice(0,2).join("/");
 return available.map((recipe,index)=>{
  const a=stats[c+"|"+recipe]??{attempts:0,passes:0,progress:0},b=stats[parent+"|"+recipe]??{attempts:0,passes:0,progress:0};
  const n=a.attempts+b.attempts*.25,success=a.passes+b.passes*.25,progress=a.progress+b.progress*.25;
  const repeats=history.filter(t=>t.recipe===recipe).length,last=history.at(-1)?.recipe===recipe;
  // Mild exploration, measurable progress has limited credit, repeated
  // per-stage failures are penalized. Never interpret progress as a pass.
  const score=(success+.2*progress+1)/(n+3)+.16/Math.sqrt(n+1)-.15*repeats-(last?.2:0)-index*.006;
  return {recipe,score};
 }).sort((a,b)=>b.score-a.score||a.recipe.localeCompare(b.recipe));
}
function profileList(rows){return rows.filter(r=>r.passed&&r.settings?.tuning).map(r=>({id:r.id,pattern:r.settings.pattern,region:r.region,tuning:r.settings.tuning}));}
function propose(L,P,entry,prior,stats={},profiles=[]){
 const flags=prior.flags??[],attempt=(prior.attempt??0)+1,c=context(entry,prior),old=prior.draft,settings=prior.settings;
 const tried=new Set([hash(old),...(prior.trials??[]).map(t=>t.signature).filter(Boolean)]),failed=[];
 for(const {recipe} of rank(entry,prior,stats)){
  let d=null,s=cp(settings);
  try{
   if(recipe==="targeted")d=L.repairCombatCandidate(old,flags,attempt,prior.witness??null,prior.damageEvidence??null);
   else if(recipe==="entrance"&&prior.witness)d=L.repairBlockerEntrances(old,prior.witness,attempt%6);
   else if(recipe==="corridor"&&prior.witness)d=L.repairBlockerCorridor(old,prior.witness,attempt%6);
   else if(recipe==="profile"){
    const p=profiles.filter(p=>p.id!==entry.id&&p.pattern===settings.pattern).sort((a,b)=>Math.abs(a.region-entry.region)-Math.abs(b.region-entry.region))[0];
    if(p){s=repairSettings(s,flags,attempt).settings;s.tuning={...s.tuning,...p.tuning};d=L.draftCandidate(s);}
   }else if(["open-lanes","pressure","relief","regenerate"].includes(recipe)){
    s=repairSettings(s,flags,attempt).settings;const t=s.tuning??={};
    if(recipe==="open-lanes"){t.clearance=clamp((t.clearance??22)+5,22,38);t.entryClear=clamp((t.entryClear??12)+7,12,36);t.frontBias=0;}
    if(recipe==="pressure"){t.sustained=1;t.fireLanes=1;t.turretDamage=clamp((t.turretDamage??1)+.1,.8,1.8);}
    if(recipe==="relief"){t.spacing=clamp((t.spacing??16)+4,8,28);t.waveIntensity=clamp((t.waveIntensity??1)-.12,.8,1.45);t.windup=clamp((t.windup??1)+.08,.8,1.4);}
    d=L.draftCandidate(s);
   }
   if(!d||tried.has(hash(d))||!P.preflight(L,d).passed){failed.push(recipe);continue;}
   return {draft:d,settings:s,recipe,context:c,signature:hash(d),rejected:failed};
  }catch(e){if(e.message==="yield combat slice")throw e;failed.push(recipe);}
 }
 return null;
}
function outcome(prior,result,choice){
 if(!choice)return prior?.trials??[];
 const activeProgress=!!(prior.idle?.passed&&result.idle?.passed&&prior.active&&result.active&&
  Number.isInteger(prior.active.spawns)&&prior.active.spawns===result.active.spawns&&
  Number.isInteger(prior.active.kills)&&result.active.kills>prior.active.kills&&
  family(result.flags)==="active");
 const progress=!result.passed&&(family(prior.flags)==="geometry"&&family(result.flags)==="active"||prior.idle?.passed===false&&result.idle?.passed===true||
  choice.diagnostic?.afterTick>choice.diagnostic?.beforeTick||activeProgress);
 const t={attempt:result.attempt,recipe:choice.recipe,context:choice.context,signature:choice.signature,passed:result.passed,progress,flags:result.flags,
  ...(choice.diagnostic?{diagnostic:choice.diagnostic}:{}),
  ...(result.active?{active:{kills:result.active.kills,hp:result.active.hp,spawns:result.active.spawns}}:{})};
 return [...(prior.trials??[]),t].slice(-24);
}
module.exports={family,context,learn,rank,profileList,propose,outcome};
