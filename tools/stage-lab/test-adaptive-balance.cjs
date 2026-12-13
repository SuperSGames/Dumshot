"use strict";
const assert=require("node:assert/strict"),A=require("./adaptive-balance.cjs");
const seed={"draft":{"waves":[],"turrets":[{"damage":20,"hp":400}]},"timeline":{"profiles":{"barrage":{"rest":90,"layers":[{"count":5,"damage":1}]}}}},snapshot=JSON.stringify(seed),ev=d=>{const dmg=d.draft.turrets[0].damage*d.timeline.profiles.barrage.layers[0].damage,win=dmg<=14?2:0;return {best:{result:win?"won":"lost",hp:win?100:0,maxHp:200,kills:win?50:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:win?"won":"lost",hp:win?100:0,kills:win?50:12,scheduled:50,hitSources:{turret:5}},{policy:"idle",result:"lost",hp:0}],winCount:win,easiest:win?.5:null,score:win?1000000:0,qualifies:!!win};};
const x=A.refine({seed,evaluate:ev,featureActive:()=>true,budget:5});assert.equal(x.stop,"QUALITY_GATES_MET");assert.ok(x.history.length>=2);assert.equal(JSON.stringify(seed),snapshot);assert.equal(x.history[0].qualityReasons.includes("NO_CLEAR"),true);assert.ok(x.history[1].changes.length);const y=A.refine({seed,evaluate:ev,featureActive:()=>true,budget:5});assert.deepEqual(x,y);const z=A.refine({seed,evaluate:ev,featureActive:()=>false,budget:1});assert.equal(z.stop,"BUDGET_OR_SEARCH_EXHAUSTED");assert.ok(z.winner.record.qualityReasons.length);console.log("Adaptive feedback unit passed: deterministic, measured failures drive parameter changes, bounded, original untouched.");

const stalled=d=>({...ev(d),winCount:0,easiest:null,score:0,best:{result:"lost",hp:0,maxHp:200,kills:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:"lost",hp:0,kills:12,scheduled:50,hitSources:{turret:5}},{policy:"idle",result:"lost",hp:0}]});
const fair=A.refine({seed,evaluate:stalled,featureActive:()=>true,budget:12,alternate:i=>({...JSON.parse(snapshot),draft:{...JSON.parse(snapshot).draft,turrets:[{damage:20,hp:400+i*50}]}})});
assert.equal(fair.stop,"BUDGET_OR_SEARCH_EXHAUSTED");assert.ok(fair.history.some(r=>r.action==="alternate"),"independent layout must get a reserved attempt");
assert.ok(fair.history.some(r=>r.parent===0&&r.action==="scale:turretHP"),"durability must be independently explored");
assert.ok(fair.history.filter(r=>r.parent===0).length>=3,"siblings must not starve");
assert.equal(JSON.stringify(seed),snapshot);
console.log("Adaptive search fairness regression passed.");
