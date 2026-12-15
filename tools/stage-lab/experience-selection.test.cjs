"use strict";
const assert=require("node:assert/strict");
const P=require("./candidate-policy.cjs");
const m={ticks:1800,bursts:12,relief:3,emptyTicks:0,dry:0,mixedFraction:.9,coverMissing:0,
 pressureRange:6,nearBulletTicks:200,launches:8,warnings:8,rangedShare:.3};
const stage={settings:{seed:1},attempts:0};
const L={draftCandidate:s=>s,similarities:()=>[],previewMargin(d,geometry,out){
 assert(geometry);
 const i=(d.seed-1)/104729;
 Object.assign(out,i===0?{...m,bursts:0,relief:0,rangedShare:.02}:m);
 return [95,53,-150][i];
}};
const rows=[0,1,2].map(i=>P.propose(L,stage,i,[],()=>({passed:true})));
assert.equal(P.choose(rows).variant,1);
assert.equal(P.choose(rows.reverse()).variant,1);
assert.equal(P.experienceFit(m,true).factors.balance,undefined);
assert(P.experienceFit(m,true).score>P.experienceFit({...m,nearBulletTicks:0,warnings:0},true).score);
assert(P.experienceFit(m,false).score>P.experienceFit({...m,dry:3},false).score);
console.log("Experience ranking and boss separation passed");

// A horde and a crossfire stage don't need the same ratio of nearby threats.
// The targets are soft and don't change the no-input/clear/geometry proofs.
const horde={...m,pressureTicks:270,rangedShare:.12};
const crossfire={...horde,rangedShare:.48};
assert(P.experienceFit(horde,false,{pattern:"gauntlet"}).score>P.experienceFit(crossfire,false,{pattern:"gauntlet"}).score);
assert(P.experienceFit(crossfire,false,{pattern:"crossfire"}).score>P.experienceFit(horde,false,{pattern:"crossfire"}).score);
assert(P.experienceFit(horde,false,{role:"detour"}).score>P.experienceFit({...horde,pressureTicks:1600},false,{role:"detour"}).score);
assert(P.experienceFit(m,true).score>P.experienceFit({...m,nearBulletTicks:1750},true).score);
assert.equal(P.experienceFit({ticks:10},false),null);

// Reuse exact local basic replay metrics for nearby-stage variety. No extra
// tactical/idle/normal replay is allowed to build the neighbor signature.
const measured={id:"next",boss:false,local:{passed:true,basic:{rhythm:{passed:true,experience:horde,composition:{rangedShare:horde.rangedShare,pressureRange:horde.pressureRange}}}}};
const peers=P.peerExperiences([measured,{...measured,id:"failed",local:{...measured.local,passed:false}}]);
assert.equal(peers.length,1);
const connected={...stage,id:"current",links:["next"],concept:{role:"development"}};
assert.equal(P.adjacentDiversity(connected,horde,peers).score,0);
assert(P.adjacentDiversity(connected,crossfire,peers).score>0);
assert.equal(P.adjacentDiversity({...connected,links:["unrelated"]},crossfire,peers),null);
let previewCount=0;
const cheap={...L,previewMargin(d,_geometry,out){previewCount++;Object.assign(out,crossfire);return [46,46,23][(d.seed-1)/104729];}};
const varying=[0,1,2].map(i=>P.propose(cheap,connected,i,[],()=>({passed:true}),{experiencePeers:peers}));
assert.equal(previewCount,3);
assert(varying[0].design.adjacentDiversity.score>0);
assert.equal(varying[2].design.adjacentDiversity,undefined,"no diversity bonus on fragile preview");
assert.notEqual(P.choose(varying).variant,2);
console.log("Role-specific threat mix, breathing room, bounded neighbor variety and unchanged preview budget passed");
