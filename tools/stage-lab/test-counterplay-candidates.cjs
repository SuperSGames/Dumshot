'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {generateCounterplayCandidates}=require('./counterplay-candidates.cjs');
const fixture=()=>({
 gridCols:5,duration:47,tier:1,
 spawns:[[12,'walker',-16,265],[204,'walker',430,385],[226,'runner',-16,300],[235,'animal',430,330],
  [266,'walker',430,525],[320,'tank',206,84,{motion:'stationary',attack:'fan',group:'wave-8',screenPattern:true}],[460,'boss',206,-30]],
 obstacles:[[4,-10,1,1,'turret_base']],
 turrets:[{id:'turret-0',kind:'dual_gun_turret',col:4,row:-10,fire:'fan',aimMode:'track',angle:90,range:520,
  count:2,spread:30,startTick:254,endTick:5520,cooldown:2.96,windup:1.2,damage:8,speed:112,radius:3,life:5,hp:192}],
 route:[[0,207,460],[380,93,350]],economy:{clearCoins:133},design:{bossEncounter:true}
});
const evidence=()=>({active:{result:'lost',pressure:[{tick:286,spawnIndexes:[2,3],weight:12}]},
 idle:{result:'won',emissions:[{source:'turret-0',warningTick:258,tick:330,hit:false,clearance:12},{source:'turret-0',warningTick:490,tick:562,hit:false,clearance:18}]}});
const make=(d=fixture(),e=evidence(),opts={})=>generateCounterplayCandidates({definition:d,evidence:e,...opts});
test('generated paired edits spread measured fast units and add a telegraphed existing counterplay pattern',()=>{
 const d=fixture(),before=structuredClone(d),out=make(d);
 a(out.length>=2);a(out.some(v=>v.changes.turret.field==='spread'));
 a.deepEqual(d,before);
 for(const v of out){
  const q=v.definition;
  a(q.spawns[3][0]-q.spawns[2][0]>9);
  a.deepEqual(q.spawns.map(s=>s.slice(1)),d.spawns.map(s=>s.slice(1)));
  a.deepEqual(q.spawns.filter((_,i)=>i!==2&&i!==3),d.spawns.filter((_,i)=>i!==2&&i!==3));
  const t=v.changes.turret; a.equal(t.id,'turret-0');
  const without=(o,k)=>Object.fromEntries(Object.entries(o).filter(([key])=>key!==k));
  a.deepEqual(without(q.turrets[0],t.field),without(d.turrets[0],t.field));
  a.deepEqual(without(without(q,'spawns'),'turrets'),without(without(d,'spawns'),'turrets'));
  a(q.spawns.every((s,i)=>i===0||s[0]>=q.spawns[i-1][0]));
 }
});
test('weak route loss and upgraded idle win plus real pressure and valid warning→launch are required',()=>{
 for(const mut of [x=>x.active.result='won',x=>x.idle.result='lost',x=>x.active.pressure=[],
  x=>x.idle.emissions=[],x=>x.idle.emissions.forEach(y=>y.source='missing'),
  x=>x.idle.emissions.forEach(y=>y.warningTick=y.tick-3),
  x=>x.idle.emissions.forEach(y=>y.event='warning'),
  x=>x.active.pressure[0].spawnIndexes=[2,2]]) {
  const e=evidence();mut(e);a.deepEqual(make(fixture(),e),[]);
 }
});
test('scopes relief to independent regulars, never chooses opening or scripted/finale spawns',()=>{
 const d=fixture();d.spawns[2].push({group:'cinematic'});d.spawns[3].push({screenPattern:true});
 a.deepEqual(make(d),[]);
 const e=evidence();e.active.pressure=[{tick:500,spawnIndexes:[0,5,6]}];a.deepEqual(make(fixture(),e),[]);
});
test('single-pellet tracked attack may vary real cadence but never invents a new fan',()=>{
 const d=fixture();Object.assign(d.turrets[0],{fire:'aimed',count:1,spread:0});
 const v=make(d);a(v.length);a(v.every(x=>x.changes.turret.field!=='spread'&&x.definition.turrets[0].count===1&&x.definition.turrets[0].fire==='aimed'));
 d.turrets[0].aimMode='fixed';a.deepEqual(make(d),[]);
});
test('tied/adjacent unrelated arrivals cannot be compressed to generate relief',()=>{
 const d=fixture();d.spawns[1][0]=225;d.spawns[4][0]=236;
 a.deepEqual(make(d),[]);
});
test('stable distinct candidates and budget with findings in any order',()=>{
 const e=evidence();e.active.pressure.push({...e.active.pressure[0],tick:285});
 e.idle.emissions.push({...e.idle.emissions[0]});
 const rows=make(fixture(),e,{limit:3});a.equal(rows.length,3);a.equal(new Set(rows.map(x=>JSON.stringify(x.definition))).size,3);
 a.deepEqual(rows,make(fixture(),{active:{...e.active,pressure:e.active.pressure.slice().reverse()},idle:{...e.idle,emissions:e.idle.emissions.slice().reverse()}},{limit:3}));
 a.deepEqual(make(fixture(),e,{limit:0}),[]);a.throws(()=>make(fixture(),e,{limit:13}),/limit/);
});
