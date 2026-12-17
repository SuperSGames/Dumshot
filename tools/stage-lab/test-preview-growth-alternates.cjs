'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const adapter=require('./preview-growth-adapter.cjs');
const [s,a,b,x,t]=['1-0','2-0','3-0','4-0','5-0'];
function fixture({blocked=new Set([a])}={}){
 const nodes=new Map(Object.entries({[s]:[a,b],[a]:[s,x],[b]:[s,x],[x]:[a,b,t],[t]:[x]}).map(([id,links])=>[id,{n:{id,chapter:1},links}]));
 const drafts=[s,a,b,x,t].map(id=>({id,gridCols:5,combatProfile:'hybrid-v2',progression:{mapSeed:50},payload:'v1'}));
 const C={
  node:(seed,d,l)=>nodes.get(d+'-'+l).n,
  atlasGrow:()=>({byId:nodes,regions:[{start:nodes.get(s)}]}),
  economyPolicy:{weaponLevelCap:3},validateEconomy:p=>p,
  blank:()=>({coins:0,cleared:[],skills:{},hands:[{owned:{pistol:1},equipped:'pistol'},{owned:{pistol:1},equipped:'pistol'}]}),
  fingerprint:JSON.stringify,stageData:{[s]:{old:true}},
  pathOpen(sv,n){return n.id===s||nodes.get(n.id).links.some(id=>sv.cleared.includes(id));},
  finish(sv,g,w,rng){assert(w);assert(!sv.cleared.includes(g.id));assert.equal(this.stageData[g.id].payload,g.payload);rng();sv.cleared.push(g.id);sv.coins+=15;sv.shop={offers:[]};sv.discount=null;return true;},
  buyWeapon(sv,side,id){if(sv.coins<5)return false;sv.coins-=5;sv.hands[side].owned[id]++;return true;}
 };
 const played=[],runner=adapter.factory(C,{build:s=>s.hands,key:JSON.stringify},raw=>({unsupported:[],definition:{id:raw.id,payload:raw.payload}}),
  ()=>({passed:true,result:'lost'}),()=>({passed:true,result:'won'}),()=>drafts,{
   policySubset:['save','pistol-skills'],extraPolicies:['pistol-skills'],extraShopRng:()=>()=>.25,
   extraPurchase:({buy})=>buy('weapon','pistol',0),replayPredecessor:(sv,id,def)=>{
    assert(C.pathOpen(sv,nodes.get(id).n));played.push([id,sv.cleared.slice(),sv.coins,def.payload]);
    return {id,result:blocked.has(id)?'lost':'won',earned:5,payload:def.payload};
   }
 });
 return {C,runner,played,d:drafts.at(-1),drafts};
}
test('adapter witnesses shortest failure then legally clears alternate for each required policy with real shop',()=>{
 const {C,runner,d,played,drafts}=fixture();
 const old=runner.buildStates(d,{shortestOnly:true});assert.equal(old.states.length,0);assert.equal(old.errors.length,2);
 const q=runner.buildStates(d,{shortestOnly:true,predecessorRetries:3});
 assert.equal(q.states.length,2);assert.equal(q.errors.length,0);
 for(const r of q.states){assert.equal(r.mode,'fallback');assert.deepEqual(r.route,[s,b,x]);assert.deepEqual(r.state.cleared,[s,b,x]);assert.equal(r.ledger.length,3);assert.equal(r.coins,r.policy==='save'?45:30);}
 assert.deepEqual(C.stageData,{[s]:{old:true}});assert(q.attempts.every(a=>a.attempts[0].predecessor==='2-0'));
 const count=played.length;runner.buildStates(d,{shortestOnly:true,predecessorRetries:3});assert.equal(played.length,count,'identical work is cached');
 drafts[2].payload='v2';runner.buildStates(d,{shortestOnly:true,predecessorRetries:3});assert(played.slice(count).some(row=>row[0]===b&&row[3]==='v2'),'changed definition invalidates the old state');
});
test('all alternatives blocked is not a pass and failed predecessor rewards are not granted',()=>{
 const {runner,d}=fixture({blocked:new Set([a,b])});
 const q=runner.buildStates(d,{shortestOnly:true,predecessorRetries:3});assert.equal(q.states.length,0);assert.equal(q.errors.length,2);
 assert(q.attempts.every(a=>a.attempts.length===2&&!a.attempts.some(r=>r.ok)));
 assert(q.errors.every(e=>e.ledger.length===1&&e.ledger[0].id===s));
});
