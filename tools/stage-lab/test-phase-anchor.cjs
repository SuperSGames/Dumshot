'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {phaseAnchorCandidates}=require('./phase-anchor.cjs');
const def={duration:20,spawns:[[77,'walker',430,120],[200,'runner',430,250],[600,'runner',430,530],[800,'tank',207,170,{group:'v',screenPattern:true,motion:'stationary',attack:'fan',windup:1.2,hpMultiplier:5}],[1180,'walker',430,530]],route:[[0,207,460]],turrets:[]};
const windows={pairs:[{contact:{tick:550,spawnIndexes:[1,0]},attack:{warningTick:800,source:'enemy-4-800-42'}}]};
test('puts the observed lone stationary anchor after the arena boundary and preserves count, attack, route and other timings',()=>{
 const c=phaseAnchorCandidates(def,windows);
 a(c.length>0);for(const x of c){
  a.equal(x.definition.spawns.length,def.spawns.length);
  a.deepEqual(x.definition.route,def.route);a.equal(x.definition.duration,def.duration);
  const i=x.definition.spawns.findIndex(r=>r[1]==='tank'), t=x.definition.spawns[i];
  a(t[0]>=1200);a.equal(t[4].windup,1.2);a.equal(t[4].attack,'fan');a.equal(x.changes.sourcePrefix,'enemy-'+(i+1)+'-'+t[0]+'-');
  a.equal(x.definition.spawns.find(r=>r[1]==='runner'&&r[0]===200)[3],530);
 }
 a.equal(def.spawns.find(r=>r[1]==='tank')[0],800);
});
test('refuses observed groups, already-late sources and invalid source ids',()=>{
 const bad=structuredClone(def);bad.spawns.push([803,'tank',250,160,{group:'v'}]);a.deepEqual(phaseAnchorCandidates(bad,windows),[]);
 a.deepEqual(phaseAnchorCandidates(def,{pairs:[{...windows.pairs[0],attack:{...windows.pairs[0].attack,source:'turret-9'}}]}),[]);
});
