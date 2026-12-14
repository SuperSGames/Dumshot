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
