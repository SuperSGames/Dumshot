"use strict";
const assert=require("node:assert/strict"),{factory}=require("./regional-growth.cjs"),P=require("./candidate-policy.cjs");
const node=(seed,d,l)=>({id:d+"-"+l,chapter:1});
const C={node,atlasGrow:()=>({regions:[{start:{n:{id:"1-1"}}}],byId:new Map([["1-1",{links:["1-2"],n:{chapter:1}}],["1-2",{links:["1-1"],n:{chapter:1}}]])}),blank:()=>({}),validateEconomy:()=>({}),pathOpen:()=>true,fingerprint:JSON.stringify,verificationStart:()=>({tick:0,result:null,enemies:[],x:1,y:1,kills:0}),TICK:1/60,step:g=>{g.tick++;g.result="won";g.kills=1;},blocked:()=>true};
const E={key:JSON.stringify,build:()=>({left:"pistol",right:"pistol",leftLevel:1,rightLevel:1,skills:{}})},d={id:"1-1",gridCols:5,combatProfile:"hybrid-v2"},target={...d,id:"1-2"},route=[[0,207,460]],definition={duration:1,route,spawns:[{}]},compile=()=>({unsupported:[],definition});
const S=factory(C,E,compile,()=>{},()=>({passed:true,flags:[],kills:1,hp:100,result:"won"}),()=>[d]);
const q=S.buildStates(target,{shortestOnly:true});
assert.equal(q.states.length,0);assert(q.errors.length);const e=q.errors[0];assert.equal(e.predecessor,"1-1");assert.equal(e.failure.reason,"GEOMETRY_OR_REPLAY_FAILED");assert.deepEqual(e.failure.route,route);assert.equal(e.failure.build.left,"pistol");assert.equal(e.failure.state.seed,42);
const failure={...e.failure,witness:{reason:"CHASE_STUCK",nearby:[{col:3,row:-22}]}};
const stage={lastFlags:["MONSTER_STUCK"],repairCandidate:{draft:d,witness:failure.witness,growthScenario:failure}};
assert.deepEqual(P.plan(stage).growthScenario,failure);assert.equal(P.plan(stage).context,"obstacle");
console.log("Failed predecessor cannot settle; exact build, path, and geometry witness reach repair planning");

// A claimed measured terminal with incomplete waves cannot bypass the geometry/replay gate.
const malformed=factory(C,E,compile,()=>{},()=>({passed:true,flags:[],kills:1,hp:100,result:"won",settlement:{mode:"stage",node:{id:"1-1"},earned:0,time:1,settled:false,result:"won",kills:1,bossKilled:false,escaped:0,spawnIndex:0,enemiesRemaining:1}}),()=>[d]);
const invalid=malformed.buildStates(target,{shortestOnly:true});
assert.equal(invalid.states.length,0);assert(invalid.errors.every(x=>x.failure.reason==="GEOMETRY_OR_REPLAY_FAILED"));
assert.equal(malformed.stats().settlementReuses,0);assert.equal(malformed.stats().settlementReplays,0);
console.log("Malformed growth terminal snapshot cannot settle or fall through to another replay");
