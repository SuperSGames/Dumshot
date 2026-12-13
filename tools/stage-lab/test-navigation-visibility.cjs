"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const {loadCore,root}=require("../stage-core.cjs");
const html=fs.readFileSync(root+"/index.html","utf8");
const C=loadCore(html.replace("return {version,background,skills","return {visibleSegment,version,background,skills"));
let seed=42;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
let clear=0,blocked=0;
for(const def of Object.values(C.stageData)){
 const g=C.verificationStart(C.blank(),"1-1",def);
 for(let i=0;i<600;i++){
  g.distance=C.stageDistance(def,Math.floor(random()*def.duration*60));
  const x=random()*450-18,y=random()*720-20;
  const nx=i%6===0?x:random()*414,ny=i%7===0?y:random()*680;
  const args=[g,x,y,nx,ny,[0,12,24][i%3]];
  const visible=C.wallHit(...args)===Infinity;
  assert.equal(C.visibleSegment(...args),visible);
  if(visible)clear++;else blocked++;
 }
}
assert.ok(clear&&blocked);
console.log("Full sweep and navigation visibility agree",{clear,blocked});
