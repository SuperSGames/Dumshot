'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {contactLaneCandidates}=require('./contact-lanes.cjs');
test('changes only the verified fast contact cohorts, using exact authored edge anchors',()=>{
 const d={spawns:[[20,'walker',-16,450],[300,'animal',-16,450],[400,'animal',430,320],[410,'runner',430,335],[500,'walker',430,420],[680,'runner',430,610],[950,'tank',207,170,{group:'g'}]],route:[[0,207,460]],turrets:[{id:'t'}]};
 const w={pairs:[{contact:{tick:800,spawnIndexes:[1,2]},attack:{warningTick:950}}]};
 const original=structuredClone(d),rs=contactLaneCandidates(d,w);
 a(rs.length>=1);assertRows(rs,d,[1,2]);a.deepEqual(d,original);
});
test('does not invent timing, locations, or candidates without exact contact',()=>{
 const d={spawns:[[200,'runner',200,200],[800,'runner',430,350]],route:[[0,207,460]]};
 a.deepEqual(contactLaneCandidates(d,{pairs:[{contact:{tick:900,spawnIndexes:[0]},attack:{warningTick:910}}]}),[]);
 a.deepEqual(contactLaneCandidates(d,{pairs:[]}),[]);
});
function assertRows(rs,d,allowed){
 const loc=new Set(d.spawns.map(s=>JSON.stringify(s.slice(2,4))));
 for(const r of rs){a.deepEqual(r.definition.route,d.route);a.deepEqual(r.definition.turrets,d.turrets);
  r.definition.spawns.forEach((s,i)=>{a.equal(s[0],d.spawns[i][0]); if(!allowed.includes(i))a.deepEqual(s,d.spawns[i]); a(loc.has(JSON.stringify(s.slice(2,4))));});}
}
