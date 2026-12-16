"use strict";
const assert=require("node:assert/strict"),A=require("./adaptive-balance.cjs");
const seed={"draft":{"waves":[],"turrets":[{"damage":20,"hp":400}]},"timeline":{"profiles":{"barrage":{"rest":90,"layers":[{"count":5,"damage":1}]}}}},snapshot=JSON.stringify(seed),ev=d=>{const dmg=d.draft.turrets[0].damage*d.timeline.profiles.barrage.layers[0].damage,win=dmg<=14?2:0;return {best:{result:win?"won":"lost",hp:win?100:0,maxHp:200,kills:win?50:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:win?"won":"lost",hp:win?100:0,kills:win?50:12,scheduled:50,hitSources:{turret:5}},{policy:"idle",result:"lost",hp:0}],winCount:win,easiest:win?.5:null,score:win?1000000:0,qualifies:!!win};};
const x=A.refine({seed,evaluate:ev,featureActive:()=>true,budget:5});assert.equal(x.stop,"QUALITY_GATES_MET");assert.ok(x.history.length>=2);assert.equal(JSON.stringify(seed),snapshot);assert.equal(x.history[0].qualityReasons.includes("NO_CLEAR"),true);assert.ok(x.history[1].changes.length);const y=A.refine({seed,evaluate:ev,featureActive:()=>true,budget:5});assert.deepEqual(x,y);const z=A.refine({seed,evaluate:ev,featureActive:()=>false,budget:1});assert.equal(z.stop,"BUDGET_OR_SEARCH_EXHAUSTED");assert.ok(z.winner.record.qualityReasons.length);console.log("Adaptive feedback unit passed: deterministic, measured failures drive parameter changes, bounded, original untouched.");

const stalled=d=>({...ev(d),winCount:0,easiest:null,score:0,best:{result:"lost",hp:0,maxHp:200,kills:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:"lost",hp:0,kills:12,scheduled:50,hitSources:{turret:5}},{policy:"idle",result:"lost",hp:0}]});
const fair=A.refine({seed,evaluate:stalled,featureActive:()=>true,budget:12,alternate:i=>({...JSON.parse(snapshot),draft:{...JSON.parse(snapshot).draft,turrets:[{damage:20,hp:400+i*50}]}})});
assert.equal(fair.stop,"BUDGET_OR_SEARCH_EXHAUSTED");assert.ok(fair.history.some(r=>r.action==="alternate"),"independent layout must get a reserved attempt");
assert.ok(fair.history.some(r=>r.parent===0&&r.action==="scale:turretHP"),"durability must be independently explored");
assert.ok(fair.history.filter(r=>r.parent===0).length>=3,"siblings must not starve");
assert.equal(JSON.stringify(seed),snapshot);
console.log("Adaptive search fairness regression passed.");

const barrageSeed={draft:{duration:36,waves:[{tick:700,screenPattern:false,entries:[[700,-16,200],[712,-16,200],[724,-16,200]]}],turrets:[{damage:20,hp:400,cooldown:2.3,startTick:90,endTick:1800},{damage:20,hp:400,cooldown:2.3,startTick:180,endTick:1800}]},timeline:{profiles:{barrage:{rest:90,layers:[{count:5,damage:1}]}}}};
const barrageSnapshot=JSON.stringify(barrageSeed),bad=stalled(barrageSeed);bad.runs[0].damageWindows=[{tick:700,loss:100,alive:15,bullets:25}];
const bp=A.propose({design:barrageSeed,evaluation:bad},["NO_CLEAR"],0),split=bp.find(x=>x.action==="split-threat-window"),spread=bp.find(x=>x.action==="spread-pursuit-wave");
assert.ok(split&&spread);const rebuild=bp.find(x=>x.action==="rebuild-barrage-composition");assert.ok(rebuild);assert.equal(rebuild.design.timeline.profiles.barrage.layers[0].count,5);assert.equal(rebuild.design.draft.waves.length,barrageSeed.draft.waves.length);assert.ok(split.design.draft.turrets[1].startTick>barrageSeed.draft.turrets[1].startTick);assert.equal(split.design.timeline.profiles.barrage.layers[0].count,5);assert.equal(spread.design.draft.waves[0].entries.length,3);assert.equal(JSON.stringify(barrageSeed),barrageSnapshot);
const formSeed={draft:{waves:[{screenPattern:true,motion:"stationary",hpMultiplier:5}],turrets:[]},timeline:{profiles:{formation:{cycles:2,holdTicks:60,maxDiveY:475}}}},formSnapshot=JSON.stringify(formSeed);
const fe={...bad,idle:{result:"timeout",hp:51,remainingEnemies:[{type:"walker",phase:"hold"},{type:"tank",phase:null}]},runs:[...bad.runs.filter(r=>r.policy!=="idle"),{policy:"idle",result:"timeout",hp:51}]};
const fp=A.propose({design:formSeed,evaluation:fe},["NO_CLEAR","IDLE_TIMEOUT"],0);
assert.ok(fp.some(x=>x.action==="release-stalled-formation"));const terminal=A.propose({design:formSeed,evaluation:{...fe,idle:{...fe.idle,hp:160}}},["IDLE_TIMEOUT"],0).find(x=>x.action==="rebuild-terminal-pattern");assert.ok(terminal);assert.equal(terminal.design.timeline.profiles.bossDesign.tankHP,5);const expose=fp.find(x=>x.action==="expose-terminal-large");assert.ok(expose);assert.equal(expose.design.draft.waves[0].hpMultiplier,5);assert.equal(JSON.stringify(formSeed),formSnapshot);
console.log("Measured structural repair regression passed; original and defining pattern preserved.");

const fragile={...bad,best:{...bad.best,result:"won",hp:9.27,maxHp:200,damageWindows:[{tick:601,loss:68.47}]},idle:{result:"lost",hp:0},winCount:2,easiest:.04635};
const near=A.propose({design:barrageSeed,evaluation:fragile},["FRAGILE_CLEAR"],0).filter(x=>x.action.startsWith("repair-fragile-"));
assert.equal(near.length,3);for(const x of near){assert.deepEqual(x.design.draft.waves,barrageSeed.draft.waves);assert.equal(x.design.draft.turrets.length,barrageSeed.draft.turrets.length);assert.equal(x.design.timeline.profiles.barrage.layers[0].count,barrageSeed.timeline.profiles.barrage.layers[0].count);assert.ok(x.design.draft.turrets[0].damage<barrageSeed.draft.turrets[0].damage);}
assert.ok(A.diagnose({...fragile,featureOK:true},2).includes("FRAGILE_CLEAR"));
console.log("Fragile clear local repair preserves layout, enemy count and projectile patterns.");

const blastSeed={draft:{duration:32,waves:[{screenPattern:true,motion:"stationary",hpMultiplier:5,cooldown:3,damageFactor:.7}],turrets:[]},timeline:{profiles:{objectDesign:{radius:125,damage:115}}}};
const bp2=A.propose({design:blastSeed,evaluation:{...fe,idle:{...fe.idle,hp:120}}},["IDLE_TIMEOUT"],0);
assert.ok(bp2.some(x=>x.action==="rebuild-terminal-pattern"),"blast terminal repair must not require formation");
assert.ok(bp2.some(x=>x.action==="terminal-aimed-pressure"));
const stalledBlast=d=>({...fe,winCount:2,easiest:.5,score:1000,best:{...fe.best,result:"won",hp:100,maxHp:200},idle:{...fe.idle,hp:120}});
const plateau=A.refine({seed:blastSeed,evaluate:stalledBlast,featureActive:()=>true,budget:10,alternate:i=>({...JSON.parse(JSON.stringify(blastSeed)),draft:{...blastSeed.draft,duration:32+i}})});
assert.ok(plateau.history.some(x=>x.action==="rebuild-terminal-pattern"||x.action==="terminal-aimed-pressure"),"structural repair must be evaluated");
console.log("Idle survivor repair and plateau strategy regression passed.");

const diagnosis=A.cause({...fe,idle:{...fe.idle,remainingEnemies:[{type:"tank"}]}},["FRAGILE_CLEAR","IDLE_TIMEOUT"]);assert.equal(diagnosis.kind,"IDLE_LARGE_REMAINS");assert.equal(diagnosis.flag,"IDLE_TIMEOUT");
const direct=A.refine({seed:blastSeed,evaluate:d=>{const changed=d.draft.waves[0].attack==="aimed";return {...stalledBlast(d),idle:{...fe.idle,result:changed?"lost":"timeout",hp:changed?0:120,remainingEnemies:changed?[]:[{type:"tank"}]}};},featureActive:()=>true,budget:4});
assert.equal(direct.history[1].action,"terminal-aimed-pressure");assert.equal(direct.history[1].repairOutcome.improved,true);assert.equal(direct.stop,"QUALITY_GATES_MET");
console.log("Cause-driven immediate next-trial repair regression passed.");

const exact={...fe,idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:"lost",hp:0,failureEvidence:{damageByCause:{"formation-contact":{amount:90,count:9,examples:[{tick:400}]},"large-projectile":{amount:5,count:1}},blocks:[]}}]};
const exactCause=A.cause(exact,["NO_CLEAR"]);assert.equal(exactCause.source,"formation-contact");assert.equal(exactCause.actions[0],"fix-formation-contact");assert.ok(A.propose({design:formSeed,evaluation:exact},["NO_CLEAR"],0).some(x=>x.action==="fix-formation-contact"));
console.log("Damage-source specific repair test passed.");

const shotSeed={draft:{duration:30,waves:[],turrets:[{damage:20,hp:400}]},timeline:{profiles:{formation:{bulletDamageFactor:.9,bulletCount:3,maxAttackers:2,attackIntervalTicks:24,warningTicks:40,bulletSpeed:115}}}};
const shotEv=d=>{const p=d.timeline.profiles.formation,win=p.bulletCount===2;const amount=p.bulletDamageFactor<.9?90:100;return {best:{result:win?"won":"lost",hp:win?100:0,maxHp:200,kills:win?50:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:win?"won":"lost",hp:win?100:0,maxHp:200,failureEvidence:{damageByCause:{"formation-projectile":{amount,count:10,examples:[{tick:400}]}},blocks:[]},kills:win?50:12,scheduled:50}],winCount:win?2:0,easiest:win?.5:null,score:win?1000000:0};};
const shotCause=A.cause(shotEv(shotSeed),["NO_CLEAR"]);assert.equal(A.relevant(shotCause,"scale:large"),false);assert.equal(A.relevant(shotCause,"scale:turret"),false);assert.equal(A.relevant(shotCause,"meta:formation-shot-density"),true);
const shotSearch=A.refine({seed:shotSeed,evaluate:shotEv,featureActive:()=>true,budget:8});assert.equal(shotSearch.stop,"QUALITY_GATES_MET");assert.ok(shotSearch.history.slice(1).every(r=>A.relevant(shotCause,r.action)));assert.ok(shotSearch.history.some(r=>r.action==="formation-shot-density"||r.action==="formation-shot-overlap"));assert.ok(shotSearch.history.some(r=>r.repairOutcome?.sourceDamage?.routes===1));assert.equal(shotSearch.winner.design.draft.turrets[0].damage,20);
console.log("Strict causal dispatch, separate formation repairs, and paired damage regression passed.");

const nearRoute={policy:"near",result:"lost",hp:0,maxHp:200,kills:48,scheduled:50,ticks:1000,failureEvidence:{damageByCause:{"formation-projectile":{amount:90,count:4,examples:[{tick:800,amount:25}]}},blocks:[]}},badRoute={policy:"bad",result:"lost",hp:0,maxHp:200,kills:2,scheduled:50,ticks:300,failureEvidence:{damageByCause:{"large-projectile":{amount:110,count:3}},blocks:[]}};
const ranked=A.measuredCause({...shotEv(shotSeed),runs:[nearRoute,badRoute]},["NO_CLEAR"]);assert.equal(ranked.category,"formation-projectile");
const premature=A.pairedDamage({...shotEv(shotSeed),runs:[nearRoute]},{...shotEv(shotSeed),runs:[{...nearRoute,ticks:300,kills:5,failureEvidence:{damageByCause:{"formation-projectile":{amount:10,count:1}}}}]},"formation-projectile");assert.equal(premature.shorterFailures,1);assert.equal(premature.after,10);
console.log("Near-clear diagnostic priority and premature-death false improvement regression passed.");

const failClear=shotEv(shotSeed),partialClear={...failClear,best:{...failClear.best,result:"won",hp:35,kills:50},winCount:1,easiest:.175,featureOK:true};
failClear.featureOK=true;
const progress=A.transition(failClear,partialClear,["NO_CLEAR"],["FRAGILE_CLEAR"],2,A.cause(failClear,["NO_CLEAR"]));assert.equal(progress.improved,true);assert.deepEqual(progress.newFailures,[]);
const regressed=A.transition({...partialClear,idle:{result:"lost",hp:0}}, {...partialClear,best:{...partialClear.best,hp:75},idle:{result:"timeout",hp:20,maxHp:200}},["FRAGILE_CLEAR"],["FRAGILE_CLEAR","IDLE_TIMEOUT"],2,A.cause(partialClear,["FRAGILE_CLEAR"]));assert.equal(regressed.improved,false);assert.ok(regressed.regressions.some(r=>r.gate==="IDLE"));
const origin={draft:{waves:[{damage:10,period:2}]},timeline:{profiles:{formation:{bulletCount:3,bulletSpeed:115}}}},left=JSON.parse(JSON.stringify(origin)),right=JSON.parse(JSON.stringify(origin));left.timeline.profiles.formation.bulletCount=2;right.timeline.profiles.formation.bulletSpeed=90;
const merged=A.combineDisjoint(origin,left,right);assert.equal(merged.timeline.profiles.formation.bulletCount,2);assert.equal(merged.timeline.profiles.formation.bulletSpeed,90);assert.equal(origin.timeline.profiles.formation.bulletCount,3);right.timeline.profiles.formation.bulletCount=1;assert.equal(A.combineDisjoint(origin,left,right),null);
console.log("Gate-equivalent progress, regression guards, and disjoint verified repair merging passed.");

// A newly authored recipe may get one normal trial before older failed frontier
// designs; other recipes still resume the learned frontier first.
const learnedFirst=JSON.parse(snapshot);learnedFirst.draft.turrets[0].damage=9;
const newControl=JSON.parse(snapshot);newControl.draft.turrets[0].damage=12;
const orderOpts={seed:newControl,evaluate:ev,featureActive:()=>true,budget:2,memory:{seeds:()=>[learnedFirst],learn(){},preference:()=>0}};
assert.equal(A.refine(orderOpts).history[0].action,"resume");
const authoredFirst=A.refine({...orderOpts,seedFirst:true});
assert.equal(authoredFirst.history[0].action,"control");
assert.equal(authoredFirst.stop,"QUALITY_GATES_MET");
assert.equal(authoredFirst.attempted,1);
const fallback=A.refine({...orderOpts,seed:seed,seedFirst:true});
assert.equal(fallback.history[0].action,"control");
assert.equal(fallback.history[0].qualityReasons.includes("NO_CLEAR"),true);
assert.equal(fallback.history[1].action,"resume");
assert.equal(fallback.stop,"QUALITY_GATES_MET");
console.log("New representative control gets one measured trial; failing designs still resume prior learning.");
