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
// Mixed-source evidence: adjust the specific large actor only if it accounts
// for a substantial second damage component, never an arbitrary large wave.
function mixedActor(d,flags,evidence){
 if(!applicable(flags,evidence))return null;
 const total=evidence.unattributed.amount+(evidence.sources??[]).reduce((n,s)=>n+Math.max(0,s.amount??0),0);
 const source=(evidence.sources??[]).filter(s=>s.category==="large"&&s.large&&Number.isFinite(s.amount)&&s.amount>=total*.25&&s.count>=2&&Number.isInteger(s.bornTick)).sort((a,b)=>b.amount-a.amount)[0];
 if(!source)return null;
 const matches=d.waves.map((w,i)=>w.screenPattern&&w.tick===source.bornTick&&w.type===source.kind&&w.aimMode==="track"?i:-1).filter(i=>i>=0);
 return matches.length===1?{source,index:matches[0]}:null;
}
function jointCandidate(d,flags,evidence,round){
 const actor=mixedActor(d,flags,evidence);if(!actor)return null;
 // Preserve the source's position, HP, bullet count, all entry slots and
 // damage. Increase readability/dodge opportunity rather than flatten HP.
 const q=candidate(d,round);if(!q)return null;
 const hits=q.waves.filter(w=>w.screenPattern&&w.tick===actor.source.bornTick&&w.type===actor.source.kind);
 if(hits.length!==1)return null;
 const w=hits[0],mode=round%3;
 if(!Number.isFinite(w.windup)||!Number.isFinite(w.cooldown))return null;
 if(mode!==1)w.windup=Math.min(2,Math.round((w.windup+.35)*100)/100);
 if(mode!==0)w.cooldown=Math.min(8,Math.round(w.cooldown*1.15*100)/100);
 return q;
}
// A clear with only the active HP floor missed is a route search problem
// before it is a content problem. Nudge the input window nearest an observed
// damaging attack. Keep the original stage and all other inputs intact.
function routeRepair(g,variant){
 if(!Array.isArray(g?.route)||g.route.length<3||g.flags?.length!==1||g.flags[0]!=="PLAYTEST_HP_MARGIN")return null;
 const src=(g.evidence?.sources??[]).filter(s=>Number.isInteger(s.tick)).sort((a,b)=>b.peak-a.peak)[0];
 if(!src)return null;
 const idx=g.route.findLastIndex((p,i)=>i>0&&p[0]<=src.tick);
 if(idx<1)return null;
 const r=structuredClone(g.route), shifts=[[-16,0,0],[0,24,0],[0,-24,0],[16,0,0],[0,0,24],[0,0,-24]];
 const [dt,dx,dy]=shifts[variant%shifts.length],p=r[idx];
 p[0]=Math.max(r[idx-1][0]+1,Math.min(r[idx+1]?.[0]-1||Infinity,p[0]+dt));
 p[1]=Math.max(18,Math.min(396,p[1]+dx));p[2]=Math.max(18,Math.min(662,p[2]+dy));
 return JSON.stringify(r)===JSON.stringify(g.route)?null:r;
}
// When an actual damaging volley lands shortly before a planned escape,
// advance that *existing* movement instead of nudging the previous target.
// Preserve all coordinates, route order, and stage design. A large measured
// peak distinguishes this from ordinary low-level chip damage.
function anticipateDodge(g,variant=0){
 if(!Array.isArray(g?.route)||g.route.length<3||g.flags?.length!==1||g.flags[0]!=="PLAYTEST_HP_MARGIN")return null;
 const source=(g.evidence?.sources??[]).filter(s=>Number.isInteger(s.tick)&&s.peak>=20).sort((a,b)=>b.peak-a.peak)[0];
 if(!source)return null;
 const i=g.route.findLastIndex(p=>p[0]<=source.tick);
 if(i<1||i+1>=g.route.length||g.route[i+1][0]-source.tick>90)return null;
 const r=structuredClone(g.route),t=Math.max(r[i][0]+1,source.tick-[12,24,36][variant%3]);
 if(t>=r[i+1][0]||t>=source.tick)return null;
 r[i+1][0]=t;return r;
}
// A safe hold can be broken by measured crossfire, not simply more HP or
// turret damage. Keep every existing entry slot and encounter count.
function staticCandidate(d,witness,round=0){
 if(!witness?.won||!Number.isFinite(witness.x)||!Number.isFinite(witness.y))return null;
 const q=structuredClone(d),ordinary=q.waves.filter(w=>!w.screenPattern&&!["tank","boss"].includes(w.type));
 const total=ordinary.reduce((n,w)=>n+w.count,0),ranged=ordinary.filter(w=>w.type==="clown").reduce((n,w)=>n+w.count,0);
 const [count,distance]=[[2,350],[4,350],[6,350],[3,350],[5,350],[4,420]][round%6];
 let budget=Math.min(count,Math.floor(total*.25)-ranged,36-q.waves.length);
 const eligible=ordinary.filter(w=>["walker","runner","animal"].includes(w.type)&&w.motion==="chase"&&w.attack==="native"&&w.entries?.length>=4);
 if(budget<1||!eligible.length)return null;
 const ranks=eligible.map((w,i)=>({w,i,dist:Math.min(...w.entries.map(e=>Math.abs(Math.hypot(e[1]-witness.x,e[2]-witness.y)-distance)))})).sort((a,b)=>a.dist-b.dist||a.i-b.i);
 const chosen=new Set(ranks.slice(0,budget).map(x=>x.w));let changed=false;
 q.waves=q.waves.flatMap(w=>{
  if(!chosen.has(w)||budget<=0)return [w];
  const target=distance,entry=w.entries.slice().sort((a,b)=>Math.abs(Math.hypot(a[1]-witness.x,a[2]-witness.y)-target)-Math.abs(Math.hypot(b[1]-witness.x,b[2]-witness.y)-target)||a[0]-b[0])[0];
  const remain=w.entries.filter(e=>e!==entry);budget--;changed=true;
  return [{...w,tick:remain[0][0],count:remain.length,entries:remain},{...w,type:"clown",tick:entry[0],count:1,entries:[entry],intent:"measured static-position crossfire"}];
 }).sort((a,b)=>a.tick-b.tick);
 if(!changed)return null;q.revision=(q.revision??1)+1;return q;
}
module.exports={applicable,candidate,mixedActor,jointCandidate,routeRepair,anticipateDodge,staticCandidate};
