"use strict";
const fs=require("node:fs");
function design(id,pattern="crossfire"){
  const m=/^([1-9]\d*)-([0-4])$/.exec(id);if(!m||+m[1]>1000)throw Error("invalid stage id");
  if(!["crossfire","corridor","ambush","mixed"].includes(pattern))throw Error("invalid pattern");
  const depth=+m[1],lane=+m[2],tier=depth%10===0?3:depth<3?1:2,duration=Math.min(60,28+Math.floor(depth/4)*2),waves=Math.min(10,5+Math.floor(depth/4));
  let obstacles=pattern==="corridor"?[[0,-13,2,1,"barrier"],[4,-13,2,1,"barrier"],[0,-19,1,1,"crate"],[5,-19,1,1,"rock"]]:pattern==="ambush"?[[2,-14,1,1,"rock"],[0,-19,2,1,"barrier"]]:pattern==="mixed"?[[0,-12,2,1,"barrier"],[3,-17,1,1,"crate"],[5,-20,1,1,"barrel"]]:[[1,-13,1,1,"crate"],[4,-17,1,1,"barrel"]];
  if(lane%2)for(const o of obstacles)o[0]=6-o[0]-o[2];
  const spawns=[];
  function add(t,type,x,y){if(lane%2)x=414-x;const r=type==="boss"?24:12;const blocked=x=>obstacles.some(([c,row,w,h])=>{const sy=680+row*69+t*32/60;return x+r>c*69&&x-r<(c+w)*69&&y+r>sy&&y-r<sy+h*69;});if(blocked(x)){const p=[34,103,172,241,310,379].sort((a,b)=>Math.abs(a-x)-Math.abs(b-x)).find(v=>!blocked(v));if(p===undefined)throw Error("no valid spawn");x=p;}spawns.push([t,type,x,y]);}
  for(let i=0;i<waves;i++){const t=120+Math.floor(i*(duration*60-420)/(waves-1)),fast=i%3===2?"runner":"walker";
    if(pattern==="crossfire"){add(t,fast,69+i%3*69,-16);if(i>0)add(t+45,"walker",345,-16);}
    if(pattern==="corridor"){add(t,fast,207,-16);if(i%2===1)add(t+36,"tank",138,-16);}
    if(pattern==="ambush"){add(t,fast,i%2?-16:430,250+i%3*65);if(i>0)add(t+60,"walker",207,-16);}
    if(pattern==="mixed"){add(t,i%4===3?"clown":fast,69+i%5*69,-16);if(i>0)add(t+42,i%3===0?"runner":"walker",i%2?-16:430,280);}
  }
  if(tier===3)add(Math.floor(duration*60*.78),"boss",207,-16);
  spawns.sort((a,b)=>a[0]-b[0]);return {tier,duration,spawns,obstacles,route:[[0,207,460]],design:{pattern,terrain:pattern==="corridor"?"asphalt":pattern==="ambush"?"dirt":"brick",revision:1}};
}
module.exports={design};
if(require.main===module){try{const [id,pattern,file]=process.argv.slice(2);if(!id)throw Error("Usage: node tools/design-stage.cjs 2-2 crossfire [draft.json]");const out=JSON.stringify({id,definition:design(id,pattern)},null,2)+"\n";if(file)fs.writeFileSync(file,out,{flag:"wx"});else process.stdout.write(out);}catch(e){console.error(e.message);process.exitCode=1;}}
