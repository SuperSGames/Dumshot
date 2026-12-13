"use strict";
// Propose earlier, later or shorter crossings near a measured burst. Screening remains external.
function alternatives(d,window,dir){
 const route=d.route;
 const i=route.findLastIndex(([t])=>t+dir*6<window.to);
 if(i<=0||i+1>=route.length)return [];
 const [t,x,y]=route[i],a=route[i-1],b=route[i+1];
 if(t+dir*6<window.from-6)return [];
 const span=Math.hypot(a[1]-x,a[2]-y);
 if(span<80)return [];
 const out=[];
 for(const [scale,dt] of [[0,-12],[0,12],[0,-18],[0,18],[.5,-12],[.5,12]]){
  if(t+dt<=a[0]+6||t+dt>=b[0]-6)continue;
  const q=structuredClone(d);
  const mx=Math.round(x*(1-scale)+(a[1]+b[1])*scale/2);
  const my=Math.round(y*(1-scale)+(a[2]+b[2])*scale/2);
  if(scale&&Math.hypot(mx-a[1],my-a[2])>=span)continue;
  q.route[i]=[t+dt,mx,my];
  q.routeStyle="custom";q.revision=(q.revision??1)+1;
  q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"retime exposed crossing"}))};
  out.push(q);
 }
 return out;
}
function repair(d,{seed,dir},screen){
 const {inspect}=require("./diagnostics/input-window.cjs");
 const {worst}=inspect(d,seed,dir);
 if(!worst)return null;
 for(const draft of alternatives(d,worst,dir)){
  // Test the same failed input first. Do not treat this as certification.
  const viable=[dir,0,-dir].every(offset=>{
   const row=inspect(draft,seed,offset);
   return row.won&&row.minHpPercent>=40;
  });
  if(!viable)continue;
  const report=screen(draft);
  if(report.passed)return {repaired:true,source:"retime-burst-crossing",draft,report};
 }
 return null;
}
module.exports={alternatives,repair};
