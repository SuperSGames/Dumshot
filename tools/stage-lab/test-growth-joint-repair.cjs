"use strict";
const assert=require("node:assert/strict"),M=require("./growth-contact-repair.cjs"),P=require("./candidate-policy.cjs");
const wave=(tick,type,count)=>({tick,type,count,motion:"chase",attack:"native",entries:Array.from({length:count},(_,i)=>[tick+i*20,-16,100])});
const large={tick:300,type:"tank",count:1,screenPattern:true,aimMode:"track",motion:"zigzag",windup:1,cooldown:2,damageFactor:.5,hpMultiplier:5,bulletCount:3};
const base={id:"1-5",duration:40,route:[[0,207,460],[100,200,400]],waves:[wave(10,"runner",6),large,wave(500,"runner",6)],turrets:[{damage:10}],obstacles:[],progression:{seed:50}};
const flags=["GROWTH_PATH_REPLAY_FAILED","PLAYTEST_HP_MARGIN"],evidence={unattributed:{amount:98,count:46},sources:[{category:"large",large:true,kind:"tank",bornTick:300,amount:54,count:2}]};
const original=structuredClone(base),actor=M.mixedActor(base,flags,evidence);assert.equal(actor.index,1);
for(let i=0;i<6;i++){
 const q=M.jointCandidate(base,flags,evidence,i);assert(q);const w=q.waves.find(w=>w.screenPattern);
 assert(w.windup>large.windup||w.cooldown>large.cooldown);
 for(const k of Object.keys(large).filter(k=>!["windup","cooldown"].includes(k)))assert.deepEqual(w[k],large[k]);
 assert.deepEqual(q.waves.flatMap(w=>w.entries??[]).map(JSON.stringify).sort(),base.waves.flatMap(w=>w.entries??[]).map(JSON.stringify).sort());
 assert.deepEqual(q.turrets,base.turrets);assert.deepEqual(q.progression,base.progression);
}
assert.deepEqual(base,original);assert(!M.mixedActor(base,flags,{...evidence,sources:[{...evidence.sources[0],bornTick:301}]}));
assert(!M.mixedActor({...base,waves:[...base.waves,large]},flags,evidence));
assert(!M.mixedActor(base,[...flags,"MONSTER_OVERLAP"],evidence));
const state={hands:[],coins:0},stage={id:base.id,attempts:0,lastFlags:flags,history:[],repairCandidate:{draft:base,evidence,growthScenario:{state,route:base.route,flags:["PLAYTEST_HP_MARGIN"]}},settings:{seed:50}};
let calls=0;
const L={compile:d=>({definition:d}),similarities:()=>[],basicGate:()=>({passed:true}),previewMargin:()=>50,draftCandidate:()=>null,candidateGrowth:()=>({answerFor:(d,_def,actual,options)=>{calls++;assert.deepEqual(actual,state);assert.deepEqual(options.suggestedRoute,base.route);return {answer:{passed:false,flags:["PLAYTEST_HP_MARGIN"]}};}})};
const first=P.propose(L,stage,0,[],()=>({passed:true}));assert(!first.draft);assert(calls>0);assert(first.lessons.some(x=>x.gate==="acquired-build"));
P.learn(stage,first.lessons);calls=0;
stage.history.push({phase:"PREFLIGHT",flags:["NO_NEW_CANDIDATE"]});stage.lastFlags=["NO_NEW_CANDIDATE"];
assert.deepEqual(P.plan(stage).flags,flags);
const again=P.propose(L,stage,0,[],()=>({passed:true}));assert(!again.draft);assert.equal(calls,0);
stage.repairCandidate.growthScenario.state={hands:[],coins:1};calls=0;P.propose({...L,candidateGrowth:()=>({answerFor:()=>{calls++;return {answer:{passed:false,flags:["PLAYTEST_HP_MARGIN"]}};}})},stage,0,[],()=>({passed:true}));assert(calls>0);
console.log("Joint damage causal identity, preserved composition, exact failed-route suggestion, and scoped negative learning passed");
// A near-miss can retain the entire stage and add a new verified build route.
// Other flags must still enter ordinary structural repair, without a fake pass.
const near={flags:["PLAYTEST_HP_MARGIN"],evidence:{sources:[{tick:110,peak:20}]},state:{hands:[]},route:[[0,207,460],[100,200,400],[200,210,300]]};
const nudge=M.routeRepair(near,2);assert(nudge);assert.deepEqual(nudge,[[0,207,460],[100,176,400],[200,210,300]]);
assert(!M.routeRepair({...near,flags:["PLAYTEST_HP_MARGIN","MONSTER_STUCK"]},2));
const nearStage={...stage,lastFlags:flags,history:[],causalLearning:[],repairCandidate:{...stage.repairCandidate,growthScenario:near}};
const fixed=P.propose({...L,candidateGrowth:()=>({repairWitness:(_d,_def,st,route)=>{assert.deepEqual(st,near.state);assert.deepEqual(route,nudge);return {answer:{passed:true,hp:60},hint:{key:"exact-build",route}};}})},nearStage,2,[],()=>({passed:true}));
assert.equal(fixed.strategy,"acquired-route-window-2");assert.deepEqual(fixed.draft.waves,base.waves);assert.deepEqual(fixed.draft.route,base.route);assert.deepEqual(fixed.draft.growthAnswerHints,[{key:"exact-build",route:nudge}]);
console.log("Near-miss route-only correction leaves stage geometry and ordinary movement answer unchanged");
