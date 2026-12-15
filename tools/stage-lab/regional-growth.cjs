"use strict";
// Regional growth uses real map adjacency, real predecessor clears and real shop transactions.
// Candidate definitions are read-only evidence, never installed as certified stages.
const cp=x=>JSON.parse(JSON.stringify(x));
const coverage=(()=>{
// Catalog-driven, bounded interaction coverage. These are purchase intentions,
// not fabricated builds. Only real settled paths can supply attained states.
const CORE=["save","weapon","shotgun","rifle","split","skill","mixed"];
const revision="catalog-pairwise-v2";
const ids=xs=>[...new Set((xs??[]).map(x=>x?.id).filter(x=>typeof x==="string"&&/^[a-zA-Z0-9_-]+$/.test(x)))];
function corePlans(){return CORE.flatMap(policy=>(policy==="skill"||policy==="mixed"?[42,97]:[42]).map(shopSeed=>({policy,shopSeed,kind:"core"})));}
function plans(C,d,{coreOnly=false}={}){
 const core=corePlans(),weapons=ids(C.weapons),skills=ids(C.skills);
 if(coreOnly)return core;
 const [depth,lane]=String(d.id).split("-").map(Number),ordinal=Math.max(0,((depth||1)-1)*5+(lane||0)),extra=[];
 const legacy=new Set(["pistol:pistol","shotgun:shotgun","rifle:rifle","shotgun:rifle"]);
 // Small catalogs: all ordered pairs on each stage. Large ones: diagonal
 // and rotating ordered pairs; each offset is covered across N stage slots.
 for(let i=0;i<weapons.length;i++)for(const j of weapons.length<=4?weapons.map((_,j)=>j):[...new Set([i,(i+ordinal%weapons.length)%weapons.length])]){
  const left=weapons[i],right=weapons[j];if(legacy.has(left+":"+right))continue;
  extra.push({policy:"pair:"+left+":"+right,shopSeed:42,kind:"pair",left,right});
 }
 // Rotate targeted skills independently of weapon pairs; no Cartesian
 // product of all skill levels. Actual offers/coins still decide purchases.
 const n=Math.min(4,skills.length);
 for(let i=0;i<n;i++){const skill=skills[(ordinal*n+i)%skills.length];extra.push({policy:"skill:"+skill,shopSeed:[42,97,211,563][i],kind:"skill",skill});}
 // Sample interactions independently rather than crossing every possible
 // skill vector with every weapon pair. Rotate two pairs per stage slot.
 const synergies=skills.flatMap((a,i)=>skills.slice(i+1).map(b=>[a,b]));
 for(let i=0;i<Math.min(2,synergies.length);i++){
  const [a,b]=synergies[(ordinal*2+i)%synergies.length];extra.push({policy:"synergy:"+a+":"+b,shopSeed:i?97:42,kind:"synergy",skills:[a,b]});
 }
 if(weapons.length&&skills.length)for(let i=0;i<Math.min(2,weapons.length*skills.length);i++){
  const k=(ordinal*2+i)%(weapons.length*skills.length),weapon=weapons[Math.floor(k/skills.length)],skill=skills[k%skills.length];
  extra.push({policy:"hybrid:"+weapon+":"+skill,shopSeed:i?97:42,kind:"hybrid",weapon,skill});
 }
 return [...core,...extra];
}
function nominalDamage(build,policy){
 if(!build||!policy?.weaponStats)return null;
 const ss=policy.skillStats??{},skills=build.skills??{},hand=(id,level)=>{
  const w=policy.weaponStats[id];if(!w||!(w.delay>0)||!Number.isFinite(w.damageGrowth))return null;
  return w.damage*(1+(Math.max(1,level??1)-1)*w.damageGrowth)*(1+(skills.power??0)*(ss.power??0))*(w.count+(skills.multi??0)*(ss.multi??0))/w.delay*(1+(skills.rapid??0)*(ss.rapid??0));
 };
 const l=hand(build.left,build.leftLevel),r=hand(build.right,build.rightLevel);return l===null||r===null?null:Math.round((l+r)*100)/100;
}
function weaponRisk(C,d,rows){
 const policy=d.progression?.policy??C.economyPolicy,baseline=rows.find(r=>r.mode==="shortest"&&r.policy==="save"&&r.answer?.passed);
 const floor=nominalDamage(baseline?.build,policy),risks=[];
 if(floor>0)for(const r of rows){const damage=nominalDamage(r.build,policy);if(r.answer?.passed===false&&damage!==null&&damage<floor*.8)risks.push({mode:r.mode,policy:r.policy,build:r.build,nominalDps:damage,baselineNominalDps:floor,kills:r.answer.kills,hp:r.answer.hp,reason:"LOW_NOMINAL_DAMAGE_WITH_ACTIVE_FAILURE"});}
 return {scope:"theoretical projectile output without hit rate, crit, targeting, collision or overkill; diagnostic only",baselineNominalDps:floor,risks};
}
function describe(C,d,rows,{coreOnly=false,expectedModes=null}={}){
 const plan=plans(C,d,{coreOnly}),byPolicy=new Map(plan.map(p=>[p.policy,p])),extra=rows.filter(r=>byPolicy.get(r.policy)?.kind!=="core").map(r=>{
  const p=byPolicy.get(r.policy);if(!p)return null;
  const has=skill=>(r.build?.skills?.[skill]??0)>0;
  const attained=p.kind==="pair"?r.build?.left===p.left&&r.build?.right===p.right:p.kind==="synergy"?p.skills.every(has):p.kind==="hybrid"?(r.build?.left===p.weapon||r.build?.right===p.weapon)&&has(p.skill):has(p.skill);
  return {mode:r.mode,policy:r.policy,attained,passed:attained?!!r.passed:null,actualBuildPassed:!!r.passed,build:r.build};
 }).filter(Boolean);
 const modes=expectedModes??[...new Set(rows.map(r=>r.mode))],expected=plan.length*modes.length;
 return {revision,coreOnly,plannedPolicies:plan.length,expectedRows:expected,observedRows:rows.length,complete:rows.length===expected&&expected>0,extraObserved:extra.length,extraAttained:extra.filter(r=>r.attained).length,notAttained:extra.filter(r=>!r.attained).map(r=>({mode:r.mode,policy:r.policy})),extra,weaponRisk:weaponRisk(C,d,rows)};
}
function policySpec(policy){
 if(typeof policy!=="string")return null;
 const parts=policy.split(":");
 if(parts.length===3&&parts[0]==="pair")return {kind:"pair",left:parts[1],right:parts[2]};
 if(parts.length===2&&parts[0]==="skill")return {kind:"skill",skill:parts[1]};
 if(parts.length===3&&parts[0]==="synergy")return {kind:"synergy",skills:parts.slice(1)};
 if(parts.length===3&&parts[0]==="hybrid")return {kind:"hybrid",weapon:parts[1],skill:parts[2]};
 return null;
}
return {revision,corePlans,plans,describe,policySpec,nominalDamage,weaponRisk};

})();
const exactCombatMemo=new Map();
function exactMemo(key,calculate){if(exactCombatMemo.has(key))return cp(exactCombatMemo.get(key));const v=calculate();exactCombatMemo.set(key,cp(v));if(exactCombatMemo.size>128)exactCombatMemo.delete(exactCombatMemo.keys().next().value);return v;}
// The sampled build panel is not a population probability. Rare power spikes
// must not drive the ordinary difficulty target; still inspect their combat.
const BALANCE_REVISION="ordinary-80-v1",MAX_ORDINARY_MOVEMENT_EXCEPTIONS=.20;
function growthTier(row){
 const jackpots=(row.ledger??[]).filter(x=>x.slot?.kind==="jackpot"&&x.slot.after>x.slot.before);
 return {tier:row.mode==="extended"?"completionist":jackpots.length?"jackpot":"ordinary",jackpots:jackpots.length};
}
function movementBalance(rows){
 const distinct=new Map(),stress=[];
 for(const row of rows){
  const {tier}=growthTier(row);
  if(tier!=="ordinary"){if(row.movementException)stress.push({mode:row.mode,policy:row.policy,shopSeed:row.shopSeed,tier,build:row.build,reason:row.idle?.reason??null});continue;}
  const k=row.buildKey??JSON.stringify(row.build),old=distinct.get(k);
  distinct.set(k,{exception:!!row.movementException||!!old?.exception,minimum:row.policy==="save"||!!old?.minimum});
 }
 const ordinary=[...distinct.values()],exceptions=ordinary.filter(x=>x.exception).length,allowed=Math.floor(ordinary.length*MAX_ORDINARY_MOVEMENT_EXCEPTIONS);
 return {revision:BALANCE_REVISION,ordinaryBuilds:ordinary.length,ordinaryExceptions:exceptions,allowedOrdinaryExceptions:allowed,
  minimumException:ordinary.some(x=>x.minimum&&x.exception),stressExceptions:stress,
  passed:ordinary.length>0&&exceptions<=allowed&&!ordinary.some(x=>x.minimum&&x.exception)};
}
function validHintRoute(route,duration){
 return Array.isArray(route)&&route.length>=2&&route.length<=40&&route.every((p,i)=>Array.isArray(p)&&p.length===3&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<=(duration+45)*60&&Number.isFinite(p[1])&&p[1]>=12&&p[1]<=402&&Number.isFinite(p[2])&&p[2]>=12&&p[2]<=668&&(i?p[0]>route[i-1][0]:p[0]===0&&p[1]===207&&p[2]===460));
}
function factory(C,economy,compile,runIdle,runNormal,readDrafts){
 function pathsFor(d,known,priorOnly=false){
  const seed=d.progression?.mapSeed??42,target=C.node(seed,...d.id.split("-").map(Number)),atlas=C.atlasGrow(seed,0,0,target.chapter),records=atlas.byId,start=atlas.regions[0].start.n.id;
  if(d.id===start)return {shortest:[],extended:[],missing:[],reachable:true};
  const reached=new Set([start]),queue=[[start]],prev=new Map(),allowed=id=>id===d.id||known.has(id)&&(!priorOnly||records.get(id)?.n.chapter<target.chapter);
  if(!allowed(start))return {reachable:false,shortest:[],extended:[],missing:[start]};
  for(let i=0;i<queue.length;i++){const chain=queue[i],last=chain.at(-1),r=records.get(last);
   for(const next of r?.links??[]){const q=records.get(next);if(!q||q.n.chapter>target.chapter||reached.has(next)||!allowed(next))continue;
    reached.add(next);prev.set(next,last);if(next!==d.id)queue.push([...chain,next]);
   }
  }
  if(!reached.has(d.id))return {reachable:false,shortest:[],extended:[],missing:[...new Set(queue.flatMap(chain=>(records.get(chain.at(-1))?.links??[]).filter(id=>!allowed(id)&&records.get(id)?.n.chapter<=target.chapter)))]};
  const shortest=[];for(let p=prev.get(d.id);p;p=prev.get(p))shortest.unshift(p);
  const extended=queue.map(q=>q.at(-1)); // BFS ordering ensures each new stage has a cleared neighbor.
  const missing=[...new Set(extended.flatMap(id=>(records.get(id)?.links??[]).filter(q=>!allowed(q)&&records.get(q)?.n.chapter<=target.chapter)))];
  return {reachable:true,shortest,extended,missing};
 }
 function purchase(s,policy){
  const bought=[];
  function buy(kind,id,side){const before=s.coins;const ok=kind==="skill"?C.buySkill(s,id):C.buyWeapon(s,side,id,true);if(ok)bought.push({kind,id,...(kind==="weapon"?{side,level:s.hands[side].owned[id]}:{level:s.skills[id]}),price:before-s.coins});return ok;}
  const spec=coverage.policySpec(policy);
  if(policy==="mixed"||policy==="skill"||["skill","synergy","hybrid"].includes(spec?.kind)){
   const offers=(s.shop?.offers??[]).filter(id=>spec?.kind==="synergy"?spec.skills.includes(id):!["skill","hybrid"].includes(spec?.kind)||id===spec.skill).slice().sort((a,b)=>["power","rapid","multi","speed","armor","health","regen","crit"].indexOf(a)-["power","rapid","multi","speed","armor","health","regen","crit"].indexOf(b));
   for(const id of offers){if(C.skillPrice(s,id)<=s.coins&&buy("skill",id)&&(policy==="mixed"||spec?.kind==="hybrid"))break;}
  }
  if(["weapon","shotgun","rifle","split","mixed"].includes(policy)||["pair","hybrid"].includes(spec?.kind)){
   for(let n=0;n<40;n++){const choices=[0,1].map(side=>({side,id:spec?.kind==="pair"?(side===0?spec.left:spec.right):spec?.kind==="hybrid"?spec.weapon:policy==="shotgun"?"shotgun":policy==="rifle"?"rifle":policy==="split"||policy==="mixed"?(side===0?"shotgun":"rifle"):s.hands[side].equipped})).filter(q=>(s.hands[q.side].owned[q.id]??0)<s.labEconomy.weaponLevelCap&&C.weaponPrice(s,q.side,q.id)<=s.coins).sort((a,b)=>C.weaponPrice(s,a.side,a.id)-C.weaponPrice(s,b.side,b.id)||a.side-b.side);if(!choices.length||!buy("weapon",choices[0].id,choices[0].side)||policy==="mixed"||spec?.kind==="hybrid")break;}
  }return bought;
 }
 const stateCache=new Map(),memo=new Map(),routeCache=new Map();let prepared=0,settlementReuses=0,settlementReplays=0;
 let shortestRejects=0,hintAttempts=0,hintWins=0,authoredAttempts=0,tacticalDrives=0,tacticalEarlyWins=0,peerAttempts=0,peerWins=0,dodgeAttempts=0,dodgeWins=0,shortestStateReuses=0;
 const verifiedRoutes=new Map();
 // The authored path is a baseline, not a mandatory input for every weapon build.
 function routeKey(d,def,state){return [d.id,C.fingerprint(def),economy.key(economy.build(state)),C.fingerprint(state.labEconomy??C.economyPolicy)].join("|");}
 function routeFamily(d,def,state){return [d.id,C.fingerprint(def),C.fingerprint(state.labEconomy??C.economyPolicy)].join("|");}
 function rememberRoute(d,def,state,selected){
  if(!selected?.answer?.passed||selected.source==="authored"||!validHintRoute(selected.route,def.duration))return;
  const key=routeFamily(d,def,state),rows=verifiedRoutes.get(key)??[],route=JSON.stringify(selected.route);
  if(!rows.some(r=>r.key===route))rows.push({key:route,route:cp(selected.route),build:economy.build(state),hp:selected.answer.hp??0});
  verifiedRoutes.set(key,rows.slice(-12));
 }
 function peerRoutes(d,def,state){
  const build=economy.build(state),distance=b=>Number(build.left!==b.left)*10+Number(build.right!==b.right)*10+Math.abs((build.leftLevel??1)-(b.leftLevel??1))+Math.abs((build.rightLevel??1)-(b.rightLevel??1))+Object.keys({...build.skills,...b.skills}).reduce((n,k)=>n+Math.abs((build.skills?.[k]??0)-(b.skills?.[k]??0)),0);
  const prefix=d.id+"|"+C.fingerprint(def)+"|",suffix="|"+C.fingerprint(state.labEconomy??C.economyPolicy);
  const saved=[];
  for(const h of d.growthAnswerHints??[]){
   if(typeof h?.key!=="string"||!h.key.startsWith(prefix)||!h.key.endsWith(suffix)||!validHintRoute(h.route,def.duration))continue;
   try{const [left,right,leftLevel,rightLevel,skills]=JSON.parse(h.key.slice(prefix.length,-suffix.length));saved.push({key:JSON.stringify(h.route),route:h.route,build:{left,right,leftLevel,rightLevel,skills:Object.fromEntries(skills)},hp:0});}catch{}
  }
  const distinct=new Map([...saved,...(verifiedRoutes.get(routeFamily(d,def,state))??[])].map(r=>[r.key,r]));
  return [...distinct.values()].sort((a,b)=>distance(a.build)-distance(b.build)||b.hp-a.hp);
 }
 function repairWitness(d,def,state,route){
  if(!validHintRoute(route,def.duration))return null;
  const answer=runNormal({...d,route},{...def,route},state,{growth:true});
  return {answer,route,...(answer.passed?{hint:{key:routeKey(d,def,state),route:cp(route)}}:{})};
 }
 // Isolate a possible global weapon-stat issue before rebuilding a stage.
 // This is an A/B counterfactual, never an attained-growth pass or a
 // production economy mutation. Only the equipped nonstarter weapons are
 // changed; route, seed, levels, skills, prices, stage and all other stats
 // stay constant. Stop at the first measured active pass.
 function weaponSensitivity(d,def,scenario){
  if(!scenario?.state?.labEconomy||!validHintRoute(scenario.route,def.duration))return {experimentalOnly:true,rows:[],reason:"MISSING_EXACT_STATE_OR_ROUTE"};
  const original=scenario.state,build=economy.build(original),ids=[...new Set([build.left,build.right])].filter(id=>id!=="pistol"&&original.labEconomy.weaponStats?.[id]);
  if(!ids.length)return {experimentalOnly:true,rows:[],reason:"NO_NONSTARTER_EQUIPPED"};
  const rows=[];
  for(const factor of [1,1.1,1.2,1.3]){
   const state=cp(original),p=state.labEconomy;
   for(const id of ids)p.weaponStats[id].damage=Math.round(p.weaponStats[id].damage*factor*1000)/1000;
   state.labEconomy=C.validateEconomy(p);
   const r=repairWitness(d,def,state,scenario.route),a=r.answer;
   rows.push({factor,weaponIds:ids,nominalDps:coverage.nominalDamage(build,p),passed:a.passed,hp:a.hp,kills:a.kills,flags:a.flags});
   if(a.passed)break;
  }
  return {experimentalOnly:true,scope:"fixed attained build and route; hypothetical damage only; actual acquisition, idle, other stages and full balance unverified",rows};
 }
 function answerFor(d,def,state,options={}){
  const hintKey=routeKey(d,def,state),key=hintKey;
  if(routeCache.has(key))return routeCache.get(key);
  let route=def.route,answer=null,source="authored",nearMiss=null;
  const authoredId=JSON.stringify(route),attempted=new Set();let dodgeBudget=2;
  function tryDodge(candidate,checked){
   for(const variant of [1,0,2]){
    if(dodgeBudget<=0)break;
    const next=require("./growth-contact-repair.cjs").anticipateDodge({route:candidate,flags:checked.flags,evidence:checked.damageEvidence},variant);
    if(!next||attempted.has(JSON.stringify(next)))continue;
    dodgeBudget--;dodgeAttempts++;
    if(tryRoute({name:"anticipate-dodge",route:next},false)){dodgeWins++;return true;}
   }
   return false;
  }
  function tryRoute(row,allowDodge=true){
   if(row.proof&&!row.proof.won||!validHintRoute(row.route,def.duration))return false;
   const routeId=JSON.stringify(row.route);if(attempted.has(routeId))return false;attempted.add(routeId);
   const checked=runNormal({...d,route:row.route},{...def,route:row.route},state,{growth:true});
   if(checked.passed){route=row.route;answer=checked;source=row.name;return true;}
   if(!nearMiss||Number(!!checked.witness)>Number(!!nearMiss.answer.witness)||!!checked.witness===!!nearMiss.answer.witness&&checked.kills>nearMiss.answer.kills)
    nearMiss={route:row.route,answer:checked,source:row.name};
   return allowDodge&&tryDodge(row.route,checked);
  }
  // An exact suggestion may be checked before the baseline. It is still only
  // a suggestion: an independent battle must pass every normal gate. A failed
  // hint leaves the original authored and tactical routes available.
  const hint=(Array.isArray(d.growthAnswerHints)?d.growthAnswerHints:[]).find(h=>h?.key===hintKey&&validHintRoute(h.route,def.duration)&&JSON.stringify(h.route)!==authoredId);
  if(hint){hintAttempts++;if(tryRoute({name:"design-hint",route:hint.route},false))hintWins++;}
  if(!answer?.passed){
   authoredAttempts++;attempted.add(authoredId);
   answer=runNormal({...d,route:def.route},def,state,{growth:true});
   route=def.route;source="authored";
  }
  if(!answer.passed&&hint&&nearMiss&&tryDodge(nearMiss.route,nearMiss.answer))hintWins++;
  // A failing route from the old geometry may work after a causal repair.
  // It is an input suggestion, not a previous pass: real independent replay.
  if(!answer.passed&&validHintRoute(options.suggestedRoute,def.duration))tryRoute({name:"repair-witness",route:options.suggestedRoute});
  // A different attained build may use a previously successful route, but
  // only after independent full combat on this exact state. Limit to two
  // similar builds and retain all fallback strategies on failure.
  if(!answer.passed){let remaining=2;for(const peer of peerRoutes(d,def,state)){
   if(attempted.has(peer.key))continue;
   if(!remaining--)break;peerAttempts++;
   if(tryRoute({name:"verified-peer-route",route:peer.route})){peerWins++;break;}
  }}
  // Try one bounded, visible-state pack-aware drive before scanning six
  // legacy movement strategies. Every drive still requires an independent
  // normal-input replay; a drive's own win is not proof of no stuck enemies.
  if(!answer.passed&&def.design?.packBurst){
   const r=require("./route-recovery-pilot.cjs").drive(C,d.id,def,state,"pack-aware");
   tryRoute({...r,name:"pack-aware"});
  }
  if(!answer.passed)tryDodge(def.route,answer);
  if(!answer.passed){
   const probe=require("./weapon-route-probe.cjs").factory(C,require("./route-probability.cjs").simulate);
   for(const [start,limit] of [[4,2],[0,4]]){
    const p=probe.probe(d.id,def,state,{start,limit,force:true,tacticalOnly:true,onCandidate:row=>tryRoute(row)});
    tacticalDrives+=p.rows.filter(r=>!r.name.includes("-compact-")).length;
    if(p.accepted){tacticalEarlyWins++;break;}
    for(const row of p.rows.filter(x=>x.proof.won).sort((a,b)=>b.proof.minHpPercent-a.proof.minHpPercent))if(tryRoute(row))break;
    if(answer.passed)break;
   }
  }
  const result={answer,route,source,nearMiss,...(answer.passed&&source!=="authored"?{hint:{key:hintKey,route:cp(route)}}:{})};
  rememberRoute(d,def,state,result);routeCache.set(key,result);return result;
 }
 function* replayPredecessor(id,def,state,route){
  const g=C.verificationStart(cp(state),id,{...def,route});
  let i=0,overlap=0;
  g.labNoFX=true;
  while(!g.result&&g.tick<(def.duration+45)*60){
   while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
   [,g.targetX,g.targetY]=route[i];
   C.step(g,C.TICK);
   if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12)))overlap++;
   if(g.tick%60===0)yield;
  }
  if(g.result!=="won"||(def.bossEncounter?!g.bossKilled:g.kills!==def.spawns.length||g.escaped)||overlap)return null;
  return {mode:"stage",node:cp(g.node),earned:g.earned,kills:g.kills,time:g.time,settled:false};
 }
 function buildStates(d,options={}){
  const coreOnly=options.coreOnly??!!options.shortestOnly,policyPlans=coverage.plans(C,d,{coreOnly}).filter(p=>!options.mandatoryOnly||p.policy==="save");
  const cacheKey=JSON.stringify([d.id,d.progression??{},!!options.priorOnly,!!options.shortestOnly,coreOnly,!!options.mandatoryOnly]);
  if(stateCache.has(cacheKey)){
   const cached=stateCache.get(cacheKey);
   if(options.onState&&!cached.errors.length)for(let i=0;i<cached.states.length;i++)if(options.onState(cached.states[i])===false)return {...cached,states:cached.states.slice(0,i+1),partial:true};
   return cached;
  }prepared++;
  const seed=d.progression?.mapSeed??42,known=new Map(),invalid=[];
  for(const raw of readDrafts()){if(!raw||raw.gridCols!==5||raw.id===d.id||(raw.progression?.mapSeed??42)!==seed)continue;try{const b=compile(raw);if(b.unsupported.length||raw.combatProfile!=="hybrid-v2")continue;known.set(raw.id,{draft:raw,definition:b.definition});}catch(e){invalid.push({id:raw.id,error:e.message});}}
  const paths=pathsFor(d,known,!!options.priorOnly),states=[],errors=[];
  if(!paths.reachable)return {paths,states,errors:[{reason:"GROWTH_PATH_UNPROVEN",missing:paths.missing}],invalid};
  const plans=(options.shortestOnly?[["shortest",paths.shortest]]:[["shortest",paths.shortest],["extended",paths.extended]]).filter((p,i,a)=>i===0||JSON.stringify(p[1])!==JSON.stringify(a[0][1]));

  let partial=false;
  // The shortest panel was already settled with identical economy inputs.
  // Retain all nine actual state/ledger rows; never reuse partial or failed
  // panels. Evaluate them against the full gate before extended acquisition.
  const shortest=options.mandatoryOnly||options.shortestOnly&&coreOnly?null:stateCache.get(JSON.stringify([d.id,d.progression??{},!!options.priorOnly,true,true,false]));
  let remaining=plans,reusedShortest=false;
  if(shortest&&!shortest.errors.length&&shortest.states.length===9&&JSON.stringify(shortest.paths.shortest)===JSON.stringify(paths.shortest)){
   reusedShortest=true;
   for(const state of shortest.states){
    states.push(state);shortestStateReuses++;
    if(options.onState&&options.onState(state)===false){partial=true;break;}
   }
  }
  if(partial)remaining=[];
  panel: for(const [mode,route] of remaining)for(const {policy,shopSeed,kind} of policyPlans){
   if(reusedShortest&&mode==="shortest"&&kind==="core")continue;
   const s=C.blank();s.seed=seed;s.labEconomy=C.validateEconomy(d.progression?.policy??C.economyPolicy);let r=shopSeed>>>0;const random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;},ledger=[];
   try{
    for(const id of route){const source=known.get(id);if(!source||!C.pathOpen(s,C.node(seed,...id.split("-").map(Number))))throw Error("unreachable predecessor "+id);
     const def=source.definition,k=id+"|"+C.fingerprint(def)+"|"+economy.key(economy.build(s))+"|"+C.fingerprint(s.labEconomy);
     let game=memo.get(k);
     if(!game){
      const selected=answerFor(source.draft,def,s),route=selected.route;
      const failure=(reason)=>{
       const measured=selected.nearMiss?.answer??selected.answer;
       const e=Error("predecessor replay failed "+id);
       e.growthFailure={reason,flags:measured.flags??[],witness:measured.witness??null,evidence:measured.damageEvidence??null,route:selected.nearMiss?.route??route,source:selected.nearMiss?.source??selected.source,build:economy.build(s),state:cp(s),result:measured.result,hp:measured.hp,kills:measured.kills};
       return e;
      };
      if(!selected.answer.passed)throw failure("ACTIVE_ANSWER_FAILED");
      // combatRhythm already ran the winning route with the exact acquired state,
      // checking overlap every tick as well as stuck enemies, HP and kills.
      // Its terminal snapshot replaces the redundant settlement-only replay.
      // Fallback remains for callers supplying only the legacy rhythm evidence.
      let proof;
      const terminal=selected.answer.settlement;
      if(terminal){
       if(terminal.mode!=="stage"||terminal.node?.id!==id||terminal.result!=="won"||terminal.settled!==false||
        !Number.isFinite(terminal.earned)||!Number.isFinite(terminal.time)||terminal.kills!==selected.answer.kills||
        (def.bossEncounter?!terminal.bossKilled:terminal.kills!==def.spawns.length||terminal.spawnIndex!==def.spawns.length||terminal.enemiesRemaining!==0||terminal.escaped))
        throw failure("GEOMETRY_OR_REPLAY_FAILED");
       const {mode,node,earned,kills,time,settled}=terminal;
       proof={mode,node,earned,kills,time,settled};settlementReuses++;
      }else{
       proof=require("../combat-slice.cjs").replay(["growth-predecessor",id,def,s,route],()=>replayPredecessor(id,def,s,route));
       if(!proof)throw failure("GEOMETRY_OR_REPLAY_FAILED");
       settlementReplays++;
      }
      game=proof;
      memo.set(k,game);
     }
     // finish() obtains the first-clear reward from stageData; expose only this candidate during settlement.
     const original=C.stageData[id],before=s.coins;C.stageData[id]=def;
     try{if(!C.finish(s,cp(game),true,random))throw Error("settlement failed "+id);}finally{if(original===undefined)delete C.stageData[id];else C.stageData[id]=original;}
     const earned=s.coins-before,offers=s.shop.offers.slice(),discount=cp(s.discount),purchases=purchase(s,policy);ledger.push({id,earned,killCoins:game.earned,clearCoins:earned-game.earned-(s.shop.slot?.coins??0),slot:cp(s.shop.slot??null),offers,discount,purchases,remaining:s.coins,build:economy.build(s)});s.shop=null;s.discount=null;
    }
    if(!C.pathOpen(s,C.node(seed,...d.id.split("-").map(Number))))throw Error("target not unlocked");
    states.push({mode,policy,shopSeed,route:route.slice(),build:economy.build(s),coins:s.coins,ledger,state:s});
   }catch(e){if(e.message==="yield combat slice")throw e;errors.push({mode,policy,shopSeed,reason:"GROWTH_PATH_REPLAY_FAILED",predecessor:/predecessor replay failed ([0-9]+-[0-4])/.exec(e.message)?.[1]??null,error:e.message,ledger,...(e.growthFailure?{failure:e.growthFailure}:{})});if(options.fast){partial=true;break panel;}continue;}
   // Every attained state must pass. Replaying it immediately prevents an
   // unequivocal failure from paying for unrelated later acquisition paths.
   // Never store a truncated panel as a reusable complete state collection.
   if(options.onState&&options.onState(states.at(-1))===false){partial=true;break panel;}
  }
  const result={paths,states,errors,invalid,...(partial?{partial:true}:{})};if(!partial)stateCache.set(cacheKey,result);return result;
 }
 function audit(d,definition,options={}){
  // Fast production may reject a target before building unrelated extended
  // predecessor chains. Every ordinary shortest-path gate must pass anyway;
  // the extended panel cannot repair a shortest active, geometry, or balance
  // failure. Successful shortest evidence is NOT returned as a full pass.
  // The full build panel/target evidence is still evaluated below, with the
  // existing exact route/settlement/target memo retained across both phases.
  if(options.fast&&!options.shortestOnly){
   const early=audit(d,definition,{...options,shortestOnly:true,coreOnly:true});
   if(!early.passed){shortestRejects++;return {...early,partial:true,scope:"shortest path rejected before extended panel; not full growth certification"};}
  }
  const cache=new Map(),rows=[],flags=[];
  function evaluate({state,...proof}){const k=economy.key(proof.build)+"|"+C.fingerprint(state.labEconomy);
   if(!cache.has(k)){const exact=JSON.stringify([d,definition,state]);const idle=exactMemo("idle:"+exact,()=>runIdle(d,definition,state,{allowCleanClear:true}));
    // Even a clean idle win needs a real active clear; a geometry or escape
    // defect is never an acceptable movement exception.
    const cleanNonDeath=!idle.passed&&["IDLE_CLEAR","IDLE_SURVIVED"].includes(idle.reason)&&!idle.stuck&&!idle.overlap&&!idle.escaped;
    const selected=options.fast&&!idle.passed&&!cleanNonDeath?null:exactMemo("answer:"+exact,()=>answerFor(d,definition,state));
    rememberRoute(d,definition,state,selected);cache.set(k,{idle,answer:selected?.answer??null,selected,cleanNonDeath});}
   const {idle,answer,selected,cleanNonDeath}=cache.get(k);
   const tier=growthTier(proof),hasTimeout=idle.reason==="IDLE_SURVIVED"||idle.rows?.some(r=>r.reason==="IDLE_SURVIVED");
   const movementException=cleanNonDeath&&(tier.tier!=="ordinary"||!hasTimeout);
   if(!idle.passed&&!movementException)flags.push(idle.stuck||idle.overlap||idle.reason==="MONSTER_STUCK"||idle.reason==="MONSTER_OVERLAP"?"GROWTH_MONSTER_STUCK":"GROWTH_IDLE_NOT_DEAD");
   if(answer&&!answer.passed)flags.push("GROWTH_ANSWER_FAIL");
   // A saving/minimum ordinary movement exception cannot be offset by any
   // later build. Still retain the independently checked active answer.
   if(options.fast&&tier.tier==="ordinary"&&proof.policy==="save"&&movementException)flags.push("UPGRADED_IDLE_CLEAR");
   rows.push({...proof,...tier,buildKey:k,idle,answer,movementException,...(options.captureStates?{state:cp(state)}:{}),...(answer&&!answer.passed?{failure:{reason:"ACTIVE_ANSWER_FAILED",flags:(selected?.nearMiss?.answer??answer).flags??[],witness:(selected?.nearMiss?.answer??answer).witness??null,evidence:(selected?.nearMiss?.answer??answer).damageEvidence??null,route:selected?.nearMiss?.route??selected?.route,source:selected?.nearMiss?.source??selected?.source,build:proof.build,state:cp(state)}}:{}),route:selected?.route??null,routeSource:selected?.source??null,passed:(idle.passed||movementException)&&!!answer?.passed});
   return !(options.fast&&flags.length);
  }
  // Only the reachable saving path is a mandatory AI clear. Other weapon
  // purchases remain available through buildStates for diagnostic sampling;
  // failure of one scripted build does not prove a human cannot clear it.
  const pack=buildStates(d,options.fast?{...options,mandatoryOnly:true,onState:evaluate}:{...options,mandatoryOnly:true});
  flags.push(...pack.errors.map(x=>x.reason));
  const coreOnly=options.coreOnly??!!options.shortestOnly,expectedModes=options.shortestOnly||JSON.stringify(pack.paths.shortest)===JSON.stringify(pack.paths.extended)?["shortest"]:["shortest","extended"];
  const result=(partial=false)=>({passed:flags.length===0,flags:[...new Set(flags)],paths:pack.paths,errors:pack.errors,invalid:pack.invalid,rows,uniqueBuilds:cache.size,partial,balance:{...movementBalance(rows),mandatoryPolicy:"save",...(C.weapons?.length?{coverage:{scope:"other weapon builds are diagnostic, not mandatory AI clears",...coverage.describe(C,d,rows,{coreOnly,expectedModes})}}:{})},scope:options.shortestOnly?"reachable saving policy on the shortest first-clear path; early design gate only":"reachable saving policy on connected first-clear paths; other weapon builds are diagnostic and not mandatory AI clears"});
  if(options.fast&&(flags.length||pack.partial))return result(true);
  if(!options.fast)for(const state of pack.states)evaluate(state);
  const balance=movementBalance(rows);
  if(!balance.ordinaryBuilds)flags.push("GROWTH_COVERAGE_INCOMPLETE");
  else if(!balance.passed)flags.push("UPGRADED_IDLE_CLEAR");
  return result();
 }
 return {buildStates,audit,answerFor,repairWitness,weaponSensitivity,stats:()=>({prepared,predecessorReplays:memo.size,cachedTargets:stateCache.size,settlementReuses,settlementReplays,shortestRejects,hintAttempts,hintWins,authoredAttempts,tacticalDrives,tacticalEarlyWins,peerAttempts,peerWins,dodgeAttempts,dodgeWins,shortestStateReuses})};
}
module.exports={factory,growthTier,movementBalance,BALANCE_REVISION,coverage};
