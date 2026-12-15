"use strict";
// Design candidate only. Unattributed HP loss is not a unique contact source
// (it may include other effects). Prefer this repair family only when actual
// acquired-build active failures are dominated by non-projectile damage.
function applicable(flags,evidence){
 const loss=evidence?.unattributed;
 const attributed=(evidence?.sources??[]).reduce((n,s)=>n+Math.max(0,s.amount??0),0);
 return Array.isArray(flags)&&flags.some(f=>f==="PLAYTEST_HP_MARGIN"||f==="ALL_KILLS_PLAYTEST_FAILED")&&
  !flags.some(f=>/STUCK|OVERLAP|IDLE/.test(f))&&Number.isFinite(loss?.amount)&&loss.amount>0&&loss.count>=4&&loss.amount>=.55*(attributed+loss.amount);
}
// Use existing native short-range and standoff enemies, not unimplemented
// behavior parameters. Split entries into independent subwaves without moving
// their entry slots or times. The varied speeds can disrupt a contact train;
// the native clown maintains distance and still presents an active threat.
function candidate(d,round=0){
 if(!Array.isArray(d?.waves)||!Number.isInteger(round)||round<0)return null;
 const ordinary=d.waves.filter(w=>!w.screenPattern&&!["tank","boss"].includes(w.type));
 const total=ordinary.reduce((n,w)=>n+w.count,0),ranged=ordinary.filter(w=>w.type==="clown").reduce((n,w)=>n+w.count,0);
 let rangedBudget=Math.max(0,Math.floor(total*.25)-ranged);
 const eligible=w=>!w.screenPattern&&w.motion==="chase"&&w.attack==="native"&&Array.isArray(w.entries)&&w.entries.length>=3;
 const fast=d.waves.map((w,i)=>({w,i})).filter(({w})=>eligible(w)&&["runner","animal"].includes(w.type));
 const source=fast.length?fast:d.waves.map((w,i)=>({w,i})).filter(({w})=>eligible(w)&&w.type==="walker");
 if(!source.length)return null;
 const mode=round%6,ordered=source.slice().sort((a,b)=>a.w.tick-b.w.tick||a.i-b.i);
 // The first portfolio addresses early/late peaks as well as the entire
 // pursuit population. The second shifts the mix/phase, not enemy counts.
 const chosen=mode===2||mode===5?ordered:mode===3?[ordered.slice().sort((a,b)=>b.w.count-a.w.count||a.i-b.i)[0]]:ordered.length>2?[ordered[0],ordered.at(-1)]:ordered;
 const selected=new Set(chosen.map(q=>q.i));
 let changed=false,remainingSlots=36-d.waves.length;
 const q=structuredClone(d);
 q.waves=q.waves.flatMap((w,i)=>{
  if(!selected.has(i))return [w];
  const groups=new Map();
  let budget=rangedBudget;
  for(let j=0;j<w.entries.length;j++){
   // Avoid replacing contact pressure with a bullet storm: <=2 new ranged
   // units per edited wave, <=25% of total ordinary population. Include
   // a pure slowdown option because bullets do not always improve a stage.
   const reserveFast=fast.length===chosen.length&&j===0;
   let type=w.type;
   if(fast.length&&!reserveFast){
    if(mode===0||mode===1||mode===3||mode===4&&j%3!==0||mode===2&&j%3!==0||mode===5&&j%2===0)type="walker";
   }
   const standoff=mode===1&&j===Math.floor(w.entries.length/2)||mode===4&&j===w.entries.length-1||mode===5&&(j===1||j===w.entries.length-1);
   if(!reserveFast&&standoff&&budget>0)type="clown";
   if(type==="clown"&&type!==w.type)budget--;
   const group=groups.get(type)??[];group.push(w.entries[j]);groups.set(type,group);
  }
  if(groups.size===1&&groups.has(w.type)||groups.size-1>remainingSlots)return [w];
  remainingSlots-=groups.size-1;rangedBudget=budget;changed=true;
  return [...groups].map(([type,entries])=>({...w,type,tick:entries[0][0],count:entries.length,entries,intent:type===w.type?w.intent:type==="clown"?"mixed standoff threat":"slower pursuit relief"}));
 }).sort((a,b)=>a.tick-b.tick);
 if(!changed)return null;
 q.revision=(q.revision??1)+1;
 return q;
}
module.exports={applicable,candidate};
