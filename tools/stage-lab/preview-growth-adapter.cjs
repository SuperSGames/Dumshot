"use strict";
// Regional growth uses real map adjacency, real predecessor clears and real shop transactions.
// Candidate definitions are read-only evidence, never installed as certified stages.
const cp=x=>JSON.parse(JSON.stringify(x));
const policies=["save","weapon","shotgun","rifle","split","skill","mixed"];
const exactCombatMemo=new Map();
function exactMemo(key,calculate){if(exactCombatMemo.has(key))return cp(exactCombatMemo.get(key));const v=calculate();exactCombatMemo.set(key,cp(v));if(exactCombatMemo.size>128)exactCombatMemo.delete(exactCombatMemo.keys().next().value);return v;}
function factory(C,economy,compile,runIdle,runNormal,readDrafts,{replayPredecessor=null,probeDraftRoutes=true,isSelectable=null,extraPolicies=[],extraPurchase=null,extraShopRng=null,policySubset=null}={}){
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
 function purchase(s,policy,step){
  const bought=[];
  function buy(kind,id,side){const before=s.coins;const ok=kind==="skill"?C.buySkill(s,id):C.buyWeapon(s,side,id,true);if(ok)bought.push({kind,id,...(kind==="weapon"?{side,level:s.hands[side].owned[id]}:{level:s.skills[id]}),price:before-s.coins});return ok;}
  if(extraPolicies.includes(policy)){
   extraPurchase({s,policy,step,buy});
   return bought;
  }
  if(policy==="mixed"||policy==="skill"){
   const offers=(s.shop?.offers??[]).slice().sort((a,b)=>["power","rapid","multi","speed","armor","health","regen","crit"].indexOf(a)-["power","rapid","multi","speed","armor","health","regen","crit"].indexOf(b));
   for(const id of offers){if(C.skillPrice(s,id)<=s.coins&&buy("skill",id)&&policy==="mixed")break;}
  }
  if(["weapon","shotgun","rifle","split","mixed"].includes(policy)){
   for(let n=0;n<40;n++){const choices=[0,1].map(side=>({side,id:policy==="shotgun"?"shotgun":policy==="rifle"?"rifle":policy==="split"||policy==="mixed"?(side===0?"shotgun":"rifle"):s.hands[side].equipped})).filter(q=>(s.hands[q.side].owned[q.id]??0)<s.labEconomy.weaponLevelCap&&C.weaponPrice(s,q.side,q.id)<=s.coins).sort((a,b)=>C.weaponPrice(s,a.side,a.id)-C.weaponPrice(s,b.side,b.id)||a.side-b.side);if(!choices.length||!buy("weapon",choices[0].id,choices[0].side)||policy==="mixed")break;}
  }return bought;
 }
 const stateCache=new Map(),memo=new Map(),routeCache=new Map();let prepared=0;
 // The authored path is a baseline, not a mandatory input for every weapon build.
 function answerFor(d,def,state){
  const key=[d.id,C.fingerprint(def),economy.key(economy.build(state)),C.fingerprint(state.labEconomy??C.economyPolicy)].join("|");
  if(routeCache.has(key))return routeCache.get(key);
  let route=def.route,answer=runNormal({...d,route},def,state,{growth:true});
  if(!answer.passed&&probeDraftRoutes){
   const probe=require("./weapon-route-probe.cjs").factory(C,require("./route-probability.cjs").simulate).probe(d.id,def,state,{limit:def.duration>=35?6:4,force:true});
   for(const row of probe.rows.filter(x=>x.proof.won&&x.route.length>=2&&x.route.length<=40).sort((a,b)=>b.proof.minHpPercent-a.proof.minHpPercent)){
    const checked=runNormal({...d,route:row.route},{...def,route:row.route},state,{growth:true});
    if(checked.passed){route=row.route;answer=checked;break;}
   }
  }
  const result={answer,route,source:route===def.route?"authored":"weapon-aware"};
  routeCache.set(key,result);return result;
 }
 function buildStates(d,options={}){
  const cacheKey=JSON.stringify([d.id,d.progression??{},!!options.priorOnly,!!options.shortestOnly]);if(stateCache.has(cacheKey))return stateCache.get(cacheKey);prepared++;
  const seed=d.progression?.mapSeed??42,known=new Map(),invalid=[];
  for(const raw of readDrafts()){if(!raw||raw.gridCols!==5||raw.id===d.id||(raw.progression?.mapSeed??42)!==seed)continue;try{const b=compile(raw);if(b.unsupported.length||raw.combatProfile!=="hybrid-v2")continue;known.set(raw.id,{draft:raw,definition:b.definition});}catch(e){invalid.push({id:raw.id,error:e.message});}}
  const paths=pathsFor(d,known,!!options.priorOnly),states=[],errors=[];
  if(!paths.reachable)return {paths,states,errors:[{reason:"GROWTH_PATH_UNPROVEN",missing:paths.missing}],invalid};
  const plans=(options.shortestOnly?[["shortest",paths.shortest]]:[["shortest",paths.shortest],["extended",paths.extended]]).filter((p,i,a)=>i===0||JSON.stringify(p[1])!==JSON.stringify(a[0][1]));

  for(const [mode,route] of plans)for(const policy of [...policies,...extraPolicies].filter(p=>!policySubset||policySubset.includes(p)))for(const shopSeed of (policy==="skill"||policy==="mixed"?[42,97]:[42])){
   const s=C.blank();s.seed=seed;s.labEconomy=C.validateEconomy(d.progression?.policy??C.economyPolicy);let r=shopSeed>>>0;const random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;},ledger=[];
   try{
    for(const [step,id] of route.entries()){const source=known.get(id);if(!source||!(isSelectable??C.pathOpen)(s,C.node(seed,...id.split("-").map(Number))))throw Error("unreachable predecessor "+id);
     const def=source.definition,k=id+"|"+C.fingerprint(def)+"|"+economy.key(economy.build(s))+"|"+C.fingerprint(s.labEconomy);
     let game=memo.get(k);if(!game&&replayPredecessor){game=replayPredecessor(cp(s),id,def);if(game?.result!=="won")throw Error("predecessor replay failed "+id);memo.set(k,game);}
     if(!game){const selected=answerFor(source.draft,def,s);const route=selected.route;const g=C.verificationStart(cp(s),id,{...def,route});let i=0,overlap=0;
      while(!g.result&&g.tick<(def.duration+45)*60){while(i+1<route.length&&route[i+1][0]<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];C.step(g,C.TICK);if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12)))overlap++;}
      if(g.result!=="won"||(def.bossEncounter?!g.bossKilled:g.kills!==def.spawns.length||g.escaped)||overlap)throw Error("predecessor replay failed "+id);game={mode:"stage",node:cp(g.node),earned:g.earned,kills:g.kills,time:g.time,settled:false};memo.set(k,game);
     }
     // finish() obtains the first-clear reward from stageData; expose only this candidate during settlement.
     const original=C.stageData[id],before=s.coins;C.stageData[id]=def;
     try{if(!C.finish(s,cp(game),true,extraPolicies.includes(policy)?extraShopRng(s,policy,step):random))throw Error("settlement failed "+id);}finally{if(original===undefined)delete C.stageData[id];else C.stageData[id]=original;}
     const earned=s.coins-before,offers=s.shop.offers.slice(),discount=cp(s.discount),purchases=purchase(s,policy,step);ledger.push({id,earned,killCoins:game.earned,clearCoins:earned-game.earned-(s.shop.slot?.coins??0),slot:cp(s.shop.slot??null),offers,discount,purchases,remaining:s.coins,build:economy.build(s)});s.shop=null;s.discount=null;
    }
    if(!C.pathOpen(s,C.node(seed,...d.id.split("-").map(Number))))throw Error("target not unlocked");
    states.push({mode,policy,shopSeed,route:route.slice(),build:economy.build(s),coins:s.coins,ledger,state:s});
   }catch(e){errors.push({mode,policy,shopSeed,reason:"GROWTH_PATH_REPLAY_FAILED",predecessor:/predecessor replay failed ([0-9]+-[0-4])/.exec(e.message)?.[1]??null,error:e.message,ledger});}
  }
  const result={paths,states,errors,invalid};stateCache.set(cacheKey,result);return result;
 }
 function audit(d,definition,options={}){
  const pack=buildStates(d,options),cache=new Map(),rows=[],flags=pack.errors.map(x=>x.reason);if(options.fast&&flags.length)return {passed:false,flags:[...new Set(flags)],paths:pack.paths,errors:pack.errors,rows,uniqueBuilds:0,partial:true};
  for(const {state,...proof} of pack.states){const k=economy.key(proof.build)+"|"+C.fingerprint(state.labEconomy);
   if(!cache.has(k)){const exact=JSON.stringify([d,definition,state]);const idle=exactMemo("idle:"+exact,()=>runIdle(d,definition,state)),selected=options.fast&&!idle.passed?null:exactMemo("answer:"+exact,()=>answerFor(d,definition,state));cache.set(k,{idle,answer:selected?.answer??null,selected});}
   const {idle,answer,selected}=cache.get(k);if(!idle.passed)flags.push(idle.reason==="IDLE_CLEAR"?"UPGRADED_IDLE_CLEAR":idle.reason==="MONSTER_STUCK"?"GROWTH_MONSTER_STUCK":"GROWTH_IDLE_NOT_DEAD");if(answer&&!answer.passed)flags.push("GROWTH_ANSWER_FAIL");
   rows.push({...proof,idle,answer,route: selected?.route??null,routeSource:selected?.source??null,passed:idle.passed&&!!answer?.passed});if(options.fast&&flags.length)return {passed:false,flags:[...new Set(flags)],paths:pack.paths,errors:pack.errors,rows,uniqueBuilds:cache.size,partial:true};
  }
  if(!rows.length)flags.push("GROWTH_PATH_UNPROVEN");
  return {passed:flags.length===0,flags:[...new Set(flags)],paths:pack.paths,errors:pack.errors,invalid:pack.invalid,uniqueBuilds:cache.size,rows,scope:options.shortestOnly?"actual shortest reachable clear path, 7 purchase strategies and sampled skill slots; early design gate only":"actual connected first-clear paths: shortest and all currently available connected candidate stages, 7 purchase strategies, 2 skill shop seeds; unbounded farming excluded"};
 }
 return {buildStates,audit,answerFor,stats:()=>({prepared,predecessorReplays:memo.size,cachedTargets:stateCache.size})};
}
module.exports={factory};
