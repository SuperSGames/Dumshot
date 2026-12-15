"use strict";
// Bounded one-candidate-per-arm pilot: no checkpoint edits or production policy change.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../.."));
const req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const L=req("lab-core"),P=req("design-priors"),Q=req("candidate-policy"),E=req("economy");
const file=path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json");
const b=JSON.parse(fs.readFileSync(file,"utf8")),rates=Q.sharedRates(b.stages);
rates.profiles.push(...(b.designPriors??[]));
const sha=v=>crypto.createHash("sha256").update(v).digest("hex"),digest=d=>sha(JSON.stringify(d));
const ids=(process.env.LAB_PILOT_STAGES??"1-3,1-11,1-14").split(",");
const arms=(process.env.LAB_PILOT_ARMS??"repair,fresh").split(",");
const compatible=process.env.LAB_COMPATIBLE_PROFILE==="1";
const start=performance.now(),rows=[];
function preflight(d,others){
 const c=L.compile(d),sp=L.spawnQuality(c.definition),de=L.densityQuality(d,c.definition);
 const flags=[...c.unsupported,...L.requiredComposition(d,c.definition),...sp.flags,...de.flags];
 const similarity=Math.max(0,...L.similarities(d,others).map(x=>x.score));
 if(similarity>=.85)flags.push("DUPLICATE");
 return {passed:!flags.length&&sp.passed&&de.passed,flags,similarity};
}
function idle(d){
 const p=L.previewIdle(d);
 if(!p.passed)return {passed:false,phase:"primary",reason:p.reason,seed:p.seed,mode:p.mode};
 const state=E.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state;
 for(const seed of new Set([1,state.seed]))for(const mode of ["real-no-input","fixed-origin"]){
  const q=L.previewIdle(d,{seed,mode,minimum:true});
  if(!q.passed)return {passed:false,phase:"minimum",reason:q.reason,seed,mode};
 }
 return {passed:true};
}
function planEqual(d,s,base){
 return d.id===s.id&&d.displayId===s.displayId&&d.duration===s.duration&&d.difficulty===s.settings.difficulty&&
   d.pattern===s.settings.pattern&&d.terrain===s.settings.terrain&&d.tier===base?.tier&&
   JSON.stringify(d.progression)===JSON.stringify(s.settings.progression);
}
console.log(JSON.stringify({type:"start",checkpoint:sha(fs.readFileSync(file)),lab:sha(fs.readFileSync(path.join(root,"tools/stage-lab/lab-core.cjs"))),mapSeed:b.mapSeed,ids,arms,compatible,scope:"matched 1 proposal per arm per stage; exploratory bounded causal-repair/route-only vs profiled fresh; not entire production policy"}));
for(const id of ids){
 const s=b.stages.find(x=>x.displayId===id),p=Q.plan(s),others=b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft);
 for(const arm of arms){
  const t=performance.now(),row={id,role:s.concept.role,arm,baseFlags:p.flags,baseSeed:p.base?.seed};
  try{
   let d,probe;
   if(arm==="repair"){
    if(!p.base)throw Error("missing failed draft");
    if(p.idleFailure||p.flags.some(f=>/STUCK|OVERLAP|IDLE/.test(f))){
     d=L.repairCombatCandidate(p.base,p.flags,0,p.witness,p.evidence);
     row.method="witnessed-repair";
    }else{
     // Same candidate geometry, one tactical search instead of exhaustive window search.
     d=structuredClone(p.base);row.method="route-only";
    }
    probe=0;
   }else{
    const turn=(s.totalAttempts??0)+s.attempts,variant=1;
    const pool=[...new Map([...rates.profiles,...require(path.join(root,"tools/stage-lab/design-priors-v7.json")),...require(path.join(root,"tools/stage-lab/design-priors.json"))].map(p=>[JSON.stringify(p),p])).values()];
    const dist=q=>Math.abs(q.difficulty-s.settings.difficulty)*3+Math.abs(q.duration-s.duration)/10;
    const ranked=pool.filter(q=>q.tier===p.base?.tier).sort((a,b)=>dist(a)-dist(b));
    const pr=compatible?ranked[0]:P.select(s,variant,rates.profiles);
    if(!pr)throw Error("no same-tier profile for this experiment");
    d=L.draftCandidate({...s.settings,tuning:pr.tuning,seed:((s.settings.seed??42)+104729*variant+7919*turn)%2147483648});
    const large=d.waves.find(w=>w.screenPattern);
    if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}
    P.transferTiming(d,pr);probe=pr.probe??0;
    row.profile={tier:pr.tier,difficulty:pr.difficulty,duration:pr.duration,probe};row.method="profiled-redesign";
   }
   if(!d){row.reason="NO_CANDIDATE";continue;}
   row.seed=d.seed;row.planIdentity=planEqual(d,s,p.base);
   if(!row.planIdentity){row.reason="PLAN_IDENTITY_MISMATCH";continue;}
   row.preflight=preflight(d,others);if(!row.preflight.passed)continue;
   row.idle=idle(d);if(!row.idle.passed)continue;
   row.probe=probe;
   const revised=L.previewRoute(d,probe);
   if(revised)d=revised;
   row.routeChanged=!!revised;row.digest=digest(d);
   row.routePreflight=preflight(d,others);
   if(!row.routePreflight.passed)continue;
   const result=L.screenCandidate(d,others);
   row.local={passed:result.passed,flags:result.flags,primaryIdle:result.basic?.primary?.passed,minimumIdle:result.basic?.minimum?.passed};
  }catch(err){row.error=err.message;}
  finally{row.elapsedMs=Math.round(performance.now()-t);rows.push(row);console.log(JSON.stringify(row));}
 }
}
console.log(JSON.stringify({type:"end",elapsedMs:Math.round(performance.now()-start),arms:Object.fromEntries(arms.map(arm=>{const r=rows.filter(x=>x.arm===arm);return [arm,{attempted:r.length,preflightPass:r.filter(x=>x.preflight?.passed).length,idlePass:r.filter(x=>x.idle?.passed).length,localTested:r.filter(x=>x.local).length,localPass:r.filter(x=>x.local?.passed).length,elapsedMs:r.reduce((n,x)=>n+x.elapsedMs,0)}];})),regionTested:false}));
