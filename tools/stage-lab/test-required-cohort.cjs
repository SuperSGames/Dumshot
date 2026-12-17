'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{cohortOptions}=require('./required-cohort.cjs');
const src={htmlSha256:'a',catalogSha256:'b',runnerSha256:'c',plannerSha256:'d',diagnosticSha256:'e',damageProbeSha256:'f'};
const enemy=[[200,'runner',-16,200],[340,'animal',430,330],[350,'runner',430,395],[360,'walker',-16,325],[380,'animal',430,460],[500,'runner',430,530],[900,'tank',200,170,{group:'protected'}]];
const d={duration:20,spawns:enemy,route:[[0,205,450]],turrets:[{}]};
const trace={stage:'2-1',base:'ab12',source:src,terminal:true,status:'REQUIRED_PRESSURE_ONLY',disposition:'not-installable',outcomes:[
 {policy:'save',active:'lost',observedContactPressure:[{tick:508,weight:28,spawnIndexes:[1,2,3,4,6]}]},
 {policy:'pistol-skills',idle:'won'}]};
const expected={stage:'2-1',base:'ab12',manifest:src,damageDigest:'f'};
test('keeps counts, count by type, positions, phase, route and turret while coordinating multiple exact contacts',()=>{
 const out=cohortOptions(d,trace,expected),original=JSON.stringify(d);
 a(out.length>0);for(const q of out){
  a(q.changes.length>=2);a(q.changes.every(v=>[1,2,4].includes(v.index)&&Math.abs(v.offset)<=100));
  a.deepEqual(q.definition.spawns.map(r=>JSON.stringify(r.slice(1))).sort(),enemy.map(r=>JSON.stringify(r.slice(1))).sort());
  a(q.definition.spawns.every((r,i)=>!i||r[0]>=q.definition.spawns[i-1][0]));
  a.deepEqual(q.definition.route,d.route);a.deepEqual(q.definition.turrets,d.turrets);
 }a.equal(JSON.stringify(d),original);
});
test('rejects foreign traces, no idle contrast and guessed-only damage',()=>{
 const bad=structuredClone(trace);bad.source.runnerSha256='z';
 a.throws(()=>cohortOptions(d,bad,expected),/source/);
 for(const alter of [r=>r.outcomes[1].idle='lost',r=>delete r.outcomes[0].observedContactPressure]){
  const x=structuredClone(trace);alter(x); a.deepEqual(cohortOptions(d,x,expected),[]);
 }});
