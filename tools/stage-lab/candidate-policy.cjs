"use strict";
const {createHash}=require("node:crypto");
const revision="candidate-policy-6";
// Cheap design priors only. Never substitute for a battle proof.
function designScore(stage,d){
 const bins=[0,0,0,0],sides=new Set();
 for(const wave of d.waves??[])for(const [tick,x,y] of wave.entries??[]){
  const bin=Math.min(3,Math.floor(4*tick/(60*d.duration)));
  bins[bin]++;
  sides.add(x<0?"left":x>414?"right":y<0?"top":"bottom");
 }
 const peak=Math.max(1,...bins);
 const contrast=(peak-Math.min(...bins))/peak;
 const role=stage.concept?.role;
 const target=role==="intro"?.35:role==="detour"?.65:.5;
 const rhythm=1-Math.abs(contrast-target);
 const coverage=bins.filter(Boolean).length/4;
 const variety=sides.size/4;
 return {bins,rhythm,coverage,variety,score:(rhythm+coverage+variety)/3};
}
// Ranking heuristics, never certification or a human enjoyment rating.
function experienceFit(m,boss){
 if(!m.ticks)return null;
 const cap=x=>Math.max(0,Math.min(1,x));
 const seconds=m.ticks/60;
 const factors={
  pressureRelief:cap(m.relief*12/seconds),
  continuity:cap(1-m.emptyTicks/m.ticks-m.dry*3/seconds),
  mixedCombat:m.mixedFraction,
  cover:1-m.coverMissing,
  variation:cap(m.pressureRange/5)
 };
 if(boss){
  factors.barrage=cap(m.nearBulletTicks*10/m.ticks);
  factors.telegraph=m.launches?cap(m.warnings/m.launches):0;
 }else{
  factors.horde=cap(m.bursts*3/seconds);
  factors.balance=cap(1-Math.abs(m.rangedShare-.3)/.3);
 }
 const values=Object.values(factors);
 return {boss,factors,score:values.reduce((a,b)=>a+b,0)/values.length};
}
function sharedRates(stages){
 const rates={profiles:require("./design-priors.cjs").learned(stages)};
 for(const stage of stages)for(const [key,row] of Object.entries(stage.repairStats??{})){
  if(!key.startsWith(revision+"/"))continue;
  const total=rates[key]??={attempts:0,wins:0};
  total.attempts+=row.attempts;
  total.wins+=row.wins;
 }
 return rates;
}
function fingerprint(d){
 const {revision,...content}=d;
 return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
function plan(stage){
 const flags=stage.lastFlags??[];
 const detail=stage.history?.findLast(h=>h.flags?.some(f=>flags.includes(f)))?.detail??{};
 const saved=stage.repairCandidate;
 const witness=saved?.witness??detail.witness;
 const evidence=saved?.evidence??detail.evidence;
 const cause=flags.slice().sort().join("|")||"initial";
 const context=witness?.nearby?.length?"obstacle":witness?.nearEnemies?.length?"crowd":evidence?.sources?.[0]?.category??"unknown";
 return {flags,cause,context,witness,evidence,base:saved?.draft??stage.seedCandidate??stage.draft??stage.prototype?.draft};
}
function record(stage,choice,passed){
 const stats=stage.repairStats??={};
 const row=stats[choice.key]??={attempts:0,wins:0};
 row.attempts++;
 if(passed)row.wins++;
 row.rate=row.wins/row.attempts;
 row.retired=row.attempts>=3&&row.rate<.25;
 stage.triedCandidates=[...(stage.triedCandidates??[]),choice.hash].slice(-100);
 stage.lastChoice={...choice,passed};
}
function propose(L,stage,variant,others,preflight,rates={}){
 const {flags,cause,context,witness,evidence,base}=plan(stage);
 const turn=(stage.totalAttempts??0)+stage.attempts;
 const tried=new Set(stage.triedCandidates);
 const prior=base&&fingerprint(base);
 const failures=[];
 for(let pass=0;pass<3;pass++){
  const round=variant+3*pass;
  const targeted=base&&flags.length&&pass<2;
  const routeTrial=targeted&&pass===0&&L.previewRoute&&!/IDLE|SIMPLE_ROUTE/.test(cause);
  const windowTrial=routeTrial&&L.refineWindow&&variant!==2&&/INPUT_SENSITIVE|PLAYTEST_HP_MARGIN|MONSTER_STUCK/.test(cause)&&base.route.length>10;
  const fresh=!base&&!flags.length&&L.previewRoute&&stage.difficulty!=null;
  const strategy=fresh?"learned-"+variant:windowTrial?"window-"+variant:routeTrial?"tactical-"+variant:pass===2?"redesign-"+variant:targeted?"source-"+variant:base&&!flags.length&&!round?"seed":"layout-"+variant;
  const key=[revision,cause,context,strategy].join("/");
  const stats=stage.repairStats?.[key],shared=rates[key];
  if(stats?.retired)continue;
  try{
   let draft,probe;
   if(fresh){
    const {tuning,cadence,damageFactor,probe:preferred}=require("./design-priors.cjs").select(stage,variant,rates.profiles);
    const raw=L.draftCandidate({...stage.settings,tuning,seed:((stage.settings.seed??42)+104729*round+7919*turn)%2147483648});
    const large=raw.waves?.find(w=>w.screenPattern);
    if(large&&cadence&&damageFactor){large.cooldown=cadence;large.damageFactor=damageFactor;}
    const placement=preflight(raw);
    if(!placement.passed){failures.push(...placement.flags);continue;}
    probe=preferred??[0,3,1][variant];
    draft=require("../combat-slice.cjs").sample(["fresh",raw,probe],()=>L.previewRoute(raw,probe))??raw;
   }else if(windowTrial)draft=L.refineWindow(base,variant);
   else if(routeTrial){
    probe=[0,4,5,1,2,3][(variant+turn*3)%6];
    draft=require("../combat-slice.cjs").sample(["tactical",base,variant,turn],()=>L.previewRoute(base,probe));
   }
   else if(targeted)draft=L.repairCombatCandidate?.(base,flags,round,witness,evidence);
   else if(strategy==="seed")draft=structuredClone(base);
   else draft=L.draftCandidate({...stage.settings,seed:((stage.settings.seed??42)+104729*round+7919*turn)%2147483648});
   if(!draft)continue;
   const hash=fingerprint(draft);
   if(tried.has(hash)||(flags.length&&hash===prior))continue;
   const check=preflight(draft);
   if(!check.passed){failures.push(...check.flags);continue;}
   const similarity=Math.max(0,...L.similarities(draft,others).map(x=>x.score));
   if(similarity>=.85){failures.push("DUPLICATE");continue;}
   const rate=shared?(shared.wins+1)/(shared.attempts+2):.5;
   const observed={};
   const margin=L.previewMargin?L.previewMargin(draft,true,observed):0;
   const design=designScore(stage,draft);
   const fit=experienceFit(observed,stage.boss===true||draft.tier===3);
   if(fit)Object.assign(design,{observed,fit});
   // Stop rewarding excess HP once a route is robust. Never promote a failed probe.
   const quality=fit&&margin>=40?40+10*fit.score:margin;
   return {draft,hash,key,strategy,variant,probe,design,rate,similarity,
    margin,score:quality+rate+design.score+1-similarity+Number(!!targeted||strategy==="seed")};
  }catch(error){failures.push("INVALID_LAYOUT");}
 }
 return {flags:[...new Set(failures.length?failures:["NO_NEW_CANDIDATE"])]};
}
function choose(rows){
 return rows.filter(x=>x?.draft).sort((a,b)=>b.score-a.score||a.variant-b.variant)[0];
}
module.exports={experienceFit,propose,choose,record,plan,revision,sharedRates,designScore};
