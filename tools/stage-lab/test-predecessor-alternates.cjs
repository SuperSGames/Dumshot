'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {retry,findPath}=require('./predecessor-alternates.cjs');
const graph=new Map(Object.entries({s:['a','b'],a:['x'],b:['c'],c:['x','d'],x:['t'],d:['t'],t:[]}));
const plan=(stem,opts)=>findPath('s','t',id=>graph.get(id)||[],stem,opts);
test('first failure is bypassed only with a newly played connected route',()=>{
 const played=[];
 const got=retry({initial:['s','a','x'],retries:3,plan,attempt:r=>{
  played.push(r);return r.includes('x')?{ok:false,predecessor:'x'}:{ok:true,ledger:r.map((id,i)=>[id,(i+1)*10])};
 }});
 assert.deepEqual(played,[['s','a','x'],['s','b','c','d']]);assert.deepEqual(got.value.ledger,[['s',10],['b',20],['c',30],['d',40]]);
 assert.equal(got.attempts[1].mode,'fallback');
});
test('a chokepoint can be replayed with a different legal purchase history',()=>{
 const old=graph.get('c');graph.set('c',['x']);
 try{
  const got=retry({initial:['s','a','x'],retries:2,plan,attempt:r=>({ok:r.includes('b'),predecessor:'x'})});
  assert.equal(got.value.ok,true);assert.deepEqual(got.attempts[1].route,['s','b','c','x']);
 }finally{graph.set('c',old);}
});
test('retry budget is a hard cap and each planned route is unique; zero restores shortest only',()=>{
 for(const n of [0,1,2]){
  const got=retry({initial:['s','a','x'],retries:n,plan,attempt:r=>({ok:false,predecessor:r.includes('x')?'x':'d'})});
  assert.equal(got.value.ok,false);assert.equal(got.attempts.length,1+n);
  assert.equal(new Set(got.attempts.map(r=>r.route.join('|'))).size,1+n);
 }
});
test('successful shortest is unchanged and unavailable target is unproven',()=>{
 const got=retry({initial:['s','a','x'],retries:6,plan:()=>assert.fail('unused'),attempt:()=>({ok:true})});
 assert.equal(got.attempts.length,1);assert.equal(got.attempts[0].mode,'shortest');
 assert.equal(findPath('s','z',id=>graph.get(id)||[],[],{}),null);
});
