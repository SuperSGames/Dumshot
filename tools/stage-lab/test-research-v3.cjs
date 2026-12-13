"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),{dispatch}=require("./server.cjs"),R=require("./research-v3.cjs").factory({});
const d=dispatch("editorseed",{}),cat=L.researchCatalog();
assert.equal(cat.version,"3.08");
assert.ok(cat.domains.length>=9);
for(const policy of cat.policies)assert.ok(R.validRoute(R.makeRoute(d,policy),d));
const x=L.researchAudit(d,{mode:"primary",policy:"authored"});
assert.ok(x.baseline.ticks>0);assert.ok(x.baseline.rows.length>0);
assert.equal(x.baseline.rows.reduce((n,r)=>n+r.kills,0),x.baseline.kills);
assert.equal(x.baseline.rows.reduce((n,r)=>n+r.ticks,0),x.baseline.ticks);
const idle=L.researchAudit(d,{mode:"primary",policy:"idle"});assert.ok(idle.baseline.ticks>0);
const index=d.waves.findIndex(w=>w.screenPattern);
if(index>=0){const old=d.waves[index].bulletCount??3,value=old===3?4:3;const b=L.researchAudit(d,{patches:[{group:"waves",index,key:"bulletCount",value}]});assert.equal(b.variantDraft.waves[index].bulletCount,value);assert.equal(d.waves[index].bulletCount??3,old);assert.ok(b.variant.ticks>0);}
assert.throws(()=>R.changes(d,[{group:"waves",index:0,key:"__proto__",value:1}]));
const exp=L.researchAudit(d,{experimental:{weapon:{side:"0",damageFactor:1.2}}});assert.equal(exp.experimentalOnly,true);assert.ok(exp.variant.experimentEvents.some(e=>e.type==="weapon-experiment"));assert.ok(exp.variant.hands[0].damage>exp.baseline.hands[0].damage);assert.equal(exp.variantDraft,undefined);
const cap=L.researchAudit(d,{experimental:{crowd:{maxAlive:8,retryTicks:15}}});assert.equal(cap.variant.scheduled,cap.baseline.scheduled);
const behavior=L.researchAudit(d,{experimental:{actor:{type:"walker",motion:"straight",activeSeconds:1,groupSize:3}}});assert.ok(behavior.variant.ticks>0);
const boss=L.researchAudit(d,{experimental:{boss:{phaseA:{attack:"fan",count:3},solo:{attack:"cross",count:4}}}});assert.ok(boss.variant.ticks>0);
const probe=L.researchAudit(d,{safety:{atTick:0,horizon:30,delay:0}});assert.equal(probe.baseline.safety.rows.length,9);assert.ok(probe.baseline.safety.rows.every(x=>x.ticks<=30));
const distribution=L.researchDiversity(d,{count:2,replayCount:0});assert.equal(distribution.summary.total,2);
const M=require("./research-movement.cjs");
assert.throws(()=>M.validate({type:"boss"}));assert.throws(()=>M.validate({type:"walker",acceleration:0}));assert.throws(()=>M.instrument("invalid source"));
const move=L.researchAudit(d,{movement:{type:"all",acceleration:180,turnRate:360,separationGap:35,recoveryTicks:12}});
assert.ok(move.experimentalOnly);assert.equal(move.variantDraft,undefined);assert.ok(move.variant.frames.length>1);assert.ok(Object.values(move.variant.movementMetrics.byType).some(v=>v.steeringTicks>0));assert.equal(move.baseline.scheduled,move.variant.scheduled);
const again=L.researchAudit(d,{movement:move.movement});assert.deepEqual(move.variant.movementMetrics,again.variant.movementMetrics);assert.equal(move.variant.result,again.variant.result);assert.equal(move.variant.hp,again.variant.hp);
const F=require("./research-formation.cjs");
assert.throws(()=>F.validate({type:"boss"}));assert.throws(()=>F.validate({members:2,maxAttackers:3}));assert.throws(()=>F.instrument("bad"));
const f=L.researchAudit(d,{formation:{type:"walker",members:3,maxGroups:1,layout:"line",swayAmplitude:0,entrySpeed:200,cycles:1}});
assert.ok(f.experimentalOnly);assert.ok(f.variant.frames.length>1);assert.ok(f.variant.formationMetrics.selected>0);assert.equal(f.variant.scheduled,f.baseline.scheduled);
const f2=L.researchAudit(d,{formation:f.formation});assert.deepEqual(f.variant.formationMetrics,f2.variant.formationMetrics);
const prep=L.playtestPrepare(d),FC=F.engine(),fixture={...prep.definition,duration:20,bossEncounter:false,survival:true,spawns:[[1,"walker",175,-16],[8,"walker",239,-16]],obstacles:[],turrets:[]};
const config={members:2,maxGroups:1,layout:"line",centerY:95,gapX:64,swayAmplitude:0,entryCurve:"straight",entrySpeed:240,holdTicks:6,attackIntervalTicks:8,maxAttackers:1,warningTicks:15,diveCurve:"straight",diveTarget:"fixed",maxDiveY:220,diveSpeed:300,returnSpeed:280,holdSpeed:240,rejoinTicks:6,cycles:1,attackMode:"aimed",legTimeoutTicks:300};
const q=F.prepare(fixture,config),g=FC.verificationStart(prep.state,d.id,q.definition),hooks=F.hooks(q);g.trace=[];hooks.start(g);for(const w of g.hands)w.fire=999;g.pet.mode="rest";g.pet.rest=999;g.hp=g.maxHp=10000;
for(let i=0;i<600&&!g.result;i++){hooks.before(g);FC.step(g,FC.TICK);hooks.after(g);assert.ok(g.enemies.every(e=>!FC.blocked(g,e.x,e.y,12)));}
assert.equal(g.labFormationMetrics.completedCycles,2);assert.equal(g.labFormationMetrics.transitions.released,2);assert.equal(g.labFormationMetrics.timeouts,0);assert.equal(g.labFormationMetrics.bullets,2);assert.ok(g.trace.some(e=>e.event==="warning"));assert.ok(g.trace.some(e=>e.event==="launch"));assert.equal(g.escaped,0);
const BD=require("./research-boss.cjs");
assert.throws(()=>BD.validate({phases:[{hpPercent:80}]}));assert.throws(()=>BD.validate({solo:{reinforceCount:1}}));assert.throws(()=>BD.instrument("bad"));
const br=L.researchAudit(d,{bossDesign:{soloEnabled:false,phases:[{hpPercent:100,attacks:[{pattern:"fan",count:3}]},{hpPercent:50,attacks:[{pattern:"cross"}]}]}});
assert.ok(br.experimentalOnly);assert.ok(br.variant.frames.length>1);assert.equal(br.variant.scheduled,br.baseline.scheduled);assert.ok(br.variant.bossMetrics.selected>0);
const br2=L.researchAudit(d,{bossDesign:br.bossDesign});assert.deepEqual(br.variant.bossMetrics,br2.variant.bossMetrics);
const BC=BD.engine(),bf={...prep.definition,duration:20,bossEncounter:true,survival:false,design:{combatProfile:"hybrid-v2"},spawns:[[1,"boss",207,84]],obstacles:[],turrets:[]};
const bp=BD.prepare(bf,{type:"boss",soloEnabled:true,soloRequireSupport:true,soloMinTicks:0,phases:[{hpPercent:100,minTicks:0,pauseTicks:0,reinforceCount:2,reinforceDelay:1,reinforceSpacing:2,attacks:[{pattern:"aimed",windup:15,cooldown:18,repeat:1},{pattern:"fan",count:3,windup:15,cooldown:18}]},{hpPercent:50,minTicks:0,pauseTicks:0,attacks:[{pattern:"cross",windup:15,cooldown:18}]}],solo:{pauseTicks:0,attacks:[{pattern:"radial",count:6,windup:15,cooldown:18}]}});
const bg=BC.verificationStart(prep.state,d.id,bp.definition),bh=BD.hooks(bp);bg.trace=[];bh.start(bg);for(const w of bg.hands)w.fire=999;bg.pet.mode="rest";bg.pet.rest=999;bg.hp=bg.maxHp=10000;
for(let i=0;i<240&&!bg.result;i++){if(i===85){const e=bg.enemies.find(e=>e.type==="boss");e.hp=e.maxHp*.45;}if(i===140){for(const e of bg.enemies)if(e.type!=="boss")e.hp=0;}bh.before(bg);BC.step(bg,BC.TICK);bh.after(bg);}
const bm=bg.labBossMetrics;assert.equal(bm.reinforcementQueued,2);assert.equal(bp.definition.spawns.length,3);assert.equal(bg.spawnIndex,3);assert.ok(bm.transitions["0"]);assert.ok(bm.transitions["1"]);assert.ok(bm.transitions.solo);assert.ok(bm.events.some(e=>e.event==="volley"&&e.pattern==="aimed"));assert.ok(bm.events.some(e=>e.event==="volley"&&e.pattern==="fan"));assert.ok(bm.events.some(e=>e.event==="volley"&&e.pattern==="cross"));assert.ok(bm.events.some(e=>e.event==="volley"&&e.pattern==="radial"));
for(const e of bg.enemies)if(e.type==="boss")e.hp=0;BC.step(bg,BC.TICK);assert.equal(bg.result,"won");
const BP=require("./research-barrage.cjs");
assert.throws(()=>BP.validate({layers:[{count:16,repeat:8}]}));assert.throws(()=>BP.validate({layers:[{minSpeed:300,maxSpeed:100}]}));assert.throws(()=>BP.instrument("bad"));
const pr=L.researchAudit(d,{barrage:{source:"tank",cycles:2,layers:[{shape:"fan",count:3,stagger:4,trajectory:"curve",turnRate:45}]}});
assert.ok(pr.experimentalOnly);assert.ok(pr.variant.frames.length>1);assert.equal(pr.variant.scheduled,pr.baseline.scheduled);assert.ok(pr.variant.barrageMetrics.selected>0);
const pr2=L.researchAudit(d,{barrage:pr.barrage});assert.deepEqual(pr.variant.barrageMetrics,pr2.variant.barrageMetrics);
const PC=BP.engine(),pf={...bf,spawns:[[1,"boss",207,84]],obstacles:[],turrets:[]};
const pe=BP.prepare(pf,{source:"boss",cycles:1,windup:15,rest:30,layers:[{shape:"fan",count:3,spread:30,stagger:4,trajectory:"curve",turnRate:90,speed:80,acceleration:60},{shape:"aimed",delay:20,trajectory:"wave",waveAngle:40},{shape:"aimed",delay:30,trajectory:"homing",homingRate:60},{shape:"aimed",delay:40,trajectory:"straight",speed:160,acceleration:-40}]});
const pg=PC.verificationStart(prep.state,d.id,pe.definition),ph=BP.hooks(pe);pg.trace=[];ph.start(pg);for(const w of pg.hands)w.fire=999;pg.pet.mode="rest";pg.pet.rest=999;pg.hp=pg.maxHp=10000;
for(let i=0;i<180&&!pg.result;i++){ph.before(pg);PC.step(pg,PC.TICK);ph.after(pg);}
const pm=pg.labBarrageMetrics;assert.equal(pm.requested,6);assert.equal(pm.launched,6);assert.equal(pm.pending,0);assert.ok(pm.layers[0].maxSpeed>pm.layers[0].minSpeed);assert.ok(pm.layers[3].maxSpeed>pm.layers[3].minSpeed);assert.ok(pm.layers.every(x=>x.motionTicks>0));assert.deepEqual(pm.events.filter(e=>e.event==="launch").map(e=>e.tick),[16,20,24,36,46,56]);assert.ok(pm.samples[0].points.length>2);
const pte=BP.prepare({...pf,turrets:[{id:"turret-test",kind:"gun_turret",fire:"aimed",col:2,row:-7,hp:200,angle:90,startTick:1,endTick:1200}]},{source:"turret",cycles:1,windup:15,layers:[{shape:"aimed",delay:0},{shape:"aimed",delay:60}]});
const ptg=PC.verificationStart(prep.state,d.id,pte.definition),pth=BP.hooks(pte);ptg.trace=[];pth.start(ptg);for(const w of ptg.hands)w.fire=999;ptg.pet.mode="rest";ptg.pet.rest=999;ptg.hp=ptg.maxHp=10000;
for(let i=0;i<40;i++){pth.before(ptg);PC.step(ptg,PC.TICK);pth.after(ptg);}
assert.equal(ptg.labBarrageMetrics.launched,1);pth.before(ptg);ptg.turrets=[];PC.step(ptg,PC.TICK);pth.after(ptg);assert.equal(ptg.labBarrageMetrics.cancelled,1);assert.equal(ptg.labBarrageMetrics.pending,0);
const TL=require("./research-timeline.cjs"),plan=L.researchTimelinePlan(d);assert.ok(plan.spawns.length>0);const tank=plan.spawns.find(e=>e.type==="tank");assert.ok(tank);
assert.throws(()=>TL.prepare(prep.definition,{spawns:[{id:"s0",tick:0}]}));assert.throws(()=>TL.prepare(prep.definition,{profiles:{bossDesign:{type:"tank"},barrage:{source:"tank"}}}));
const tl=L.researchAudit(d,{timeline:{profiles:{movement:{type:"all"},formation:{members:2,layout:"line",swayAmplitude:0},bossDesign:{type:"tank",soloEnabled:false},...(plan.turrets.some(x=>["aimed","fan","radial","cross","spiral","sweep","homing"].includes(x.fire))?{barrage:{source:"turret"}}:{})}}});
assert.ok(tl.experimentalOnly);assert.ok(tl.variant.frames.length>1);assert.ok(tl.variant.timelineMetrics.actualSpawns.length>0);assert.ok(tl.variant.movementMetrics);assert.ok(tl.variant.formationMetrics);assert.ok(tl.variant.bossMetrics);
const te=TL.prepare({...bf,spawns:[[1,"boss",207,84],[5,"walker",150,-16]],obstacles:[],turrets:[]},{spawns:[{id:"s1",tick:10}],cues:[{source:"s0",tick:50,windup:20,shape:"fan",count:3},{source:"s0",tick:100,windup:20,shape:"aimed"}],profiles:{movement:{type:"all"}}});
const TC=TL.engine(),tg=TC.verificationStart(prep.state,d.id,te.definition),th=TL.hooks(te);tg.trace=[];th.start(tg);for(const w of tg.hands)w.fire=999;tg.pet.mode="rest";tg.pet.rest=999;tg.hp=tg.maxHp=10000;
for(let i=0;i<70&&!tg.result;i++){th.before(tg);TC.step(tg,TC.TICK);th.after(tg);}
assert.equal(tg.labTimelineMetrics.actualSpawns.find(x=>x.id==="s1").tick,10);assert.equal(tg.labTimelineMetrics.cues.cue0.actualTick,50);assert.equal(tg.labTimelineMetrics.cues.cue0.warningTick,30);assert.equal(tg.labTimelineMetrics.cues.cue0.launched,3);assert.deepEqual(tg.trace.filter(e=>e.event==="launch").map(e=>e.tick),[50,50,50]);th.finish(tg);assert.equal(tg.labTimelineMetrics.cues.cue1.status,"not-reached");
console.log("V3 research smoke passed (real engine, not stage certification)");
