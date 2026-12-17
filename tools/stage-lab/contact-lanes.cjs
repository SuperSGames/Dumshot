'use strict';
const {createHash}=require('node:crypto');
const a=require('node:assert/strict');
const edge=([,,x,y])=>x===-16?'left':x===430?'right':y===-16?'top':y===680?'bottom':null;
const fast=r=>['animal','runner'].includes(r?.[1])&&!r[4]&&r[0]>180&&edge(r)!==null;
function contactLaneCandidates(d,w,{limit=8}={}){
 a(Number.isInteger(limit)&&limit>=0&&limit<=12,'contact lane limit is 0–12');
 if(!limit||!Array.isArray(d?.spawns)||!Array.isArray(w?.pairs))return [];
 const signature=new Set(),out=[];
 for(const pair of w.pairs){
  const time=pair.contact?.tick,warning=pair.attack?.warningTick;
  if(!Number.isInteger(time)||!Number.isInteger(warning)||warning<time+30)continue;
  for(const i of pair.contact.spawnIndexes??[]){
   const r=d.spawns[i];if(!fast(r)||r[0]>time||time-r[0]>420)continue;
   for(const anchor of d.spawns.filter(s=>fast(s)&&edge(r)===edge(s)&&Math.abs(s[0]-r[0])>=120&&
      Math.hypot(s[2]-r[2],s[3]-r[3])>=64&&
      !d.spawns.some(q=>q!==r&&Math.abs(q[0]-r[0])<=48&&Math.hypot(q[2]-s[2],q[3]-s[3])<54))
     .sort((q,r2)=>Math.abs(q[0]-r[0])-Math.abs(r2[0]-r[0]))){
    const key=JSON.stringify([i,anchor[2],anchor[3]]);if(signature.has(key))continue;signature.add(key);
    const definition=structuredClone(d);
    [definition.spawns[i][2],definition.spawns[i][3]]=[anchor[2],anchor[3]];
    out.push({id:'contact-lane-'+createHash('sha256').update(key).digest('hex').slice(0,12),definition,
      changes:{spawnIndex:i,from:r.slice(2,4),to:anchor.slice(2,4),contactTick:time,warningTick:warning,source:pair.attack.source}});
    if(out.length>=limit)return out;
   }
  }
 }
 return out;
}
module.exports={contactLaneCandidates};
