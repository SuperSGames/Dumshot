"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),{dispatch}=require("./server.cjs"),TL=require("./research-timeline.cjs"),FUN=require("./research-fun.cjs"),SD=require("./research-stage-diversity.cjs");
const d=dispatch("editorseed",{}),snapshot=JSON.stringify(d),prep=L.playtestPrepare(d),C=TL.engine(),R=require("./research-v3.cjs").factory(C);
const coreKeys=["result","hp","maxHp","ticks","kills","escaped","scheduled","spawned","travel","peakBullets","peakAlive","killEvents","rows"];
const plain=L.researchAudit(d,{}).baseline,neutral=L.researchAudit(d,{timeline:{}});for(const k of coreKeys)assert.deepEqual(neutral.variant[k],plain[k],"empty timeline changed "+k);assert.equal(neutral.variant.funMetrics.ticks,plain.ticks);assert.equal(JSON.stringify(d),snapshot);
assert.throws(()=>L.researchAudit(d,{timeline:{},movement:{type:"all"}}),/하나만/);
const turret=(id,col)=>({id,kind:"gun_turret",fire:"aimed",col,row:-7,hp:5000,angle:90,rotation:360,aimMode:"fixed",range:650,windup:.25,cooldown:.3,count:1,speed:100,spread:0,damage:5,startTick:1,endTick:1200});
const fixture={...prep.definition,duration:20,bossEncounter:true,survival:false,design:{combatProfile:"hybrid-v2"},spawns:[[1,"boss",207,84],[2,"walker",135,-16],[8,"walker",200,-16],[15,"runner",350,-16]],obstacles:[[1,-4,1,1,"barrel"],[2,-4,1,1,"barrel"],[0,-7,1,1,"turret_base"],[4,-7,1,1,"turret_base"]],turrets:[turret("barrage-turret",0),turret("cue-turret",4)]};
const cfg={spawns:[{id:"s3",tick:16}],cues:[{source:"t1",tick:50,windup:20,shape:"fan",count:3}],analysis:{windowTicks:60},profiles:{
 movement:{type:"runner",speedFactor:.8},
 formation:{type:"walker",members:2,maxGroups:1,layout:"line",centerY:95,gapX:64,swayAmplitude:0,entryCurve:"straight",entrySpeed:240,holdTicks:6,attackIntervalTicks:8,maxAttackers:1,warningTicks:15,diveCurve:"straight",diveTarget:"fixed",maxDiveY:220,diveSpeed:300,returnSpeed:280,holdSpeed:240,rejoinTicks:6,cycles:1,attackMode:"aimed",legTimeoutTicks:300},
 bossDesign:{type:"boss",soloEnabled:false,phases:[{hpPercent:100,minTicks:0,pauseTicks:0,reinforceCount:1,reinforceDelay:3,reinforceSpacing:2,attacks:[{pattern:"aimed",windup:15,cooldown:18}]}]},
 barrage:{source:"turret",occurrence:1,cycles:1,windup:15,layers:[{shape:"fan",count:3,stagger:4,trajectory:"curve",turnRate:45}]},
 objectDesign:{trigger:"player-shot",chainRadius:100,chainDelay:12,fuseTicks:0},
 weaponDesign:{left:{damageFactor:.1,pierce:2},right:{enabled:false}},feelDesign:{general:{visual:true,audio:false}}}};
const fixtureJSON=JSON.stringify(fixture),cfgJSON=JSON.stringify(cfg);
const e=TL.prepare(fixture,cfg);assert.equal(Object.keys(e.compiled).length,7);assert.equal(JSON.stringify(fixture),fixtureJSON);assert.equal(JSON.stringify(cfg),cfgJSON);
assert.deepEqual(TL.prepare(fixture,JSON.parse(JSON.stringify(e.normalized))).definition,e.definition);
assert.throws(()=>TL.prepare(fixture,{...cfg,profiles:{...cfg.profiles,barrage:{source:"boss"}}}),/same boss/);
assert.throws(()=>TL.prepare(fixture,{...cfg,profiles:{...cfg.profiles,objectDesign:{coopMode:"sync"}}}),/cooperation conflicts/);
assert.throws(()=>TL.prepare(fixture,{...cfg,cues:[{source:"t0",tick:50,windup:20}]}),/explicit cue conflicts/);
assert.throws(()=>TL.prepare(fixture,{...cfg,spawns:[{id:"s1",x:140}],profiles:{...cfg.profiles,formation:{...cfg.profiles.formation,entrySide:"left"}}}),/formation overrides/);
function run(){const exp=TL.prepare(fixture,cfg),hooks=FUN.hooks(exp.normalized.analysis,TL.hooks(exp)),g=C.verificationStart(hooks.prepareState(prep.state),d.id,exp.definition);g.trace=[];hooks.start(g);g.hp=g.maxHp=10000;g.pet.mode="rest";g.pet.rest=999;g.hands[0].fire=999;
 // A controlled fixture exercises every subsystem without requiring a lucky route.
 for(let i=0;i<420&&!g.result;i++){if(i===2){const o=g.obstacles.find(o=>o.kind==="barrel"),r=C.obstacleRect(g,o);g.shots.push({x:r.x+r.w/2,y:r.y+r.h+5,vx:0,vy:-600,damage:100,life:1});}if(i===90)g.hands[0].fire=0;hooks.before(g);C.step(g,C.TICK);hooks.after(g);for(const z of [...g.enemies,...g.shots,...g.hostile])assert.ok(Number.isFinite(z.x)&&Number.isFinite(z.y),"nonfinite actor coordinate");assert.ok(Number.isFinite(g.hp));}
 hooks.finish(g);const metrics={movement:g.labMovementMetrics,formation:g.labFormationMetrics,boss:g.labBossMetrics,barrage:g.labBarrageMetrics,objects:g.labObjectMetrics,weapons:g.labWeaponMetrics,feel:g.labFeelMetrics,fun:g.labFunMetrics,timeline:g.labTimelineMetrics};
 assert.ok(metrics.movement.byType.runner?.steeringTicks>0);assert.ok(metrics.formation.transitions.entry>=2);assert.ok(metrics.boss.volleys>0);assert.equal(metrics.barrage.launched,3);assert.equal(metrics.barrage.requested,metrics.barrage.launched+metrics.barrage.blockedMuzzle+metrics.barrage.cancelled+metrics.barrage.pending);assert.equal(metrics.objects.exploded,2);assert.equal(metrics.objects.chains,1);assert.ok(metrics.weapons.hands[0].projectiles>0);assert.equal(metrics.weapons.hands[1].projectiles,0);assert.ok(metrics.feel.events.length>0);assert.equal(metrics.fun.ticks,g.tick);assert.equal(metrics.fun.windows.reduce((n,w)=>n+w.ticks,0),g.tick);assert.equal(metrics.timeline.cues.cue0.actualTick,50);assert.equal(metrics.timeline.cues.cue0.launched,3);assert.equal(metrics.timeline.actualSpawns.find(x=>x.id==="s3").tick,16);assert.ok(metrics.timeline.actualSpawns.some(x=>x.id==null));assert.equal(metrics.timeline.actualSpawns.length,g.spawnIndex);
 return {metrics,hp:g.hp,kills:g.kills,tick:g.tick,trace:g.trace};
}
const a=run(),b=run();assert.deepEqual(a,b,"all-profile fixture nondeterministic");
const x=TL.prepare(fixture,cfg),y=TL.prepare(fixture,{...cfg,profiles:{...cfg.profiles,feelDesign:{general:{visual:false,audio:false,recoilFactor:0}}}});const A=R.run(d.id,x.definition,prep.state,[[0,207,460]],"idle",FUN.hooks(x.normalized.analysis,TL.hooks(x))),B=R.run(d.id,y.definition,prep.state,[[0,207,460]],"idle",FUN.hooks(y.normalized.analysis,TL.hooks(y)));
for(const k of coreKeys)assert.deepEqual(A[k],B[k],"visual settings changed combat "+k);assert.deepEqual(A.frames.map(f=>[f.t,f.hp,f.player,f.enemies,f.shots,f.hostile]),B.frames.map(f=>[f.t,f.hp,f.player,f.enemies,f.shots,f.hostile]));assert.equal(SD.play([SD.playback(A)],[SD.playback(B)]).score,1);
assert.equal(JSON.stringify(fixture),fixtureJSON);assert.equal(JSON.stringify(cfg),cfgJSON);
console.log("Integration passed: neutral timeline; exclusive modes; 7 profiles + direct cues + fun; exact spawns and reinforcements; accounting; replay determinism; presentation isolation; diversity playback.");
