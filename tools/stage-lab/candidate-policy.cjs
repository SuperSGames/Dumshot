"use strict";
const {createHash}=require("node:crypto");
const contactRepair=require("./growth-contact-repair.cjs");
const revision="candidate-policy-19";
// First response to an acquired-build death: remove ordinary enemies down to
// the explicitly allowed two-per-second floor. Keep special one-off actors.
function reduceEnemies(base,variant=0){
 if(!base||base.tier===3)return null;
 const d=structuredClone(base),minimum=Math.ceil(d.duration*2),total=d.waves.reduce((n,w)=>n+w.count,0);
 const target=Math.max(minimum,Math.ceil(total*[.77,.84,.9][variant]));
 if(target>=total)return null;
 const mutable=d.waves.filter(w=>w.count>1),fixed=total-mutable.reduce((n,w)=>n+w.count,0);
 const fraction=(target-fixed)/mutable.reduce((n,w)=>n+w.count,0);
 for(const w of mutable)w.count=Math.max(1,Math.min(w.count,Math.round(w.count*fraction)));
 let count=d.waves.reduce((n,w)=>n+w.count,0);
 for(const w of mutable){while(count<target&&w.count<(base.waves[d.waves.indexOf(w)]?.count??w.count)){w.count++;count++;}}
 for(const w of mutable.slice().reverse()){while(count>target&&w.count>1){w.count--;count--;}}
 if(count!==target)return null;
 for(const w of mutable)if(Array.isArray(w.entries))w.entries=w.entries.slice(0,w.count);
 d.criteria.minEnemyRate=2;
 return d;
}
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
// Ranking heuristics only. These are starter bands, not measured human
// preference rates. Keep the regional 70:30 inspiration while allowing a
// crossfire encounter and a short horde detour to feel genuinely different.
const cap=x=>Math.max(0,Math.min(1,x));
const rangedBands={mixed:[.16,.44],crossfire:[.27,.55],gauntlet:[.08,.30],corridor:[.12,.40],pincer:[.10,.35],rear:[.10,.35],ambush:[.12,.40]};
const pressureBands={intro:[.025,.18],detour:[.025,.20],branch:[.04,.30],learning:[.04,.30],development:[.06,.40],challenge:[.09,.48],elite:[.09,.48],checkpoint:[.06,.48]};
function bandFit(value,[lo,hi],falloff,highFalloff=falloff){
 return cap(1-Math.max(lo-value,0)/falloff-Math.max(value-hi,0)/highFalloff);
}
function experienceFit(m,boss,context={}){
 if(!Number.isFinite(m.ticks)||m.ticks<=0)return null;
 const seconds=m.ticks/60;
 const factors={
  pressureRelief:cap(m.relief*12/seconds),
  continuity:cap(1-m.emptyTicks/m.ticks-m.dry*3/seconds),
  mixedCombat:cap(m.mixedFraction),
  cover:cap(1-m.coverMissing),
  variation:cap(m.pressureRange/5)
 };
 // Existing recorder measures actual nearby threats/pressure episodes.
 // Prefer an arc with room to breathe over continuously stacking threats.
 if(Number.isFinite(m.pressureTicks)&&m.pressureTicks>=0&&m.pressureTicks<=m.ticks&&Object.hasOwn(pressureBands,context.role))
  factors.pressureDuty=bandFit(m.pressureTicks/m.ticks,pressureBands[context.role],.40);
 if(boss){
  factors.barrage=bandFit(m.nearBulletTicks/m.ticks,[.10,.32],.10,.40);
  factors.telegraph=m.launches?cap(m.warnings/m.launches):0;
 }else{
  factors.horde=cap(m.bursts*3/seconds);
  factors.balance=bandFit(m.rangedShare,Object.hasOwn(rangedBands,context.pattern)?rangedBands[context.pattern]:[.15,.45],.30);
 }
 const values=Object.values(factors);
 if(values.some(v=>!Number.isFinite(v)))return null;
 return {boss,factors,score:values.reduce((a,b)=>a+b,0)/values.length};
}
// Compare measured shape of direct map neighbors, not only spawn/layout
// coordinates. Read the existing basic-gate replay; no preview or extra
// combat is run, and unknown/legacy metrics give no diversity bonus.
function experienceShape(m){
 if(!m||!Number.isFinite(m.ticks)||m.ticks<=0)return null;
 const values=[m.pressureTicks/m.ticks,m.rangedShare,m.bursts*60/m.ticks,m.relief*360/m.ticks,m.nearBulletTicks/m.ticks,m.pressureRange/10];
 return values.every(v=>Number.isFinite(v)&&v>=0)?values.map(cap):null;
}
function peerExperiences(stages){
 return stages.flatMap(s=>{
  const r=s.local?.basic?.rhythm;
  if(!s.local?.passed||!r?.passed)return [];
  const shape=experienceShape({...r.experience,...r.composition});
  return shape?[{id:s.id,boss:!!s.boss,shape}]:[];
 });
}
function adjacentDiversity(stage,m,peers=[]){
 const shape=experienceShape(m);if(!shape||!stage.links?.length)return null;
 const links=new Set(stage.links),eligible=peers.filter(p=>p.id!==stage.id&&p.boss===!!stage.boss&&links.has(p.id));
 if(!eligible.length)return null;
 const distance=p=>p.shape.reduce((n,x,i)=>n+Math.abs(x-shape[i]),0)/shape.length;
 const closest=eligible.map(p=>({id:p.id,distance:distance(p)})).sort((a,b)=>a.distance-b.distance||String(a.id).localeCompare(String(b.id)))[0];
 // Bounded tie-break: never demand novelty for a sensible learning sequence.
 return {neighbors:eligible.length,nearest:closest.id,distance:closest.distance,score:cap(closest.distance/.24)};
}
function trialOutcomes(stages){
 const results={};
 for(const stage of stages){
  if(!stage.lastChoice?.key?.startsWith(revision+"/"))continue;
  // A rejected pin candidate can fall back to another repair; a successful
  // pin trial can also receive an alternate tactical route. Preserve the
  // selected portfolio row's distinct trial outcomes without double counting.
  const trials=[stage.lastChoice.pinTrial,stage.lastChoice.revisionTrial].filter(Boolean),seen=new Set();
  for(const trial of trials){
   const key=trialKey(stage,trial);
   if(seen.has(key))continue;seen.add(key);
   const stats=results[key]??={attempts:0,wins:0};
   stats.attempts++;
   if(trial.accepted&&stage.lastChoice.passed&&stage.local?.passed)stats.wins++;
  }
 }
 return results;
}
function trialKey(stage,trial){
 return [stage.boss?"boss":"regular",trial.method,...trial.flags.slice().sort()].join("/");
}
function sharedRates(stages){
 const rates={outcomes:trialOutcomes(stages),experiencePeers:peerExperiences(stages),profiles:require("./design-priors.cjs").learned(stages),causal:require("./causal-learning.cjs").collect(stages)};
 for(const stage of stages)for(const [key,row] of Object.entries(stage.repairStats??{})){
  if(!key.startsWith(revision+"/"))continue;
  const total=rates[key]??={attempts:0,wins:0};
  total.attempts+=row.attempts;
  total.wins+=row.wins;
 }
 return rates;
}
function learn(stage,lessons=[]){
 if(!lessons.length)return;
 const key=row=>createHash("sha256").update(JSON.stringify(row)).digest("hex");
 const prior=stage.causalLearning??[],seen=new Set(prior.map(key));
 for(const row of lessons)if(row?.revision&&row.scenario&&!seen.has(key(row))){prior.push(row);seen.add(key(row));}
 if(prior.length)stage.causalLearning=prior.slice(-30);
}
function fingerprint(d){
 const {revision,growthAnswerHints,staticRepairWitnesses,...content}=d;
 return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
function plan(stage){
 const saved=stage.repairCandidate;
 // A failed portfolio is not a new combat observation. Keep the exact
 // acquired-build source diagnosis rather than replacing it with a generic
 // NO_NEW_CANDIDATE or an unrelated rejected proposal flag.
 const flags=saved?.staticWitness?.won&&stage.history?.at(-1)?.phase==="PREFLIGHT"?["STATIC_POSITION_CLEAR"]:saved?.growthScenario?.state&&stage.history?.at(-1)?.phase==="PREFLIGHT"&&saved.growthScenario.flags?.length?
  [...new Set(["GROWTH_PATH_REPLAY_FAILED",...saved.growthScenario.flags])]:stage.lastFlags??[];
 const detail=stage.history?.findLast(h=>h.flags?.some(f=>flags.includes(f)))?.detail??{};
 const witness=saved?.witness??detail.witness;
 const evidence=saved?.evidence??detail.evidence;
 const cause=flags.slice().sort().join("|")||"initial";
 const context=witness?.nearby?.length?"obstacle":witness?.nearEnemies?.length?"crowd":evidence?.sources?.[0]?.category??"unknown";
 const base=saved?.draft??stage.seedCandidate??stage.draft??stage.prototype?.draft;
 const staticWitness=saved?.staticWitness??detail.staticWitness??null;
 const staticWitnesses=[...new Map([staticWitness,...(base?.staticRepairWitnesses??[]),...(stage.history??[]).map(h=>h.detail?.staticWitness)].filter(w=>w?.won&&Number.isFinite(w.x)&&Number.isFinite(w.y)).map(w=>[w.x+","+w.y,{x:w.x,y:w.y,won:true}])).values()];
 return {flags,cause,context,witness,evidence,staticWitness,staticWitnesses,growthScenario:saved?.growthScenario??detail.growthScenario??null,idleFailure:!!detail.idleScenario||!!detail.idle&&detail.idle!=="lost",idleScenario:detail.idleScenario,base};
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
// One alternative for an exact no-input geometry failure. Do not infer camera
// pin from nominal obstacle positions or from a different stage/seed.
function pinnedFreshScenario(L,d,proof){
 if(!L.previewCameraTrace||!proof||proof.passed||!["MONSTER_STUCK","MONSTER_OVERLAP"].includes(proof.reason)||
  ["asphalt","stone"].includes(d.terrain)||!d.obstacles?.some(o=>o.col===2)||
  !Number.isInteger(proof.seed)||!["real-no-input","fixed-origin"].includes(proof.mode))return null;
 const scenario={seed:proof.seed,mode:proof.mode,minimum:false};
 const trace=L.previewCameraTrace(d,scenario);
 if(trace.passed||trace.reason!==proof.reason||!Number.isFinite(trace.camera?.maxDrift)||trace.camera.maxDrift<24)return null;
 return {scenario,maxDrift:trace.camera.maxDrift};
}
// Rebuild a failed recipe against its frozen regional blueprint. The base
// can have a tactical (custom) answer, so use the original authored placement
// route when it cannot be regenerated. Refuse a pressure/profile mismatch.
function targetedPinRecipe(L,base,plan){
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!plan||!base.tuning||plan.displayId!==base.displayId||
  !["duration","difficulty","pattern","terrain","progression"].every(k=>equal(plan[k],base[k])))return null;
 const d=L.draftCandidate({...plan,progression:base.progression,routeStyle:base.routeStyle==="custom"?plan.routeStyle:base.routeStyle,
  seed:base.seed,attempt:base.attempt,tuning:base.tuning,turretCount:base.turretCount,packBurst:base.packBurst,pinSafeCover:true});
 const large=d.waves?.find(w=>w.screenPattern),old=base.waves?.find(w=>w.screenPattern);
 if(large&&old)for(const k of ["cooldown","damageFactor","bulletSpeed"])if(Number.isFinite(old[k]))large[k]=old[k];
 require("./design-priors.cjs").transferTiming(d,{tier:base.tier,difficulty:base.difficulty,timing:base.turrets});
 if(!["id","displayId","tier","difficulty","duration","pattern","terrain","progression","criteria","rewards","tuning","turrets"].every(k=>equal(d[k],base[k])))return null;
 const composition=q=>q.waves.map(w=>[w.type,w.count,w.screenPattern]);
 return equal(composition(d),composition(base))?d:null;
}
function propose(L,stage,variant,others,preflight,rates={}){
 const {flags,cause,context,witness,evidence,staticWitness,staticWitnesses,growthScenario,idleFailure,idleScenario,base}=plan(stage);
 const tutorial=L.allowsRepeatedMovement?.({
  id:stage.id,tier:stage.tier,progression:stage.settings?.progression
 })??false;
 const turn=(stage.totalAttempts??0)+stage.attempts;
 const tried=new Set(stage.triedCandidates);
 const prior=base&&fingerprint(base);
 const failures=[],lessons=[];
 const scenario=growthScenario?.state||staticWitnesses.length?createHash("sha256").update(JSON.stringify([L.proofRevision?.()??revision,[growthScenario?.state,staticWitnesses,prior]])).digest("hex"):null;
 const rejected=new Set((stage.causalLearning??[]).filter(e=>e.revision===revision&&e.scenario===scenario).map(e=>e.hash));
 const skip=h=>tried.has(h)||rejected.has(h);
 function reject(h,flags,gate){
  if(!scenario||rejected.has(h))return;
  rejected.add(h);lessons.push({revision,scenario,hash:h,gate,flags:[...new Set(flags??[])]});
 }
 const staticChecks=new Map();
 function checkStatic(d){
  if(!staticWitnesses.length)return {passed:true,rows:[]};
  const h=fingerprint(d);
  if(staticChecks.has(h))return staticChecks.get(h);
  const rows=[];
  if(!L.previewStatic)return {passed:false,rows};
  for(const w of staticWitnesses){
   const proof=L.previewStatic(d,w);rows.push({...w,proof});
   if(proof.won||proof.result!=="lost"||proof.overlap||proof.escape){const r={passed:false,rows};staticChecks.set(h,r);return r;}
  }
  const r={passed:true,rows};staticChecks.set(h,r);return r;
 }
 function preserveStatic(d){return staticWitnesses.length?{...d,staticRepairWitnesses:staticWitnesses}:d;}
 // Near-miss clear: a route hint is a different correction even when the
 // geometry hash is unchanged. Keep ordinary stage content and baseline
 // route intact; candidate adoption still runs the full local screen.
 if(base&&growthScenario?.state&&!witness&&!flags.includes("PLAYTEST_HP_MARGIN")&&L.candidateGrowth&&L.basicGate){
  const routeSession=L.candidateGrowth([]);
  const peerHints=(base.growthAnswerHints??[]).filter(h=>Array.isArray(h?.route)&&JSON.stringify(h.route)!==JSON.stringify(growthScenario.route));
  const routeTrials=[{id:"anticipate-"+variant,route:contactRepair.anticipateDodge(growthScenario,variant),method:"anticipate-dodge"},...(variant<2&&peerHints[variant]?[{id:"peer-"+variant,route:peerHints[variant].route,method:"acquired-peer-route"}]:[]),...[variant,variant+3].map(i=>({id:i,route:contactRepair.routeRepair(growthScenario,i),method:"acquired-route-window"}))];
  if(routeSession.repairWitness)for(const trial of routeTrials){
   const {id:i,route,method}=trial;if(!route)continue;
   const hash=createHash("sha256").update(JSON.stringify([prior,route])).digest("hex");
   if(skip(hash))continue;
   try{
    const compiled=L.compile(base),r=routeSession.repairWitness(base,compiled.definition,growthScenario.state,route);
    if(!r?.answer.passed){reject(hash,r?.answer.flags??["GROWTH_ANSWER_FAIL"],"witness-route");continue;}
    const draft=preserveStatic({...base,growthAnswerHints:[r.hint,...(base.growthAnswerHints??[]).filter(h=>h.key!==r.hint.key)].slice(0,8)});
    if(!checkStatic(draft).passed){reject(hash,["STATIC_POSITION_CLEAR"],"static-witness");continue;}
    const check=preflight(draft),basic=check.passed&&L.basicGate(draft,compiled);
    if(!check.passed||!basic.passed){reject(hash,check.passed?basic.flags:check.flags,"basic");continue;}
    const similarity=Math.max(0,...L.similarities(draft,others).map(x=>x.score));if(similarity>=.85)continue;
    const strategy="acquired-route-window-"+i,key=[revision,cause,context,strategy].join("/");
    const design=designScore(stage,draft),margin=L.previewMargin?L.previewMargin(draft,true):0;
    return {draft,hash,key,strategy,variant,design,similarity,margin,lessons,score:margin+design.score+5,revisionTrial:{method,flags,before:null,accepted:true,exactHP:r.answer.hp}};
   }catch(error){if(error.message==="yield combat slice")throw error;}
  }
 }
 for(let pass=0;pass<3;pass++){
  const round=variant+3*pass;
  const targeted=base&&flags.length&&pass<2;
  const contactTrial=targeted&&growthScenario?.state&&!witness&&contactRepair.applicable(flags,evidence);
  const mixedTrial=contactTrial&&variant!==2&&contactRepair.mixedActor(base,flags,evidence);
  // A repeated no-input failure needs measured attack reach/geometry, not more blind tuning.
  const measuredTrial=targeted&&pass===0&&variant===0&&turn>=1&&idleScenario&&L.previewIdle&&L.measuredRepair;
  const routeTrial=targeted&&pass===0&&L.previewRoute&&!growthScenario&&!staticWitness&&!idleFailure&&!/IDLE|SIMPLE_ROUTE/.test(cause);
  const legacyProbe=v=>[0,4,5,1,2,3][(v+turn*3)%6];
  const legacyWindow=v=>routeTrial&&L.refineWindow&&v!==2&&/INPUT_SENSITIVE|PLAYTEST_HP_MARGIN|MONSTER_STUCK/.test(cause)&&base.route?.length>10;
  // Measured tactical-4 improved three real fragile paths and passed full
  // local verification on 1-11. Reserve just one slot when other slots
  // would omit it; keep the remaining window/route search and full gate.
  const adaptiveTrial=routeTrial&&variant===0&&base.route?.length>1&&
   /ALL_KILLS_PLAYTEST_FAILED|PLAYTEST_HP_MARGIN|PREAUTHORED_ANSWER_FAILED|INPUT_SENSITIVE/.test(cause)&&
   ![1,2].some(v=>!legacyWindow(v)&&legacyProbe(v)===4);
  const windowTrial=!adaptiveTrial&&legacyWindow(variant);
  const fresh=!base&&!flags.length&&L.previewRoute&&stage.difficulty!=null;
  const strategy=measuredTrial?"measured-idle":fresh?"learned-"+variant:adaptiveTrial?"adaptive-route-4":windowTrial?"window-"+variant:routeTrial?"tactical-"+variant:staticWitness&&targeted?"static-crossfire-"+round:mixedTrial?"joint-contact-large-"+round:contactTrial?"mixed-contact-"+round:pass===2?"redesign-"+variant:targeted?"source-"+variant:base&&!flags.length&&!round?"seed":"layout-"+variant;
  const key=[revision,cause,context,strategy].join("/");
  const stats=stage.repairStats?.[key],shared=rates[key];
  if(stats?.retired)continue;
  try{
   let draft,probe,earlyTrial,earlyFailure,pinTrial,verifiedEarly=false;
   if(measuredTrial){
    const failed=L.previewIdle(base,idleScenario);
    if(failed.passed)continue;
    const priorLearning=stage.lastChoice?.revisionTrial?.learning;
    const memory=[...(stage.causalLearning??[]),...(priorLearning?[priorLearning]:[])];
    const result=L.measuredRepair(base,{flags,basic:{[idleScenario.minimum?"minimum":"primary"]:failed}},others,memory,turn,rates.causal??{});
    if(result?.learning)lessons.push(result.learning);
    if(!result?.improved||!result.draft)continue;
    draft=result.draft;
    verifiedEarly=!!result.report?.passed;
    earlyTrial={method:"measured-idle",flags,before:-200,accepted:true,learning:result.learning,fullPassed:verifiedEarly};
   }else if(fresh){
    const priors=require("./design-priors.cjs"),profile=priors.select(stage,variant,rates.profiles);
    const {tuning,cadence,damageFactor,probe:preferred}=tutorial&&variant===0?{tuning:stage.settings.tuning}:profile;
    const seed=((stage.settings.seed??42)+104729*round+7919*turn)%2147483648;
    const makeRaw=pinSafeCover=>{
     const d=L.draftCandidate({...stage.settings,tuning,seed,...(pinSafeCover?{pinSafeCover:true}:{})});
     const large=d.waves?.find(w=>w.screenPattern);
     if(large&&cadence&&damageFactor){large.cooldown=cadence;large.damageFactor=damageFactor;}
     if(!tutorial||variant!==0)priors.transferTiming(d,profile);
     return d;
    };
    const raw=makeRaw(false);
    const placement=preflight(raw);
    if(!placement.passed){failures.push(...placement.flags);continue;}
    probe=preferred??[0,3,1][variant];
    draft=raw;
    // A route cannot repair a failed no-input battle. Test a measured remedy
    // before spending tactical-search time on an unusable layout.
    let idleProof=L.previewIdle?.(draft);
    // Preserve the seeded recipe; change cover selection before entrances
    // are allocated. Only one alternate per fresh portfolio (variant 0).
    if(!tutorial&&variant===0&&pass===0&&idleProof&&!idleProof.passed){
     const trial={method:"pin-safe-redesign",flags:[idleProof.reason],before:-200,accepted:false};
     const past=rates.outcomes?.[trialKey(stage,trial)];
     if(!past||past.attempts<3||past.wins/past.attempts>=.25){
      try{
       const detected=pinnedFreshScenario(L,draft,idleProof);
       if(detected){
        const alternate=makeRaw(true),hash=fingerprint(alternate);
        pinTrial={...trial,...detected};
        const valid=hash!==fingerprint(raw)&&!tried.has(hash)&&preflight(alternate).passed&&
         Math.max(0,...L.similarities(alternate,others).map(x=>x.score))<.85;
        if(valid&&L.previewIdle(alternate,detected.scenario).passed){
         const all=L.previewIdle(alternate);
         if(all.passed){
          draft=alternate;idleProof=all;pinTrial.accepted=true;earlyTrial=pinTrial;
         }
        }
       }
      }catch(error){if(error.message==="yield combat slice")throw error;}
     }
    }
    if(idleProof&&!idleProof.passed){
     const method=idleProof.stuck||idleProof.overlap?"relocate-blocker":"tracked-pressure";
     const flags=[idleProof.reason];
     earlyTrial={method,flags,before:-200,accepted:false};
     const past=rates.outcomes?.[trialKey(stage,earlyTrial)];
     if(!past||past.attempts<3||past.wins/past.attempts>=.25){
      const adjusted=L.repairCombatCandidate?.(draft,flags,round,idleProof.witness);
      if(adjusted&&preflight(adjusted).passed&&L.previewIdle(adjusted).passed){
       draft=adjusted;
       earlyTrial.accepted=true;
      }
     }
     if(!earlyTrial.accepted)earlyFailure=idleProof;
    }
    if(!earlyFailure)draft=L.previewRoute(draft,probe)??draft;
   }else if(windowTrial)draft=L.refineWindow(base,variant);
   else if(routeTrial){
    probe=adaptiveTrial?4:legacyProbe(variant);
    draft=L.previewRoute(base,probe);
   }
   else if(targeted){
    // Preserve two original alternatives and replace only the third repair
    // when the exact idle failure shows a substantial real scroll hold.
    if(!tutorial&&variant===2&&pass===0&&idleScenario&&rates.planSettings&&L.previewCameraTrace&&L.previewIdle&&L.previewRoute&&
     !["asphalt","stone"].includes(base.terrain)&&base.obstacles?.some(o=>o.col===2)&&flags.some(f=>/MONSTER_STUCK|MONSTER_OVERLAP/.test(f))){
     const trial={method:"targeted-pin-redesign",flags,before:-200,accepted:false},past=rates.outcomes?.[trialKey(stage,trial)];
     if(!past||past.attempts<3||past.wins/past.attempts>=.25){
      try{
       const trace=L.previewCameraTrace(base,idleScenario);
       if(!trace.passed&&flags.includes(trace.reason)&&trace.camera?.maxDrift>=24){
        const q=targetedPinRecipe(L,base,rates.planSettings);
        pinTrial={...trial,scenario:idleScenario,maxDrift:trace.camera.maxDrift};
        if(q&&fingerprint(q)!==prior&&!tried.has(fingerprint(q))&&preflight(q).passed&&
         Math.max(0,...L.similarities(q,others).map(x=>x.score))<.85&&L.previewIdle(q,idleScenario).passed&&L.previewIdle(q).passed){
         probe=Number.isInteger(stage.lastChoice?.probe)?Math.max(0,Math.min(5,stage.lastChoice.probe)):0;
         draft=L.previewRoute(q,probe)??q;
         pinTrial.accepted=true;earlyTrial=pinTrial;
        }
       }
      }catch(error){if(error.message==="yield combat slice")throw error;}
     }
    }
    if(!draft&&pass===0&&growthScenario?.state&&flags.includes("PLAYTEST_HP_MARGIN"))draft=reduceEnemies(base,variant);
    if(!draft&&growthScenario?.state&&witness?.nearby?.length){
     // Preserve layout and pressure, move only the observed blocker; every
     // candidate repeats the exact acquired build before normal local screen.
     if(variant===0&&pass===0&&witness.reason==="CHASE_STUCK"){
      const p=require("./growth-interior-corridor-pilot.cjs").propose(L,base,growthScenario.state,growthScenario.route,witness,4);
      if(p.draft)draft=p.draft;
     }
     if(!draft)draft=L.repairBlockerCorridor?.(base,witness,round);
    }
    if(!draft&&staticWitness?.won)draft=contactRepair.staticCandidate(base,staticWitness,round);
    if(!draft&&mixedTrial)draft=contactRepair.jointCandidate(base,flags,evidence,round);
    if(!draft&&contactTrial)draft=contactRepair.candidate(base,round);
    if(!draft)draft=L.repairCombatCandidate?.(base,flags,round,witness,evidence);
   }
   else if(strategy==="seed")draft=structuredClone(base);
   else draft=L.draftCandidate({...stage.settings,seed:((stage.settings.seed??42)+104729*round+7919*turn)%2147483648});
   if(!draft)continue;
   let hash=fingerprint(draft);
   if(skip(hash)||(flags.length&&hash===prior))continue;
   const check=preflight(draft);
   if(!check.passed){reject(hash,check.flags,"preflight");failures.push(...check.flags);continue;}
   if(staticWitnesses.length){
    const validated=checkStatic(draft);
    if(!validated.passed){reject(hash,["STATIC_POSITION_CLEAR"],"static-witness");failures.push("STATIC_POSITION_CLEAR");continue;}
    // Only the exact exploit was closed. The normal candidate screen and
    // complete strict grid remain authoritative; never certify here.
    earlyTrial={method:"static-crossfire",flags:["STATIC_POSITION_CLEAR"],accepted:true,exactHP:validated.rows[0].proof.hp,checked:validated.rows.length};
   }
   if(growthScenario?.state){
    let compiled=L.compile(draft);
    // A contact-mix trial can improve one weapon route while making the
    // baseline crowd/idle play unacceptably worse. Reject that inexpensive
    // gate before spending a full exact-build tactical portfolio.
    if(L.basicGate){
     let basic=L.basicGate(draft,compiled);
     // A new speed mix may invalidate only the original movement answer.
     // Try at most two bounded local routes before rejecting that design. An
     // idle or placement failure cannot be rescued by changing input.
     if(!basic.passed&&basic.primary?.passed&&basic.minimum?.passed&&L.previewRoute&&basic.flags?.every(f=>/ALL_KILLS|HP_MARGIN|CROWD_SINGLE_FILE|INTRO_RHYTHM|LIVE_LARGE/.test(f))){
      for(const routeVariant of [(round+5)%6,(round+4)%6]){
      const alternate=L.previewRoute(draft,routeVariant),altHash=alternate&&fingerprint(alternate);
      if(alternate&&!skip(altHash)&&preflight(alternate).passed){
       const altCompile=L.compile(alternate),alt=L.basicGate(alternate,altCompile);
       if(alt.passed){reject(hash,basic.flags,"basic");draft=alternate;compiled=altCompile;basic=alt;hash=altHash;break;}
       reject(altHash,alt.flags,"basic");
      }
      }
     }
     if(!basic.passed){reject(hash,basic.flags,"basic");failures.push(...basic.flags);continue;}
    }
    const exact=L.candidateGrowth([]).answerFor(draft,compiled.definition,growthScenario.state,{suggestedRoute:growthScenario.route});
    if(!exact.answer.passed){reject(hash,exact.answer.flags??["GROWTH_ANSWER_FAIL"],"acquired-build");failures.push(...(exact.answer.flags??["GROWTH_ANSWER_FAIL"]));continue;}
    if(exact.hint){const hints=Array.isArray(draft.growthAnswerHints)?draft.growthAnswerHints:[];draft={...draft,growthAnswerHints:[exact.hint,...hints.filter(h=>h?.key!==exact.hint.key)].slice(0,8)};}
   }
   let similarity=Math.max(0,...L.similarities(draft,others).map(x=>x.score));
   if(similarity>=.85){failures.push("DUPLICATE");continue;}
   const rate=shared?(shared.wins+1)/(shared.attempts+2):.5;
   if(!fresh&&idleScenario&&L.previewIdle){
    const proof=L.previewIdle(draft,idleScenario);
    if(!proof.passed)earlyFailure=proof;
   }
   let observed=earlyFailure?{flags:[earlyFailure.reason]}:{},revisionTrial=earlyTrial;
   let margin=earlyFailure?-200:L.previewMargin?L.previewMargin(draft,true,observed):0;
   if(earlyTrial?.accepted)earlyTrial.after=margin;
   if(fresh&&!earlyFailure&&margin<25&&L.repairCombatCandidate){
    const flags=observed.flags?.length?observed.flags:["INPUT_SENSITIVE"];
    const idle=flags.some(f=>/IDLE_CLEAR|IDLE_SURVIVED/.test(f));
    const hard=flags.some(f=>/ALL_KILLS|HP_MARGIN/.test(f));
    const method=idle?"tracked-pressure":hard?"dodge-window":"alternate-route";
    const alternate=[3,0,2][variant];
    const past=rates.outcomes?.[trialKey(stage,{method,flags})];
    if(!past||past.attempts<3||past.wins/past.attempts>=.25){
     revisionTrial={method,flags,before:margin,accepted:false};
     try{
      const adjusted=(idle||hard)?L.repairCombatCandidate(draft,flags,idle?variant:1):draft;
      if(adjusted&&preflight(adjusted).passed){
       const revised=idle?adjusted:L.previewRoute(adjusted,alternate);
       if(revised&&preflight(revised).passed&&!tried.has(fingerprint(revised))){
        const sim=Math.max(0,...L.similarities(revised,others).map(x=>x.score));
        if(sim<.85){
         const metrics={},next=L.previewMargin(revised,true,metrics);
         revisionTrial.after=next;
         if(next>margin){
          draft=revised;hash=fingerprint(draft);similarity=sim;observed=metrics;margin=next;
          revisionTrial.accepted=true;
          if(!idle)probe=alternate;
         }
        }
       }
      }
     }catch(error){
      if(error.message==="yield combat slice")throw error;
      revisionTrial.error=error.message;
     }
    }
   }
   if(!checkStatic(draft).passed){reject(hash,["STATIC_POSITION_CLEAR"],"static-witness");failures.push("STATIC_POSITION_CLEAR");continue;}
   draft=preserveStatic(draft);
   const design=designScore(stage,draft);
   const fit=experienceFit(observed,stage.boss===true||draft.tier===3,{role:stage.concept?.role,pattern:draft.pattern??stage.settings?.pattern});
   if(fit){
    Object.assign(design,{observed,fit});
    if(!tutorial&&margin>=40){const diversity=adjacentDiversity(stage,observed,rates.experiencePeers);if(diversity)design.adjacentDiversity=diversity;}
   }
   // Stop rewarding excess HP once a route is robust. Never promote a failed probe.
   const quality=!tutorial&&fit&&margin>=40?40+10*fit.score:margin;
   const selectedStrategy=pinTrial?.accepted?pinTrial.method:strategy;
   const selectedKey=pinTrial?.accepted?[revision,cause,context,selectedStrategy].join("/"):key;
   const selectedShared=rates[selectedKey],selectedRate=selectedKey===key?rate:selectedShared?(selectedShared.wins+1)/(selectedShared.attempts+2):.5;
   return {draft,hash,key:selectedKey,strategy:selectedStrategy,variant,probe,revisionTrial,...(pinTrial?{pinTrial}:{}),design,rate:selectedRate,similarity,
    margin,lessons,score:quality+(design.adjacentDiversity?.score??0)*1.5+selectedRate+design.score+1-similarity+Number(!!targeted||strategy==="seed")+(verifiedEarly?1000:0)};
  }catch(error){
   if(error.message==="yield combat slice")throw error;
   failures.push("INVALID_LAYOUT");
  }
 }
 return {flags:[...new Set(failures.length?failures:["NO_NEW_CANDIDATE"])],lessons};
}
function choose(rows){
 return rows.filter(x=>x?.draft).sort((a,b)=>b.score-a.score||a.variant-b.variant)[0];
}
module.exports={learn,trialOutcomes,experienceFit,experienceShape,peerExperiences,adjacentDiversity,propose,choose,record,plan,revision,sharedRates,designScore,reduceEnemies};
