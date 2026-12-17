'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {generateGeometryCounterplay}=require('./geometry-counterplay.cjs');
const fixture=()=>({
 gridCols:5,duration:47,scope:'private',
 spawns:[[15,'walker',-16,265],[186,'walker',430,385],[205,'walker',-16,380],[227,'runner',-16,300],[237,'animal',430,330],
  [264,'walker',430,525],[288,'walker',430,595],[340,'tank',206,84,{group:'cinematic',screenPattern:true}],[460,'boss',206,-30]],
 obstacles:[[4,-10,1,1,'turret_base'],[0,-15,2,2,'wall'],[0,-7,1,1,'crate']],
 turrets:[{id:'turret-0',kind:'dual_gun_turret',col:4,row:-10,fire:'fan',aimMode:'track',angle:90,range:520,
  count:2,spread:30,startTick:254,endTick:5520,cooldown:2.96,windup:1.2,damage:8,speed:112,radius:3,life:5,hp:192,destructible:true}],
 route:[[0,207,460],[380,93,350]],economy:{clearCoins:133},design:{bossEncounter:true}
});
const evidence=()=>({active:{result:'lost',pressure:[{tick:315,spawnIndexes:[3,4],weight:12}]},
 idle:{result:'won',emissions:[{event:'launch',source:'turret-0',warningTick:258,tick:330,hit:false,clearance:12}]}});
const make=(d=fixture(),e=evidence(),limit=8)=>generateGeometryCounterplay({definition:d,evidence:e,limit});
test('one real source and its exact base shift together by one cell; all other gameplay data stays intact',()=>{
 const d=fixture(),original=structuredClone(d),rows=make(d);
 a(rows.some(x=>x.changes.turret.to.col===3));a(rows.some(x=>x.changes.turret.to.row===-11));a(rows.some(x=>x.changes.turret.to.row===-9));
 for(const r of rows){
  const q=r.definition,t=r.changes.turret;
  a.equal(Math.abs(t.from.col-t.to.col)+Math.abs(t.from.row-t.to.row),1);
  a.equal(t.id,'turret-0');a.equal(t.baseIndex,0);
  a.deepEqual(q.obstacles[0],[t.to.col,t.to.row,1,1,'turret_base']);a.deepEqual(q.obstacles.slice(1),d.obstacles.slice(1));
  a.deepEqual(q.turrets[0],{...d.turrets[0],col:t.to.col,row:t.to.row});
  a.deepEqual(q.spawns.map(x=>x.slice(1)),d.spawns.map(x=>x.slice(1)));
  a(q.spawns[4][0]-q.spawns[3][0]>=28);a(r.changes.spawns.length<=4);
  a(q.spawns.every((s,i)=>i===0||s[0]>q.spawns[i-1][0]));
  for(const c of r.changes.spawns)a(Math.abs(c.toTick-c.fromTick)<=42);
  a.deepEqual(q.route,d.route);a.deepEqual(q.economy,d.economy);a.deepEqual(q.design,d.design);
 }
 a.deepEqual(d,original);
});
test('a long existing obstacle blocks every cell in its footprint, not only its origin',()=>{
 const d=fixture();d.obstacles.push([2,-11,2,3,'wall']);
 const rows=make(d);a(rows.length);
 a(rows.every(r=>r.changes.turret.to.col===4));
});
test('does not close the last crossing by moving a base onto the only gap',()=>{
 const d=fixture();d.obstacles.push([0,-9,4,1,'wall']);
 const rows=make(d);a(rows.length);
 a(rows.every(r=>r.changes.turret.to.row!==-9));
});
test('reject missing, duplicate, overlapping or non-1×1 base; reject malformed or out-of-range obstacle shapes',()=>{
 for(const change of [
  d=>d.obstacles.shift(),d=>d.obstacles.push([4,-10,1,1,'turret_base']),d=>d.obstacles.push([4,-11,1,3,'wall']),
  d=>{d.obstacles[0][2]=2;},d=>d.obstacles.push([3,-12,3,1,'wall']),d=>d.obstacles.push([0,-10,0,1,'wall']),
  d=>{d.turrets[0].destructible=false;}
 ]){const d=fixture();change(d);a.deepEqual(make(d),[]);}
});
test('other turret anchors block the destination even when their base status is unknown',()=>{
 const d=fixture();d.turrets.push({...d.turrets[0],id:'turret-1',row:-10,col:3});
 a(make(d).length);a(make(d).every(x=>x.changes.turret.to.col===4));
});
test('fails closed when pressure or the actual warning/fire witness does not match',()=>{
 for(const change of [
  e=>{e.active.result='won';},e=>{e.idle.result='lost';},e=>{e.idle.emissions[0].event='warning';},
  e=>{e.idle.emissions[0].warningTick=323;},e=>{e.idle.emissions[0].source='fake';},
  e=>{e.active.pressure[0].spawnIndexes=[0,7,8];},e=>{e.active.pressure[0].tick=233;}
 ]){const e=evidence();change(e);a.deepEqual(make(fixture(),e),[]);}
});
test('can relieve a dense pair by shifting its adjoining ordinary cohort without moving scripted units',()=>{
 const d=fixture();
 d.spawns[2][0]=223;d.spawns[5][0]=241;
 const rows=make(d);
 a(rows.some(x=>x.changes.spawns.some(y=>y.index===2)&&x.changes.spawns.some(y=>y.index===5)));
 for(const r of rows){a.deepEqual(r.definition.spawns[0],d.spawns[0]);a.deepEqual(r.definition.spawns.slice(-2),d.spawns.slice(-2));}
});
test('deduplicates across repeated evidence and respects limits deterministically',()=>{
 const e=evidence();e.active.pressure.push({...e.active.pressure[0],tick:319,weight:11});e.idle.emissions.push({...e.idle.emissions[0]});
 const rows=make(fixture(),e,4);
 a.equal(rows.length,4);a.equal(new Set(rows.map(x=>JSON.stringify(x.definition))).size,4);
 a.deepEqual(rows,make(fixture(),{active:{...e.active,pressure:e.active.pressure.slice().reverse()},idle:{...e.idle,emissions:e.idle.emissions.slice().reverse()}},4));
 a.deepEqual(make(fixture(),e,0),[]);a.throws(()=>make(fixture(),e,13),/limit/);
});
