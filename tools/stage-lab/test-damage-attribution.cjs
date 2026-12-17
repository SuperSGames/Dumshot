'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {instrumentDamage,summarizeDamage}=require('./damage-attribution.cjs');
const fixture=`function probe(g,t,b,z,e,playerDamage,st){
 let applied=true;
 if(applied){g.hp-=t.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor;hurtFX(g);g.threats.zoneHits=(g.threats.zoneHits||0)+1;}
 g.hp-=playerDamage*g.stats.armor;if(b.poison)g.poison.push({remaining:2,damage:b.poison});
 const dt=1;for(const z of g.poison){const t=Math.min(dt,z.remaining);g.hp-=z.damage*t*st.armor;z.remaining-=t;}
 for (const loop of [1]) {if(loop){g.hp-=(g.definition?.design?.balance==="horde-v1"?Math.max(2,e.damage*.3):e.damage)*st.armor;hurtFX(g);e.contactNext=g.tick+48;continue;}}
 g.hp-=(g.definition?.design?.balance==="horde-v1"?Math.max(2,e.damage*.3):e.damage)*st.armor;hurtFX(g);if(g.definition?.design?.balance==="horde-v1")e.contactNext=g.tick+48;
 }`;
test('instrumented emulator applies identical HP changes and attributes simultaneous hits distinctly',()=>{
 const init=()=>({hp:50,maxHp:50,tick:86,x:180,y:430,poison:[],stats:{armor:.5},definition:{spawns:[]},threats:{},trace:[]});
 const tpl=[{damage:4,id:'turret-0'},{id:12,poison:2,source:'turret-1'},null,{damage:8,uid:'enemy-9',type:'runner',labSpawnIndex:8},6,{armor:.5}];
 const baseline=init(),probed=init();
 new Function('hurtFX','g','args',fixture+';probe(g,...args)')(()=>{},baseline,structuredClone(tpl));
 new Function('hurtFX','g','args',instrumentDamage(fixture)+';probe(g,...args)')(()=>{},probed,structuredClone(tpl));
 a.equal(probed.hp,baseline.hp);
 const b=summarizeDamage(probed.trace);
 a.equal(b.totalHpRemoved,14);
 a.deepEqual(b.sources.map(z=>[z.kind,z.source,z.hpRemoved,z.spawnIndex]),[
   ['contact','enemy-9',8,8],['projectile','turret-1',3,null],['zone','turret-0',2,null],['poison','turret-1',1,null]]);
 a.equal(b.windows[0].fromTick,60);a.equal(b.windows[0].hpRemoved,14);
});
test('unknown engine signatures do not produce a falsely instrumented result',()=>{
 a.throws(()=>instrumentDamage('function unrelated(){}'),/damage probe signature/);
 a.deepEqual(summarizeDamage([{event:'hit',source:'unproven'}]).sources,[]);
});
test('counterfactual affects only named damage during its window on the target, never predecessor saves',()=>{
 const f={stage:'2-1',kinds:['contact'],factor:.5,throughTick:100};
 const run=(tick,stage)=>{const g={hp:50,tick,node:{displayId:stage},stats:{armor:.5},threats:{},poison:[],trace:[]};
  new Function('hurtFX','g','args',instrumentDamage(fixture,f)+';probe(g,...args)')(()=>{},g,[{damage:4},{poison:2,source:'t'},null,{damage:8,uid:'e'},6,{armor:.5}]);return g.hp;};
 a.equal(run(86,'2-1'),40);a.equal(run(101,'2-1'),36);a.equal(run(86,'1-1'),36);
 a.throws(()=>instrumentDamage(fixture,{...f,factor:0}),/invalid damage counterfactual/);
});
