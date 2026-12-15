"use strict";
const {replay}=require("../combat-slice.cjs");
function simulate(C,id,d,route,state=null){
 return replay(["route-probability",C.version,id,d,route,state],()=>simulateFrames(C,id,d,route,state));
}
// Identical metrics for a recorded tactical drive and an independent replay.
function tracker(C,d,g){
 let minHp=g.hp,overlaps=0,movement=0,damage=0;
 return {step(){const x=g.x,y=g.y,hp=g.hp;C.step(g,C.TICK);
  minHp=Math.min(minHp,g.hp);damage+=Math.max(0,hp-g.hp);movement+=Math.hypot(g.x-x,g.y-y);
  if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12)))overlaps++;
 },result(){return {won:g.result==="won"&&(d.survival||d.bossEncounter||g.kills===d.spawns.length&&g.escaped===0)&&!overlaps,result:g.result||"timeout",kills:g.kills,escaped:g.escaped,hp:g.hp,maxHp:g.maxHp,minHp,minHpPercent:100*minHp/g.maxHp,earned:g.earned,damage,movement,overlaps,ticks:g.tick,threats:{...g.threats,minClearance:Number.isFinite(g.threats.minClearance)?g.threats.minClearance:null}};}};
}
function* simulateFrames(C,id,d,route,state){
 const g=C.verificationStart(state?JSON.parse(JSON.stringify(state)):C.blank(),id,d);let i=0;
 g.labNoFX=true;const metrics=tracker(C,d,g);
 for(let j=0;j<Math.ceil((d.duration+45)/C.TICK)&&!g.result;j++){
  while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
  g.targetX=route[i][1];g.targetY=route[i][2];metrics.step();
  if(g.tick%60===0)yield;
 }
 return metrics.result();
}
function probabilityCurve(C,id,d,trials=100,state=null){
 if(!Number.isInteger(trials)||trials<20||trials>300)throw Error("sample count must be 20..300");
 const base=d.route,actions=base.slice(1),n=actions.length;
 if(base[0]?.[0]!==0||base[0]?.[1]!==207||base[0]?.[2]!==460||n<1||n>399)throw Error("route must start from spawn and include movement decisions");
 const cache=new Map();
 const evalMask=mask=>{const key=mask.join("");if(!cache.has(key)){const route=[base[0],...actions.filter((_,i)=>mask[i])];cache.set(key,simulate(C,id,d,route,state));}return cache.get(key);};
 const exact=n<=8, groups=Array.from({length:n+1},()=>({wins:0,total:0,hp:0}));
 if(exact){for(let i=0;i<2**n;i++){const bits=Array.from({length:n},(_,k)=>(i>>k)&1),k=bits.reduce((a,b)=>a+b,0),v=evalMask(bits);groups[k].total++;groups[k].wins+=Number(v.won);groups[k].hp+=v.hp;}}
 // Stable sampling independent from actual combat RNG; common random numbers across levels.
 let seed=314159265;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const samples=exact?[]:Array.from({length:trials},()=>Array.from({length:n},random));
 const points=[];
 for(let percent=0;percent<=100;percent+=10){const p=percent/100;let success=0,hp=0;
  if(exact){for(let k=0;k<=n;k++){const weight=p**k*(1-p)**(n-k);success+=groups[k].wins*weight;hp+=groups[k].hp*weight;}}
  else{const runs=percent===0||percent===100?[Array(n).fill(percent===100?1:0)]:samples.map(row=>row.map(q=>q<p?1:0));for(const bits of runs){const v=evalMask(bits);success+=Number(v.won)/runs.length;hp+=v.hp/runs.length;}}
  points.push({executionPercent:percent,winPercent:Math.round(success*10000)/100,meanEndHp:Math.round(hp*100)/100});
 }
 return {model:"independent completion of pre-authored movement decisions; skipped decision retains previous target; actual combat, not literal projectile dodge percentage",actions:n,method:exact?"exact enumeration":"deterministic Monte Carlo",trialsPerPoint:exact?null:trials,uniqueReplays:cache.size,points,byCompletedCount:exact?groups.map(({wins,total},completed)=>({completed,wins,total})):null};
}
module.exports={simulate,probabilityCurve,tracker};
