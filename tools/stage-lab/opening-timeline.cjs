'use strict';
const A=require('node:assert/strict');
const windows=6, ticks=100;
const total=a=>a.reduce((s,x)=>s+x,0);
const row=()=>({lanes:[0,0,0,0],nearTicks:0,shots:0,chainKills:0});
const timeline=()=>Array.from({length:windows},row);
function at(rows,t){
 A(Number.isSafeInteger(t)&&t>=1&&t<=windows*ticks);
 return rows[Math.floor((t-1)/ticks)];
}
function timing(a,b){
 let diff=0;return total(a.map((x,i)=>Math.abs(diff+=x-b[i])));
}
function rhythm(a,b){
 A(a.length===windows&&b.length===windows);
 const dif=[];
 const entriesA=a.map(x=>total(x.lanes)),entriesB=b.map(x=>total(x.lanes));
 const mass=Math.min(total(entriesA),total(entriesB));
 // Compare when a shared amount arrives, not whether one stage has more enemies.
 if(mass>=4&&timing(entriesA.map(x=>x*mass/total(entriesA)),entriesB.map(x=>x*mass/total(entriesB)))>=12)dif.push('entry-timing');
 const laneTotals=z=>[0,1,2,3].map(i=>total(z.map(x=>x.lanes[i])));
 const laneA=laneTotals(a),laneB=laneTotals(b);
 if(total(laneA.map((x,i)=>Math.abs(x-laneB[i])))-Math.abs(total(laneA)-total(laneB))>=10)dif.push('entry-direction');
 if(timing(a.map(x=>x.shots),b.map(x=>x.shots))>=5)dif.push('fire-timing');
 if(total(a.map((x,i)=>Math.max(0,Math.abs(x.nearTicks-b[i].nearTicks)-15)))>=55)dif.push('near-pressure');
 if(Math.max(...a.map((x,i)=>Math.abs(x.chainKills-b[i].chainKills)))>=3)dif.push('actual-chain');
 return dif;
}
module.exports={timeline,at,rhythm};
