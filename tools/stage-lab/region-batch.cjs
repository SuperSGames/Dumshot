"use strict";
const copy=x=>JSON.parse(JSON.stringify(x));
const {designRegion}=require("./region-design.cjs");
const causal=require("./causal-learning.cjs");
const gate=require("./lab-repair-gate.cjs");
const adaptive=require("./adaptive-review.cjs");
const triage=require("./failure-triage.cjs");
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const AUDIT_REVISION="crowd-navigation-6";
const styles=["intercept","depth-shift","three-lane","diagonal"],patterns=["mixed","pincer","gauntlet","ambush","corridor","rear","crossfire"],terrains=["brick","dirt","stone","grass","asphalt"];
function repairSettings(settings,flags=[],iteration=0){
 const s=copy(settings),t={density:1,spacing:16,clearance:22,entryClear:12,pressure:1,windup:1,turretOffset:0,frontBias:0,arenaAt:.58,cover:4,fireTempo:1,waveIntensity:1,turretHp:1,turretDamage:1,sustained:0,turretCadence:3.5,turretProjectileSpeed:100,sustainedDamage:24,fireLanes:0,...s.tuning},has=(...names)=>names.some(x=>flags.includes(x));let action="NEW_LAYOUT";
 if(has("GROWTH_PATH_UNPROVEN")){action="WAIT_FOR_CONNECTED_PREDECESSOR";}
 else if(has("SIMPLE_ROUTE_WIN_RATE","CENTER_IDLE_CLEAR","IDLE_CLEAR","IDLE_SURVIVED","UPGRADED_IDLE_CLEAR","GROWTH_IDLE_NOT_DEAD")){t.sustained=1;t.fireLanes=1;t.sustainedDamage=clamp(t.sustainedDamage+4,16,32);t.turretDamage=clamp(t.turretDamage+.14,.8,1.8);t.turretCadence=clamp(t.turretCadence-.4,2.5,5);t.turretProjectileSpeed=clamp(100+(iteration%5)*10,75,130);t.cover=clamp(t.cover,3.5,4.5);action="OPEN_TELEGRAPHED_FIRE_LANES";}
 else if(flags.some(x=>/OBJECT_GAP|OBJECT_LAYOUT|TOO_FEW_OBJECTS|COVER_GAP|LOW_OBJECT_DENSITY/.test(x))){t.cover=clamp(t.cover+.5,3,5);action="REBUILD_VISIBLE_COVER";}
 else if(has("LIVE_LARGE_SOLO_PHASE","LARGE_ENEMY_MIXED_WAVES_REQUIRED")){t.arenaAt=clamp(t.arenaAt-.04,.48,.74);action="OVERLAP_LARGE_AND_PURSUIT";}
 else if(flags.some(x=>/ENTRY_|CROWD_|REPEATED_ENTRY_CLUSTER/.test(x))){t.spacing=clamp(t.spacing+3,8,28);t.waveIntensity=clamp(t.waveIntensity-.07,.8,1.45);action="DISPERSE_CROWD";}
 else if(flags.some(x=>/STUCK|BLOCKED|OVERLAP|SPAWN|CORRIDOR|geometry/i.test(x))){t.entryClear=clamp(t.entryClear+4,12,36);t.clearance=clamp(t.clearance+2,22,38);t.frontBias=0;t.spacing=clamp(t.spacing+2,8,28);action="OPEN_ENTRY_AND_SAFE_CORRIDOR";}
 else if(has("REGION_POWER_TOO_LOW","IDLE_CLEAR","IDLE_SURVIVED","UPGRADED_IDLE_CLEAR","GROWTH_IDLE_NOT_DEAD","SIMPLE_ROUTE_WIN_RATE","STATIC_POSITION_CLEAR","NO_ESSENTIAL_ACTION")){t.pressure=clamp(t.pressure+.12,.8,1.4);t.density=clamp(t.density+.06,.85,1.4);t.waveIntensity=clamp(t.waveIntensity+.06,.8,1.45);t.turretHp=clamp(t.turretHp+.15,1,3);t.turretDamage=clamp(t.turretDamage+.08,.8,1.8);t.turretOffset=iteration%3-1;action="INCREASE_TIMED_PRESSURE";}
 else if(has("REGION_ENTRY_TOO_HARD","PLAYTEST_HP_MARGIN","ALL_KILLS_PLAYTEST_FAILED","GROWTH_ANSWER_FAIL","PREAUTHORED_ANSWER_FAILED","GROWTH_PATH_REPLAY_FAILED","LOCAL_INPUT_FRAGILE","COMBINED_INPUT_FRAGILE","PRECISION_ANSWER_FAILED","INPUT_SENSITIVE","MINIMUM_BOSS_ROUTE_FAIL")){t.clearance=clamp(t.clearance+3,22,38);t.pressure=clamp(t.pressure-.09,.8,1.4);t.windup=clamp(t.windup+.08,.8,1.4);t.spacing=clamp(t.spacing+2,8,28);t.fireTempo=clamp(t.fireTempo+.10,.65,1.5);t.turretDamage=clamp(t.turretDamage-.08,.8,1.8);t.waveIntensity=clamp(t.waveIntensity-.07,.8,1.45);t.sustainedDamage=clamp(t.sustainedDamage-2,16,32);t.turretCadence=clamp(t.turretCadence+.25,2.5,5);action="RECOVER_DODGE_WINDOW";}
 else if(has("INTRO_RHYTHM_FAILED","BOSS_RHYTHM_FAILED","SPARSE_SCREEN","LONG_QUIET_INTERVAL","EMPTY_CLEAR_TAIL")){t.fireTempo=clamp(t.fireTempo+.12,.65,1.5);t.spacing=clamp(t.spacing+1,8,28);t.arenaAt=clamp(t.arenaAt-.02,.48,.74);action="REBALANCE_COMBAT_RHYTHM";}
 else if(has("INTRO_BOSS_DID_NOT_FIRE","NO_PROJECTILE_CONTRAST","PROJECTILE_CLEARANCE_FAIL","MIXED_PRESSURE_REQUIRED")){t.turretOffset=iteration%5-2;t.pressure=clamp(t.pressure+.08,.8,1.4);t.arenaAt=clamp(t.arenaAt-.02,.48,.74);action="REPOSITION_ATTACK_WINDOW";}
 else if(has("DUPLICATE")){s.pattern=s.pattern==="boss"?"boss":patterns[(patterns.indexOf(s.pattern)+2)%patterns.length];s.terrain=terrains[(terrains.indexOf(s.terrain)+1)%terrains.length];action="DIVERSIFY_ENCOUNTER";}
 else if(has("ARENA_OBJECT_LAYOUT","LOW_OBJECT_DENSITY")){t.clearance=clamp(t.clearance-2,22,38);action="REBUILD_OBJECT_DENSITY";}
 if(has("PLAYTEST_HP_MARGIN")){t.waveIntensity=clamp(t.waveIntensity-.06,.8,1.45);t.clearance=clamp(t.clearance+2,22,38);}
 if(has("ALL_KILLS_PLAYTEST_FAILED","LIVE_LARGE_SOLO_PHASE"))t.arenaAt=clamp(t.arenaAt-.025,.48,.74);
 if(has("MONSTER_STUCK")){t.entryClear=clamp(t.entryClear+3,12,36);t.frontBias=0;}
 s.routeStyle=styles[(styles.indexOf(s.routeStyle)+1)%styles.length];s.attempt=((s.attempt??0)+1)%100;
 if(s.attempt===0)s.seed=((s.seed??42)+65537)%2147483648;
 // Bounded tuning can otherwise get stuck at a saturated corner; explore fresh designs periodically.
 if(iteration>0&&iteration%12===0){s.seed=((s.seed??42)+7919)%2147483648;t.pressure=clamp(1+(iteration%5-2)*.08,.8,1.4);t.density=clamp(1+(iteration%7-3)*.04,.85,1.4);t.spacing=16;t.clearance=Math.max(24,t.clearance-4);t.frontBias=iteration%4;t.cover=4;t.fireTempo=1+(iteration%4)*.1;t.waveIntensity=1+(iteration%4)*.10;t.arenaAt=.50+(iteration%4)*.06;t.turretHp=1+(iteration%4)*.25;t.turretDamage=1;t.sustained=has("IDLE_CLEAR","IDLE_SURVIVED","UPGRADED_IDLE_CLEAR")?1:iteration%24===0?0:1;t.sustainedDamage=22+(iteration%5);t.turretCadence=3.2+(iteration%4)*.2;action+="_RESEED";}
 if(has("IDLE_CLEAR","IDLE_SURVIVED","UPGRADED_IDLE_CLEAR")&&iteration>=12){t.entryClear=clamp(t.entryClear,12,26);t.clearance=clamp(t.clearance,22,30);t.density=clamp(1.22+(iteration%3)*.08,.85,1.4);t.waveIntensity=clamp(1.05+(iteration%4)*.08,.8,1.45);}
 s.tuning=t;return {settings:s,action};
}
function factory(L){
 let cached=null,earlyCached=null;
 function init(options={}){
  const region=Number(options.region??1),mapSeed=Number(options.mapSeed??42),budget=Number(options.attempts??100);
  if(!Number.isInteger(budget)||budget<1||budget>1000)throw Error("attempts 1..1000");
  const plan=L.regionPlan(region,mapSeed),policy=L.policyPreview(options.policy??L.growthCatalog().policy).policy,previous=options.previous??[],older=options.older??[];if(region>1&&!previous.length)throw Error("previous region evidence required");if(region>2&&!older.length)throw Error("two-back region evidence required");
  const blueprint=designRegion(plan,region,mapSeed,policy),designed=new Map(blueprint.entries.map(e=>[e.id,e]));
  const stages=plan.map(p=>{const e=designed.get(p.id);return {...p,concept:{title:e.title,role:e.role,intent:e.intent,graphDepth:e.graphDepth},attempts:0,phase:"BUILD",settings:copy(e.settings),draft:null,local:null,growth:null,strict:null,lastFlags:[],history:[]};});
  return {schema:3,productionRevision:522,auditRevision:AUDIT_REVISION,blueprint,region,mapSeed,policy,budget,phase:"BUILD",cohort:0,steps:0,stages,blocker:null,previous,older,curve:null};
 }
 function upgradeAudit(b){
  if(b.auditRevision===AUDIT_REVISION){const changed=gate.refresh(b);if(b.phase==="BLOCKED"&&b.blocker?.reason==="LAB_REPAIR_REQUIRED"&&adaptive.targets(b).length){b.phase="BUILD";b.blocker=null;return true;}return changed;}
  b.auditRevision=AUDIT_REVISION;for(const s of b.stages){if(s.causalLearning?.length)s.previousEngineLearningCount=(s.previousEngineLearningCount??0)+s.causalLearning.length;delete s.causalLearning;delete s.causalTried;}b.phase="RECHECK";b.blocker=null;b.recheckPending=b.stages.filter(s=>s.local?.passed&&s.draft).map(s=>s.id);invalidate(b);
  for(const s of b.stages)if(!s.local?.passed){s.totalAttempts=(s.totalAttempts??0)+s.attempts;s.attempts=0;delete s.activeRepairRound;}
  gate.refresh(b);return true;
 }
 function session(b){const key=b.region+":"+b.mapSeed+":"+b.cohort+":"+JSON.stringify(b.stages.map(s=>s.draft));if(cached?.key!==key)cached={key,value:L.regionalGrowth(b.stages.map(s=>s.draft).filter(Boolean))};return cached.value;}
 function invalidate(b){b.cohort++;cached=null;earlyCached=null;b.curve=null;for(const s of b.stages){s.growth=null;s.strict=null;}}
 function failStage(b,s,flags,detail,phase,candidate){s.lastFlags=flags.length?flags:["UNKNOWN_FAILURE"];const diagnosis=triage.triage(s.lastFlags,detail);s.lastDiagnosis=diagnosis;if(gate.record(b,s,{...detail,diagnosis},candidate)){s.history.push({phase,flags:s.lastFlags,diagnosis,action:"STOP_FOR_LAB_REPAIR",attempt:s.attempts});if(s.history.length>30)s.history.shift();const changed=!!s.draft;s.draft=null;s.local=null;s.phase="LAB_REVIEW";if(changed)invalidate(b);b.phase="BUILD";return;}const next=repairSettings(s.settings,s.lastFlags,s.attempts);
 const family=s.lastFlags.slice().sort().join("|"),repeats=s.history.slice(-5).filter(x=>(x.flags??[]).slice().sort().join("|")===family).length;
 if(repeats>=3&&repeats%2===1){
  const t=next.settings.tuning,turn=(s.strategySwitches??0)+1;s.strategySwitches=turn;
  next.settings.seed=((next.settings.seed??42)+104729+turn*7919)%2147483648;
  if(/STUCK|BLOCKED|SPAWN|OVERLAP/.test(family)){t.entryClear=36;t.clearance=34;t.spacing=26;t.frontBias=0;t.cover=3.5;t.arenaAt=.52+turn%3*.05;next.action="SWITCH_ENTRY_GEOMETRY";}
  else if(/IDLE|SIMPLE_ROUTE/.test(family)){t.sustained=1;t.fireLanes=1;t.turretOffset=turn%5-2;t.turretCadence=2.7+turn%4*.35;t.turretProjectileSpeed=90+turn%4*10;t.sustainedDamage=22+turn%4*3;next.action="SWITCH_PRESSURE_GEOMETRY";}
  else{t.windup=1.05+turn%3*.12;t.fireTempo=.85+turn%4*.15;t.waveIntensity=.9+turn%4*.12;next.action="SWITCH_TACTICAL_LAYOUT";}
 }
 s.settings=next.settings;s.history.push({phase,flags:s.lastFlags,action:next.action,attempt:s.attempts,...(detail?{detail}: {})});if(s.history.length>30)s.history.shift();const changed=!!s.draft;s.draft=null;s.local=null;s.phase="BUILD";if(changed)invalidate(b);b.phase="BUILD";}
 function adoptCandidate(b,d){const s=b.stages.find(q=>q.id===d.id);if(!s||gate.blocked(s)||s.local?.passed||Boolean(s.boss)!==(d.tier===3)||(d.progression?.mapSeed??42)!==b.mapSeed)return false;if(JSON.stringify(d.progression?.policy)!==JSON.stringify(b.policy))return false;const planned=b.blueprint?.entries.find(e=>e.id===d.id)?.settings;if(planned&&(d.pattern!==planned.pattern||d.terrain!==planned.terrain||d.duration!==planned.duration))return false;const r=L.screenCandidate(d,b.stages.filter(q=>q!==s&&q.draft).map(q=>q.draft));if(!r.passed)return false;s.draft=copy(d);s.local={passed:true,fingerprint:r.baseline.fingerprint,simpleWinRate:r.simpleWinRate,basic:r.basic};s.phase="LOCAL_ONLY";s.lastFlags=[];s.history.push({phase:"IMPORT",action:"REVALIDATED_SAVED_CANDIDATE",attempt:s.attempts});invalidate(b);b.phase="BUILD";return true;}
 function summary(b){return {concept:b.blueprint?.concept,region:b.region,mapSeed:b.mapSeed,phase:b.phase,cohort:b.cohort,steps:b.steps,budget:b.budget,blocker:b.blocker,counts:{total:b.stages.length,local:b.stages.filter(s=>s.local?.passed).length,growth:b.stages.filter(s=>s.growth?.passed).length,strict:b.stages.filter(s=>s.strict?.passed).length},stages:b.stages.map(s=>({id:s.id,displayId:s.displayId,boss:s.boss,concept:s.concept,attempts:s.attempts,lastDiagnosis:s.lastDiagnosis??null,labRepairGate:gate.summary(s),labAdaptive:s.labAdaptive?{revision:s.labAdaptive.revision,last:s.labAdaptive.last,stats:s.labAdaptive.stats}:null,status:gate.blocked(s)?"LAB_REVIEW":s.strict?.passed?"QUALIFIED":s.growth?.passed?"GROWTH_PASSED":s.local?.passed?"LOCAL_ONLY":"PENDING",lastFlags:s.lastFlags,lastRepair:s.history.at(-1)?.action??null}))};}
 // The build pipeline is intentionally split into cheap structural preflight,
 // repair-candidate generation, and the expensive combat verifier. Keeping
 // these boundaries explicit lets regional workers schedule candidates without
 // paying for a full simulation when the layout is already invalid.
 function preflight(d){
  const compiled=L.compile(d),spawn=L.spawnQuality(compiled.definition),density=L.densityQuality(d,compiled.definition);
  if(compiled.unsupported?.length)return {passed:false,flags:["INVALID_LAYOUT"],density:{flags:compiled.unsupported}};
  if(!spawn.passed)return {passed:false,flags:["SPAWN_GEOMETRY"],density:spawn};
  if(!density.passed)return {passed:false,flags:density.flags?.length?density.flags:["LOW_OBJECT_DENSITY"],density};
  return {passed:true,compiled,definition:compiled.definition,density};
 }
 function combatVerify(d,others){return L.screenCandidate(d,others);}
 function repairCandidate(d,report,others,stage){
  const witness=report?.basic?.primary?.witness??report?.basic?.minimum?.witness??report?.basic?.rhythm?.witness??report?.basic?.minimumRhythm?.witness??null;
  const evidence=report?.basic?.rhythm?.damageEvidence??report?.basic?.minimumRhythm?.damageEvidence??null;
  if(L.measuredRepair){const measured=L.measuredRepair(d,report,others,stage?.causalLearning??[],stage?.attempts??0,causal.collect([],stage?.id),stage?.causalTried??[]);if(measured)return measured;}
  if(L.repairLocalRoute){const repaired=L.repairLocalRoute(d,others,report);if(repaired?.repaired)return {draft:repaired.draft,report:repaired.report};}
  return null;
 }
 function step(b,options={}){
  // Repair variants are first-class work units. Persist the selected variant
  // on the target stage so subsequent repair generation consumes it instead
  // of silently treating every worker job as the same attempt.
  if(Number.isInteger(options.repairVariant)&&options.targetId){const target=b.stages.find(s=>s.id===options.targetId);if(target){target.activeRepairRound=options.repairVariant;if(b.phase==="BUILD"&&options.repairVariant>0&&target.settings){target.settings={...target.settings,seed:((target.settings.seed??42)+options.repairVariant*104729)%2147483648};}}}
  if(!b||b.schema!==3)throw Error("old batch requires rebuild for regional curve");upgradeAudit(b);if(["COMPLETE","BLOCKED"].includes(b.phase))return summary(b);b.steps++;b.blocker=null;
  // A held stage is not allowed to generate ordinary candidates. It gets a measured
  // adaptive policy experiment instead, even while other stages are being rechecked.
  if(phaseForAdaptive(b)){
   const id=options.targetId??(b.steps%3===0?adaptive.targets(b)[0]:null),s=id&&b.stages.find(q=>q.id===id);
   if(s&&gate.blocked(s)){
    const r=adaptive.review(L,b,s,repairSettings);
    s.history.push({phase:"LAB_REVIEW",action:r.passed?"ADAPTIVE_POLICY_VERIFIED":"ADAPTIVE_POLICY_EXPERIMENT",detail:{kind:r.kind,revision:r.revision,flags:r.report?.flags,error:r.error}});if(s.history.length>30)s.history.shift();
    if(r.passed){gate.acceptAdaptive(s,r);s.draft=copy(r.draft);s.local={passed:true,fingerprint:r.report.fingerprint,simpleWinRate:r.report.simpleWinRate,basic:r.basic};s.lastFlags=[];s.phase="LOCAL_ONLY";invalidate(b);}
    return summary(b);
   }
  }
  if(b.phase==="RECHECK"){
   const i=options.targetId?b.recheckPending.indexOf(options.targetId):0;if(i<0)throw Error("recheck target missing");const id=b.recheckPending.splice(i,1)[0];if(!id){delete b.recheckPending;b.phase="BUILD";return summary(b);}
   const s=b.stages.find(x=>x.id===id);try{const r=L.screenCandidate(s.draft,b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft));if(r.passed){s.local={passed:true,fingerprint:r.baseline.fingerprint,simpleWinRate:r.simpleWinRate,basic:r.basic};s.lastFlags=[];s.phase="LOCAL_ONLY";s.history.push({phase:"RECHECK",action:"CURRENT_ENGINE_REVALIDATED"});}
   else{const witness=r.basic?.primary?.witness??r.basic?.minimum?.witness??r.basic?.rhythm?.witness??r.basic?.minimumRhythm?.witness??null,evidence=r.basic?.rhythm?.damageEvidence??r.basic?.minimumRhythm?.damageEvidence??null;s.seedCandidate=copy(s.draft);failStage(b,s,r.flags,{witness,evidence},"RECHECK");b.phase="RECHECK";}}
   catch(e){s.seedCandidate=copy(s.draft);failStage(b,s,["INVALID_LAYOUT"],{error:e.message},"RECHECK");b.phase="RECHECK";}
   return summary(b);
  }
  if(b.phase==="BUILD"){
   const pending=b.stages.filter(q=>!q.local?.passed);
   if(!pending.length){b.phase="GROWTH";return summary(b);}
   const eligible=pending.filter(q=>!gate.blocked(q)&&q.attempts<b.budget&&(!options.targetId||q.id===options.targetId)),known=new Set(b.stages.filter(q=>q.local?.passed).map(q=>q.id)),reachable=new Set(),queue=[];const entry=b.blueprint?.entry;if(known.has(entry)){reachable.add(entry);queue.push(entry);}const links=new Map(b.stages.map(q=>[q.id,q.links??[]]));for(let i=0;i<queue.length;i++)for(const id of links.get(queue[i])??[])if(known.has(id)&&!reachable.has(id)){reachable.add(id);queue.push(id);}const connected=q=>q.id===entry||q.links?.some(id=>reachable.has(id));const prototype=q=>q.prototype&&q.prototype.next<q.prototype.limit,prioritize=b.steps%4===0;const bossTurn=b.steps%10===0;const s=eligible.sort((a,z)=>Number(!!z.seedCandidate)-Number(!!a.seedCandidate)||(bossTurn?Number(z.boss)-Number(a.boss):0)||(prioritize?Number(!!prototype(z))-Number(!!prototype(a))||Number(connected(z))-Number(connected(a)):0)||a.attempts-z.attempts||Number(a.boss)-Number(z.boss))[0];
   if(!s){const held=pending.filter(gate.blocked),other=pending.filter(q=>!gate.blocked(q));if(!other.length&&adaptive.targets(b).length){const s=held.find(q=>q.id===adaptive.targets(b)[0]);const r=adaptive.review(L,b,s,repairSettings);if(r.passed){gate.acceptAdaptive(s,r);s.draft=copy(r.draft);s.local={passed:true,fingerprint:r.report.fingerprint,simpleWinRate:r.report.simpleWinRate,basic:r.basic};s.lastFlags=[];s.phase="LOCAL_ONLY";invalidate(b);}return summary(b);}b.phase="BLOCKED";b.blocker={displayId:pending[0].displayId,reason:other.length?"CANDIDATE_BUDGET_EXHAUSTED":"LAB_REPAIR_REQUIRED",remaining:pending.map(q=>({displayId:q.displayId,flags:q.lastFlags,labRepairGate:gate.summary(q)})),held:held.map(q=>q.displayId)};return summary(b);}
   s.attempts++;try{let d;if(options.candidateDraft)d=copy(options.candidateDraft);else if(s.seedCandidate){d=copy(s.seedCandidate);delete s.seedCandidate;}else if(s.repairCandidate&&L.repairCombatCandidate){const saved=s.repairCandidate;delete s.repairCandidate;d=saved.measured?copy(saved.draft):L.repairCombatCandidate(saved.draft,s.lastFlags,saved.round,saved.witness,saved.evidence)??L.draftCandidate(s.settings);s.activeRepairRound=saved.round;}else if(s.prototype&&s.prototype.next<s.prototype.limit){const v=s.prototype.next++,q=copy(s.prototype.draft);q.revision=(q.revision??1)+v+1;const phases=[-48,-24,0,24,48,72],cadences=[-.55,-.25,.25],speeds=[-10,15];for(const [i,t] of q.turrets.entries()){t.startTick=Math.max(60,t.startTick+phases[v%6]+(i%2?12:0));t.cooldown=clamp(t.cooldown+cadences[Math.floor(v/6)%3],1.9,8);t.speed=clamp(t.speed+speeds[Math.floor(v/18)],75,150);}d=q;}else d=L.draftCandidate(s.settings);const others=b.stages.filter(q=>q!==s&&q.draft).map(q=>q.draft);
    // Phase 0: reject structural candidates without entering the 60Hz battle
    // engine. This is the critical split between cheap diagnosis and expensive
    // combat verification.
    let r;try{if(options.candidateOnly&&s.lastFlags?.length&&L.repairCombatCandidate){const detail=s.lastDiagnosis??s.history?.at(-1)?.detail??{};const witness=detail.witness??s.history?.slice().reverse().find(h=>h.detail?.witness)?.detail?.witness??null;const evidence=detail.evidence??s.history?.slice().reverse().find(h=>h.detail?.evidence)?.detail?.evidence??null;const repaired=L.repairCombatCandidate(d,s.lastFlags,options.repairVariant??0,witness,evidence);if(repaired)d=repaired;}const p=preflight(d);if(options.candidateOnly){if(p.passed)s.candidatePreview={draft:copy(d),preflight:{passed:true},repairVariant:options.repairVariant??0};else{delete s.candidatePreview;failStage(b,s,p.flags,{layout:p.density?.flags??[]} ,"PREFLIGHT",d);}return summary(b);}r=p.passed?combatVerify(d,others):p;}catch(e){r={passed:false,flags:["INVALID_LAYOUT"],density:{flags:[e.message]}}}
   let measured=null;if(!r.passed&&L.measuredRepair){measured=L.measuredRepair(d,r,others,s.causalLearning??[],s.attempts,causal.collect(b.stages,s.id),s.causalTried??[]);if(measured){s.causalLearning=[...(s.causalLearning??[]),measured.learning].slice(-30);s.causalTried=[...(s.causalTried??[]),...(measured.learning.tried??[]).map(key=>({scenario:measured.learning.scenario,key}))].slice(-300);if(measured.improved){d=measured.draft;r=measured.report;s.history.push({phase:"BUILD",action:"MEASURED_CAUSAL_REPAIR",attempt:s.attempts,detail:{strategy:measured.learning.selected,before:measured.learning.before.score,fullFlags:r.flags}});}}}if(!r.passed&&L.repairLocalRoute){const repaired=L.repairLocalRoute(d,others,r);if(repaired.repaired){d=repaired.draft;r=repaired.report;s.history.push({phase:"BUILD",flags:[],action:"TACTICAL_ROUTE_REVALIDATED",attempt:s.attempts});}}
    // Keep a good geometry instead of discarding it for a marginal simple-route or timing failure.
    if(!r.passed&&r.flags.length&&r.flags.every(f=>["SIMPLE_ROUTE_WIN_RATE","INPUT_SENSITIVE"].includes(f))){
     for(const v of [{phase:24,cadence:-.35,speed:10},{phase:-24,cadence:.25,speed:-10},{phase:48,cadence:-.15,speed:0}]){
      const q=copy(d);q.revision=(q.revision??1)+1;for(const t of q.turrets){t.startTick=Math.max(60,t.startTick+v.phase);t.cooldown=clamp(t.cooldown+v.cadence,1.9,8);t.speed=clamp(t.speed+v.speed,75,150);}
      const z=L.screenCandidate(q,others);if(z.passed){d=q;r=z;s.history.push({phase:"BUILD",flags:[],action:"PRESERVE_GEOMETRY_REFINE_FIRE_TIMING",attempt:s.attempts});break;}
     }
    }
    if(!r.passed){const round=(s.activeRepairRound??-1)+1;delete s.activeRepairRound;const witness=r.basic?.primary?.witness??r.basic?.minimum?.witness??r.basic?.rhythm?.witness??r.basic?.minimumRhythm?.witness??null,evidence=r.basic?.rhythm?.damageEvidence??r.basic?.minimumRhythm?.damageEvidence??null;if(measured){if(measured.improved&&round<6)s.repairCandidate={draft:copy(d),round,witness,evidence,measured:true};else delete s.repairCandidate;}else if(round<6&&L.repairCombatCandidate&&L.repairCombatCandidate(d,r.flags,round,witness,evidence))s.repairCandidate={draft:copy(d),round,witness,evidence};else delete s.repairCandidate;failStage(b,s,r.flags,{simpleWinRate:r.simpleWinRate??null,layout:r.density?.flags??[],idle:r.basic?.primary?.result??null,witness,evidence,rhythm:r.basic?.rhythm?.flags??[] },"BUILD",d);}
    else{delete s.activeRepairRound;delete s.repairCandidate;let early=null;if(!options.deferGrowth&&connected(s)&&typeof L.candidateGrowth==="function"){const candidates=[...(b.previous??[]),...(b.older??[]),...others],key=b.cohort;if(earlyCached?.key!==key)earlyCached={key,session:L.candidateGrowth(candidates)};early=earlyCached.session.audit(d,L.compile(d).definition,{shortestOnly:true,fast:true});if(!early.passed&&!early.flags.includes("GROWTH_PATH_UNPROVEN")){const dep=early.errors?.find(e=>e.predecessor),source=dep&&b.stages.find(q=>q.id===dep.predecessor);if(source){failStage(b,source,["GROWTH_PATH_REPLAY_FAILED"],{requiredBy:s.displayId,error:dep.error},"EARLY_GROWTH");return summary(b);}const failure=early.rows?.find(x=>x.answer&&!x.answer.passed);let probe=null;if(failure&&typeof L.weaponRouteProbe==="function"){const actual=earlyCached.session.buildStates(d,{shortestOnly:true}).states.find(x=>x.mode===failure.mode&&x.policy===failure.policy&&x.shopSeed===failure.shopSeed);if(actual){const p=L.weaponRouteProbe(d,actual.state,2);probe={policy:failure.policy,alternativeWon:p.passed,name:p.best.name,hp:p.best.proof.minHpPercent,kills:p.best.proof.kills,route:p.passed?p.best.route:null};}}failStage(b,s,early.flags,{probe,builds:early.rows?.map(x=>({policy:x.policy,build:x.build,coins:x.coins,idle:x.idle?.result,answer:x.answer?.result})),errors:early.errors},"EARLY_GROWTH");return summary(b);}}s.draft=d;s.local={passed:true,fingerprint:r.baseline.fingerprint,simpleWinRate:r.simpleWinRate,basic:r.basic,earlyGrowth:early?.passed?{passed:true,uniqueBuilds:early.uniqueBuilds,rows:early.rows.map(x=>({policy:x.policy,shopSeed:x.shopSeed,build:x.build,coins:x.coins}))}:null};s.lastFlags=[];s.phase="LOCAL_ONLY";invalidate(b);}
   }catch(e){failStage(b,s,["INVALID_LAYOUT"],{error:e.message},"BUILD");}
   return summary(b);
  }
  if(b.phase==="GROWTH"){
   const s=b.stages.find(q=>!q.growth?.passed&&(!options.targetId||q.id===options.targetId));if(!s){b.phase="STRICT";return summary(b);}
   try{const q=session(b).audit(s.draft,L.compile(s.draft).definition,{fast:true});
    if(!q.passed){const dep=q.errors?.find(e=>e.predecessor),source=dep&&b.stages.find(x=>x.id===dep.predecessor);
     if(source){failStage(b,source,["GROWTH_PATH_REPLAY_FAILED"],{requiredBy:s.displayId,error:dep.error},"GROWTH");}
     else if(q.flags.includes("GROWTH_PATH_UNPROVEN")||q.errors?.length){b.phase="BLOCKED";b.blocker={displayId:s.displayId,reason:"GROWTH_DEPENDENCY_UNPROVEN",flags:q.flags,errors:q.errors};}
     else failStage(b,s,q.flags,{failed:q.rows?.filter(x=>!x.passed).map(x=>({mode:x.mode,policy:x.policy,build:x.build,idle:x.idle?.result,answer:x.answer?.result}))},"GROWTH");
    }else if(q.paths.missing.length){b.phase="BLOCKED";b.blocker={displayId:s.displayId,reason:"MISSING_REGION_PREDECESSORS",missing:q.paths.missing};}
    else{s.growth={passed:true,cohort:b.cohort,uniqueBuilds:q.uniqueBuilds,rows:q.rows.map(x=>({mode:x.mode,policy:x.policy,shopSeed:x.shopSeed,coins:x.coins,build:x.build,idle:x.idle.result,hp:x.answer.hp,kills:x.answer.kills}))};s.phase="GROWTH_PASSED";}
   }catch(e){b.phase="BLOCKED";b.blocker={displayId:s.displayId,reason:"GROWTH_ERROR",error:e.message};}
   return summary(b);
  }
  if(b.phase==="STRICT"){
   const s=b.stages.find(q=>!q.strict?.passed&&(!options.targetId||q.id===options.targetId));if(!s){b.phase=b.region===1?"COMPLETE":"CURVE";if(b.region===1)b.curve={passed:true,cohort:b.cohort,scope:"initial region; next region comparison pending"};return summary(b);}
   try{const q=L.assess(s.draft,session(b)),similar=L.similarities(s.draft,b.stages.filter(x=>x!==s).map(x=>x.draft)).filter(x=>x.score>=.85);
    if(!q.qualityPassed||similar.length){const flags=[...(q.strictWarnings??q.unsupported??[]),...(similar.length?["DUPLICATE"]:[])];if(flags.includes("GROWTH_COVERAGE_INCOMPLETE")){b.phase="BLOCKED";b.blocker={displayId:s.displayId,reason:"GROWTH_COVERAGE_INCOMPLETE",flags};}else failStage(b,s,flags,{status:q.status,simpleWinRate:q.simpleWinRate??null},"STRICT");}
    else{s.strict={passed:true,cohort:b.cohort,fingerprint:q.fingerprint??s.local.fingerprint,flags:[]};s.phase="QUALIFIED";}
   }catch(e){b.phase="BLOCKED";b.blocker={displayId:s.displayId,reason:"STRICT_ERROR",error:e.message};}
   return summary(b);
  }
  if(b.phase==="CURVE"){
   try{const q=L.regionCurveAudit(b.stages.map(s=>s.draft),b.previous,b.older,session(b));b.curve={...q,cohort:b.cohort};
    if(q.passed){b.phase="COMPLETE";return summary(b);}
    if(q.flags.includes("REGION_CURVE_EVIDENCE_MISSING")||q.flags.includes("PREVIOUS_FULL_GROWTH_UNPROVEN")){b.phase="BLOCKED";b.blocker={reason:"REGION_CURVE_UNPROVEN",flags:q.flags};return summary(b);}
    const tooHard=q.flags.includes("NEXT_ENTRY_TOO_HARD_AFTER_GROWTH")||q.ranges[0].min>=q.ranges[1].max;
    const pick=tooHard?b.stages.find(s=>s.displayId.endsWith("-1")):b.stages.find(s=>s.id===q.measured[0].slice().sort((a,z)=>a.score-z.score)[0]?.id);
    if(!pick)throw Error("curve repair target missing");
    failStage(b,pick,[tooHard?"REGION_ENTRY_TOO_HARD":"REGION_POWER_TOO_LOW"],{ranges:q.ranges,flags:q.flags},"CURVE");
   }catch(e){b.phase="BLOCKED";b.blocker={reason:"REGION_CURVE_ERROR",error:e.message};}return summary(b);
  }
  throw Error("unknown batch phase");
 }
 function extend(b,more=100){if(b.phase!=="BLOCKED"||b.blocker?.reason!=="CANDIDATE_BUDGET_EXHAUSTED")throw Error("not a budget blocker");if(!Number.isInteger(more)||more<1||b.budget+more>1000)throw Error("budget limit");b.budget+=more;b.phase="BUILD";b.blocker=null;return summary(b);}
 // A spent search budget is not completion. Start another search epoch for the unfinished layouts.
 function recycle(b){
  if(b.phase!=="BLOCKED"||b.blocker?.reason!=="CANDIDATE_BUDGET_EXHAUSTED")throw Error("only exhausted candidate searches can recycle");
  b.searchEpoch=(b.searchEpoch??0)+1;
  for(const s of b.stages.filter(x=>!x.local?.passed&&!gate.blocked(x))){
   s.totalAttempts=(s.totalAttempts??0)+s.attempts;
   const fresh=copy(b.blueprint.entries.find(e=>e.id===s.id).settings);
   fresh.seed=((fresh.seed??42)+b.searchEpoch*104729+s.totalAttempts*7919)%2147483648;
   const next=repairSettings(fresh,s.lastFlags,s.totalAttempts+b.searchEpoch);
   s.settings=next.settings;s.attempts=0;s.prototype=null;delete s.repairCandidate;delete s.activeRepairRound;s.history.push({phase:"BUILD",action:"NEW_SEARCH_EPOCH",epoch:b.searchEpoch,flags:s.lastFlags});if(s.history.length>30)s.history.shift();
  }
  b.phase="BUILD";b.blocker=null;b.budget=100;return summary(b);
 }
 function exportBundle(b){if(b.phase!=="COMPLETE"||!b.curve?.passed||b.curve.cohort!==b.cohort||b.stages.some(s=>!s.strict?.passed||s.strict.fingerprint!==s.local?.fingerprint||s.strict.cohort!==b.cohort||!s.growth?.passed||s.growth.cohort!==b.cohort))throw Error("region not certified");return {schema:3,blueprint:b.blueprint,region:b.region,mapSeed:b.mapSeed,cohort:b.cohort,curve:b.curve,stages:b.stages.map(s=>({displayId:s.displayId,draft:s.draft,local:s.local,growth:s.growth,strict:s.strict}))};}
 // With no rechecks left the coordinator needs an empty worker queue
 // to call step() and transition to BUILD, even when review holds remain.
 function phaseForAdaptive(b){
  return b.phase==="BUILD"||(b.phase==="RECHECK"&&b.recheckPending?.length>0);
 }
 function parallelTargets(b,limit){
  let ids=[];
  if(b.phase==="RECHECK")ids=b.recheckPending??[];
  if(b.phase==="BUILD")ids=b.stages.filter(s=>!s.local?.passed&&!gate.blocked(s)&&s.attempts<b.budget).sort((a,z)=>Number(!!z.seedCandidate)-Number(!!a.seedCandidate)||a.attempts-z.attempts||Number(a.boss)-Number(z.boss)).map(s=>s.id);
  if(b.phase==="GROWTH")ids=b.stages.filter(s=>!s.growth?.passed).map(s=>s.id);
  if(b.phase==="STRICT")ids=b.stages.filter(s=>!s.strict?.passed).map(s=>s.id);
  if(phaseForAdaptive(b))return adaptive.mix(ids,adaptive.targets(b),limit);
  return ids.slice(0,limit);
 }
 function targetStamp(s,phase){
  const q={...s};
  if(phase==="BUILD"||phase==="RECHECK"){delete q.growth;delete q.strict;}
  return require("node:crypto").createHash("sha256").update(JSON.stringify(q)).digest("hex");
 }
 function mergeCompleted(b,result){
  const {id,basePhase,baseCohort,baseStage,batch}=result;
  const current=b.stages.find(s=>s.id===id);
  if(batch.auditRevision!==b.auditRevision||batch.productionRevision!==b.productionRevision)return {batch:b,accepted:false};
  if(!current||b.phase!==basePhase||targetStamp(current,basePhase)!==baseStage)return {batch:b,accepted:false};
  if((basePhase==="GROWTH"||basePhase==="STRICT")&&b.cohort!==baseCohort)return {batch:b,accepted:false};
  if(basePhase==="GROWTH"||basePhase==="STRICT"){
   const next=batch.stages.find(s=>s.id===id),key=basePhase==="GROWTH"?"growth":"strict";
   if(batch.cohort===baseCohort&&batch.phase===basePhase&&next?.[key]?.passed){
    b.stages[b.stages.indexOf(current)]=next;b.steps++;return {batch:b,accepted:true};
   }
   if(batch.cohort===baseCohort&&batch.phase==="BLOCKED"){b.phase=batch.phase;b.blocker=batch.blocker;b.steps++;return {batch:b,accepted:true};}
   batch.steps=b.steps+1;return {batch,accepted:true};
  }
  return {batch:mergeParallel(b,[{...result,basePhase:b.phase,baseCohort:b.cohort,baseSteps:b.steps}]),accepted:true};
 }
 function mergeParallel(b,results){
  const phase=b.phase,cohort=b.cohort,baseSteps=b.steps;
  if(results.some(x=>x.baseCohort!==cohort||x.basePhase!==phase||x.baseSteps!==baseSteps))throw Error("parallel cohort changed");
  if(phase==="GROWTH"||phase==="STRICT"){
   // A failed dependency can change another stage and invalidate the entire
   // cohort. Commit that repair alone; never attach stale proofs.
   const failed=results.find(x=>x.batch.cohort!==cohort||x.batch.phase!==phase||!x.batch.stages.find(s=>s.id===x.id)?.[phase==="GROWTH"?"growth":"strict"]?.passed);
   if(failed){const next=failed.batch;next.steps=baseSteps+results.length;return next;}
   for(const x of results){const i=b.stages.findIndex(s=>s.id===x.id);b.stages[i]=x.batch.stages.find(s=>s.id===x.id);}
  }else if(phase==="RECHECK"||phase==="BUILD"){
   let changed=false;
   for(const x of results){
    const i=b.stages.findIndex(s=>s.id===x.id),old=b.stages[i],s=x.batch.stages.find(s=>s.id===x.id);if(!s||i<0)throw Error("parallel target missing");
    // Local worker checks use the same immutable starting cohort. Recheck
    // similarity against results already accepted in this wave.
    if(s.local?.passed&&s.draft){
     const others=b.stages.filter(z=>z.id!==s.id&&z.draft).map(z=>z.draft);
     const duplicate=L.similarities(s.draft,others).filter(z=>z.score>=.85);
     if(duplicate.length){const candidate=copy(s.draft);failStage(b,s,["DUPLICATE"],{parallel:true,similar:duplicate},"PARALLEL_MERGE");s.history.push({phase:"PARALLEL_MERGE",action:"REJECT_CROSS_WORKER_DUPLICATE"});changed=true;}
    }
    if(JSON.stringify(old.draft)!==JSON.stringify(s.draft))changed=true;
    b.stages[i]=s;
    if(phase==="RECHECK")b.recheckPending=b.recheckPending.filter(id=>id!==s.id);
   }
   if(changed&&b.cohort===cohort)invalidate(b);else if(changed){for(const s of b.stages){s.growth=null;s.strict=null;}b.curve=null;}
   b.phase=phase;
  }else throw Error("unsupported parallel phase "+phase);
  b.steps=baseSteps+results.length;return b;
 }
 return {init,step,summary,extend,recycle,exportBundle,adoptCandidate,upgradeAudit,parallelTargets,mergeParallel,mergeCompleted,targetStamp};
}
module.exports={factory,repairSettings};
