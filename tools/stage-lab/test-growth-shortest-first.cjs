"use strict";
// Fast rejection must not build completionist predecessors; success must still
// visit them and retain the complete full-panel rows and balance.
const assert=require("node:assert/strict"),{factory}=require("./regional-growth.cjs");
const node=(seed,d,l)=>({id:d+"-"+l,chapter:1}),ids=["1-1","1-2","1-3"],target=ids[1],first=ids[0],extension=ids[2];
const C={node,atlasGrow:()=>({regions:[{start:{n:{id:first}}}],byId:new Map([[first,{links:[target,extension],n:{chapter:1}}],[target,{links:[first],n:{chapter:1}}],[extension,{links:[first],n:{chapter:1}}]])}),
 blank:()=>({coins:0,hands:[{equipped:"pistol",owned:{pistol:1}},{equipped:"pistol",owned:{pistol:1}}],skills:{}}),validateEconomy:()=>({weaponLevelCap:1}),pathOpen:()=>true,fingerprint:JSON.stringify,skillPrice:()=>Infinity,weaponPrice:()=>Infinity,
 stageData:{},finish:(s,g)=>{s.coins+=g.earned;s.shop={offers:[],slot:null};s.discount=null;return true;}};
const E={key:JSON.stringify,build:()=>({left:"pistol",right:"pistol",leftLevel:1,rightLevel:1,skills:{}})},route=[[0,207,460]],definition={duration:1,route,spawns:[{}]},draft=id=>({id,gridCols:5,combatProfile:"hybrid-v2"}),compile=()=>({unsupported:[],definition});
function setup(fail){const predecessor=[],session=factory(C,E,compile,()=>fail?{passed:false,reason:"MONSTER_OVERLAP",result:"won",overlap:true}:{passed:true,result:"lost"},(d)=>{
 if(d.id!==target)predecessor.push(d.id);
 return {passed:true,flags:[],kills:1,hp:100,result:"won",settlement:{mode:"stage",node:{id:d.id},earned:1,time:1,settled:false,result:"won",kills:1,bossKilled:false,escaped:0,spawnIndex:1,enemiesRemaining:0}};
 },()=>[draft(first),draft(extension)]);return {session,predecessor};}
const reject=setup(true),q=reject.session.audit({...draft(target),tag:"reject-shortest"},definition,{fast:true});
assert.equal(q.passed,false);assert.equal(q.partial,true);assert.deepEqual(q.flags,["GROWTH_MONSTER_STUCK"]);assert.deepEqual(reject.predecessor,[first]);assert.equal(reject.session.stats().shortestRejects,1);assert(q.paths.extended.includes(extension));
const pass=setup(false),p=pass.session.audit({...draft(target),tag:"pass-shortest"},definition,{fast:true});
assert(p.passed);assert.equal(p.partial,false);assert.deepEqual(pass.predecessor,[first,extension]);assert.equal(p.rows.length,18);assert.equal(p.rows.filter(r=>r.mode==="extended").length,9);assert.equal(p.balance.ordinaryBuilds,1);
const baseline=setup(false),b=baseline.session.audit({...draft(target),tag:"full-baseline"},definition);
assert.deepEqual(p,b);assert.equal(pass.session.stats().shortestRejects,0);
console.log("Shortest-first fast reject: predecessor checks 2 -> 1; successful full 18-row panel exactly unchanged");
// Failed first acquired build must not settle the eight unrelated policies.
let settles=0;
const F={...C,finish:(s,g)=>{settles++;return C.finish(s,g);}};
const earlySession=factory(F,E,compile,()=>({passed:false,reason:"MONSTER_OVERLAP",result:"won",overlap:true}),d=>({passed:true,flags:[],kills:1,hp:100,result:"won",settlement:{mode:"stage",node:{id:d.id},earned:1,time:1,settled:false,result:"won",kills:1,bossKilled:false,escaped:0,spawnIndex:1,enemiesRemaining:0}}),()=>[draft(first),draft(extension)]);
const early=earlySession.audit({...draft(target),tag:"stream-first"},definition,{fast:true,captureStates:true});assert(!early.passed);assert.equal(settles,1);assert.equal(early.rows.length,1);assert(early.rows[0].state);
const fullPack=earlySession.buildStates(draft(target),{shortestOnly:true});assert.equal(fullPack.states.length,9);assert.equal(settles,10);
console.log("First target failure settles 1/9 paths; truncated state collection never reused as complete");
assert.equal(pass.session.stats().shortestStateReuses,9);
assert.equal(pass.session.stats().cachedTargets,2);
let minimumSettles=0;
const minC={...C,finish:(s,g)=>{minimumSettles++;return C.finish(s,g);}},m=factory(minC,E,compile,()=>({passed:false,reason:"IDLE_CLEAR",result:"won"}),d=>({passed:true,kills:1,hp:100,result:"won",settlement:{mode:"stage",node:{id:d.id},earned:1,time:1,settled:false,result:"won",kills:1,escaped:0,spawnIndex:1,enemiesRemaining:0}}),()=>[draft(first),draft(extension)]);
const min=m.audit({...draft(target),tag:"minimum-clear-early"},definition,{fast:true});
assert(!min.passed);assert.deepEqual(min.flags,["UPGRADED_IDLE_CLEAR"]);assert.equal(min.rows.length,1);assert(min.rows[0].answer.passed);assert.equal(minimumSettles,1);console.log("Minimum movement exception cannot be offset: one settlement, active proof retained.");
