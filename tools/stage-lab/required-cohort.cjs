'use strict';
const a=require('node:assert/strict');
const {createHash}=require('node:crypto');
const KEYS=['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'];
const ordinary=r=>['animal','runner'].includes(r?.[1])&&!r[4];
function cohortOptions(d,r,{stage,base,manifest,damageDigest,limit=8}){
 a(Number.isInteger(limit)&&limit>=0&&limit<=12,'cohort limit 0–12');
 a(r?.status==='REQUIRED_PRESSURE_ONLY'&&r.terminal===true&&r.disposition==='not-installable','required measured replay only');
 a(r.stage===stage&&r.base===base&&KEYS.every(k=>typeof manifest?.[k]==='string'&&r.source?.[k]===manifest[k])&&
   typeof damageDigest==='string'&&r.source?.damageProbeSha256===damageDigest,'cohort source mismatch');
 const sets=r.outcomes??[],stock=sets.find(o=>o.policy==='save'&&o.active==='lost');
 if(!stock||!sets.some(o=>o.policy==='pistol-skills'&&o.idle==='won')||!limit||!Array.isArray(d?.spawns))return [];
 const end=Math.min((d.duration??120)*60,...d.spawns.filter(row=>row[1]==='boss').map(row=>row[0]));
 const out=[],seen=new Set();
 for(const h of (stock.observedContactPressure??[]).slice(0,4)){
  if(!Number.isSafeInteger(h.tick)||h.tick>=end||!Number.isFinite(h.weight)||h.weight<=0)continue;
  const ids=[...new Set((h.spawnIndexes??[]).filter(i=>Number.isSafeInteger(i)&&ordinary(d.spawns[i])&&
   d.spawns[i][0]>=240&&d.spawns[i][0]<=h.tick&&h.tick-d.spawns[i][0]<=720))].sort((a,b)=>a-b).slice(0,5);
  if(ids.length<2)continue;
  const frozen=new Set(ids), fixed=d.spawns.filter((_,i)=>!frozen.has(i));
  for(const [amplitude,direction] of [[42,1],[42,-1],[65,1],[65,-1],[88,1],[88,-1],[98,1],[98,-1]]){
   const changes=[],made=[];
   for(const [j,id] of ids.entries()){
    const src=d.spawns[id], want=Math.round(src[0]+direction*amplitude*(2*j/(ids.length-1)-1));
    let next=src[0];
    for(const x of [want,want-5,want+5,want-10,want+10]){
     if(x<240||x>=end-90||x>h.tick-25||Math.abs(x-src[0])>100)continue;
     if(fixed.some(r=>Math.abs(r[0]-x)<7)||made.some(r=>Math.abs(r[0]-x)<12))continue;
     if(fixed.some(r=>Math.abs(r[0]-x)<24&&Math.hypot(r[2]-src[2],r[3]-src[3])<52))continue;
     next=x;break;
    }
    made.push([next,...src.slice(1)]);
    if(next!==src[0])changes.push({index:id,fromTick:src[0],toTick:next,offset:next-src[0]});
   }
   if(changes.length<2||!changes.some(c=>c.offset<0)||!changes.some(c=>c.offset>0))continue;
   const key=JSON.stringify(changes);if(seen.has(key))continue;seen.add(key);
   const definition=structuredClone(d), edits=new Map(changes.map(x=>[x.index,x.toTick]));
   definition.spawns=definition.spawns.map((arr,i)=>{if(edits.has(i))arr[0]=edits.get(i);return {arr,i};}).sort((a,b)=>a.arr[0]-b.arr[0]||a.i-b.i).map(x=>x.arr);
   out.push({id:'required-cohort-'+createHash('sha256').update(key).digest('hex').slice(0,12),definition,changes,window:h.tick});
   if(out.length>=limit)return out;
  }
 }
 return out;
}
module.exports={cohortOptions};
