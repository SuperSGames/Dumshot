"use strict";
// Bounded repair for measured INPUT_SENSITIVE failures. This is candidate
// generation only; the actual production local/growth/strict gates are unchanged.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),Q=require("./candidate-policy.cjs"),{simulate}=require("./route-probability.cjs");
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function shift(route,dt,dx,dy,origin=false){
 return route.map(([t,x,y],i)=>i?[Math.max(1,t+dt),clamp(x+dx,12,402),clamp(y+dy,12,668)]:[0,origin?clamp(x+dx,12,402):x,origin?clamp(y+dy,12,668):y])
  .map((p,i,a)=>{if(i&&p[0]<=a[i-1][0])p[0]=a[i-1][0]+1;return p;});
}
function sourceCandidate(L,p){
 const source=p.evidence?.sources?.[0],indices=p.base.waves.map((w,i)=>w.screenPattern&&w.tick===source?.bornTick&&w.type===source?.kind?i:-1).filter(i=>i>=0);
 if(source?.category!=="large"||!source.large||source.amount<(p.evidence?.unattributed?.amount??0)||indices.length!==1)return null;
 const q=L.repairCombatCandidate(p.base,p.flags,1,p.witness,p.evidence);if(!q)return null;
 // Confirm only the identified large actor's projectile speed changed.
 const compare=structuredClone(q);compare.revision=p.base.revision;compare.waves[indices[0]].bulletSpeed=p.base.waves[indices[0]].bulletSpeed;
 try{assert.deepEqual(compare,p.base);}catch{return null;}
 return q;
}
function propose(L,C,E,stage){
 const p=Q.plan(stage),base=p.base;if(!base||p.idleFailure||!p.flags.includes("INPUT_SENSITIVE")||base.route?.length<2)return {reason:"not a measured input failure"};
 const variants=[],target=sourceCandidate(L,p);if(target)variants.push({kind:"identified-large-dodge-window",draft:target});
 for(const [dt,dx,dy] of [[-12,-6,6],[12,6,-6]]){
  const draft=structuredClone(base);draft.route=shift(base.route,dt,dx,dy);draft.routeStyle="custom";draft.revision=(draft.revision??1)+1;
  draft.answerPlan={version:1,method:"route-first",actions:draft.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"robust measured path"}))};
  variants.push({kind:"coupled-input-shift",delta:[dt,dx,dy],draft});
 }
 const trials=[];
 for(const v of variants){
  const margin=L.previewMargin(v.draft,true);if(margin<25){trials.push({kind:v.kind,delta:v.delta,margin});continue;}
  const def=L.compile(v.draft).definition,state=E.resolve(v.draft.id,v.draft.progression??{}).state;let worst=100,failed=null,checks=0;
  for(const seed of [1,78,123456]){for(const dir of [0,-1,1]){
   const route=shift(v.draft.route,dir*6,dir*6,-dir*6,true),r=simulate(C,v.draft.id,def,route,{...state,seed});checks++;worst=Math.min(worst,r.minHpPercent);
   if(!r.won||r.minHpPercent<25||r.overlaps){failed={seed,dir,hp:r.minHpPercent,result:r.result};break;}
  }if(failed)break;}
  trials.push({kind:v.kind,delta:v.delta,margin,worst,checks,failed});
  if(!failed&&checks===9)return {...v,margin,worst,trials};
 }
 return {reason:"bounded input repairs exhausted",trials};
}
async function run(checkpoint,directory,workers=3){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),gate=require("./lab-repair-gate.cjs"),b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),files=[];
 fs.mkdirSync(directory,{recursive:true});
 for(const s of b.stages.filter(s=>!s.local?.passed&&!gate.blocked(s)&&s.lastFlags?.includes("INPUT_SENSITIVE"))){
  const t=performance.now(),r=propose(L,C,E,s);console.log(JSON.stringify({id:s.displayId,kind:r.kind,margin:r.margin,trials:r.trials,elapsedMs:Math.round(performance.now()-t)}));
  if(r.draft){const f=path.join(directory,"pilot-"+s.displayId+".json");fs.writeFileSync(f,JSON.stringify(r.draft,null,2)+"\n");files.push(f);}
 }
 return files.length?require("./pilot-cohort-recheck.cjs").run({checkpoint,directory:path.join(directory,"cohort"),files,workers}):{noEligiblePassingPreview:true};
}
module.exports={shift,sourceCandidate,propose,run};
if(require.main===module){const [checkpoint,directory,workers="3"]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: input-recovery-pilot.cjs checkpoint scratch-dir [workers]");run(checkpoint,directory,Number(workers)).catch(e=>{console.error(e.stack);process.exitCode=1;});}
