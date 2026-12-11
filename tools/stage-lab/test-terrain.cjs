"use strict";
const assert=require("node:assert/strict");
const {loadCore}=require("../stage-core.cjs");
const C=loadCore(),B=C.background,ids=new Set(),seeds=new Set();
let tiles=0,pairs=0,tonePairs=0,roads=0,lanePairs=0;
const dirt=[[0,1,2,3,4,5,6,7],[8,9,10,11,12,13,14,15],[16,17,18,19,20,21,22,23]];
const stone=[[24,27],[26,28,31],[25,29,30]];
const grass=[[48,50,53],[49,52,55],[51,54]];
const brick=[[45,69],[40,41,43,47,67,70,71],[42,44,46,65,66]];
const road=[[24,27],[26,28,31],[58,59,60,61,62,63]];
const asphalt=[32,33,34,35,36,37,38,39,56,57];
const spec=B.spec(),asphaltCount=a=>a.some(p=>p.family==="asphalt");
assert.equal(B.version,4);
function check(a,prev){
 assert.equal(a.length,70);
 for(let i=0;i<a.length;i++){
  const p=a[i],x=i%5,y=Math.floor(i/5);tiles++;ids.add(p.tile);
  const allowed=p.family==="dirt"?dirt[p.tone]:p.family==="stone"?stone[p.grade-1]:p.family==="grass"?grass[p.grade-1]:p.family==="brick"?brick[p.grade-1]:p.family==="roadStone"?road[p.grade-1]:asphalt;
  assert(allowed?.includes(p.tile),"tile classification");
  if(p.family==="asphalt"){assert.equal(p.grade,4);assert([[34,35,36,37,39,56,57],[38],[33],[32]][p.laneStrength].includes(p.tile));assert(!p.flip);if(p.laneStrength)assert.equal(x,p.laneAxis);}else assert.equal(p.laneStrength,0);
  const above=y?a[i-5]:prev?.[65+x];if(above){assert(Math.abs(p.laneStrength-above.laneStrength)<=1,"lane strength jump");}
  for(const q of [x?a[i-1]:null,y?a[i-5]:prev?.[65+x]]){
   if(!q)continue;pairs++;assert(Math.abs(p.grade-q.grade)<=1,"material grade jump");
   if(p.family==="dirt"&&q.family==="dirt"){tonePairs++;assert(Math.abs(p.tone-q.tone)<=1,"soil tone jump");}
   if(p.family==="asphalt")assert(q.grade>=3,"asphalt without stone transition");
   if(q.family==="asphalt")assert(p.grade>=3,"asphalt without stone transition");
  }
 }
}
for(let depth=1;depth<=1000;depth++)for(let lane=0;lane<5;lane++){
 const seed=B.seed({node:{depth,lane}});seeds.add(seed);let prev=null;
 for(let block=-4;block<=1;block+=2){
  const first=B.block(seed,block,spec),second=B.block(seed,block+1,spec),all=[...first,...second];
  assert.equal(all.filter(p=>p.grade===0).length,asphaltCount(all)?105:104);
  const asphalt=all.map((p,i)=>({p,i})).filter(z=>z.p.family==="asphalt");
  if(asphalt.length){
   roads++;const axes=new Set(asphalt.map(z=>z.p.laneAxis));assert.equal(axes.size,1);
   const axis=asphalt[0].p.laneAxis,line=asphalt.filter(z=>z.i%5===axis).map(z=>[Math.floor(z.i/5),z.p.laneStrength]);
   assert(line.length>=4);assert.equal(line[0][1],0);assert.equal(line.at(-1)[1],0);assert.equal(Math.max(...line.map(z=>z[1])),Math.min(3,Math.floor((line.length-1)/2)));
   for(let k=1;k<line.length;k++){assert.equal(line[k][0],line[k-1][0]+1);assert(Math.abs(line[k][1]-line[k-1][1])<=1);lanePairs++;}
  }
  check(first,prev);check(second,first);prev=second;
 }
}
assert.equal(seeds.size,5000);assert(ids.size>=66&&ids.size<=70);assert(!ids.has(64)&&!ids.has(68));
const node={depth:2,lane:2},d={id:"2-2",background:{version:1,mode:"segments",variant:5},terrainSegments:[{start:0,end:15,kind:"stone"},{start:15,end:30,kind:"brick"}]},configured=B.forDraft(d);
function paint(g,s){const out=[],ctx={clearRect(){},save(){out.push("S")},restore(){out.push("R")},translate(...a){out.push(a)},scale(...a){out.push(a)},drawImage(im,...a){out.push(a)}};B.paint(ctx,{complete:true,naturalWidth:768,naturalHeight:864},g,s);return out;}
for(const time of [0,5,15,25,30])assert.deepEqual(paint({node,distance:time*32},configured),paint({node,distance:time*32,definition:{design:{background:configured}}}));
console.log(JSON.stringify({generator:B.version,stages:seeds.size,tiles,pairs,tonePairs,usedTiles:ids.size,renderParity:5,roads,lanePairs}));
