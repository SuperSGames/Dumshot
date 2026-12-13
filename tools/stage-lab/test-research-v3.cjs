"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),{dispatch}=require("./server.cjs"),R=require("./research-v3.cjs").factory({});
const d=dispatch("editorseed",{}),cat=L.researchCatalog();
assert.equal(cat.version,"3.02");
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
console.log("V3 research smoke passed (real engine, not stage certification)");
