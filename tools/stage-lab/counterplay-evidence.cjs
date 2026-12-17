'use strict';
const finite=Number.isFinite;
const asArray=x=>Array.isArray(x)?x:[];
const key=r=>JSON.stringify([r.mode,r.policy,r.shopSeed,r.predecessors??r.route]);
function liveEmissions(events){
 const started=new Map(),fates=new Map(),warnings=new Map(),entries=[];
 for(const e of asArray(events)){
  if(!e||typeof e.source!=='string'||!finite(e.tick))continue;
  if(e.event==='warning'&&finite(e.fireTick)&&e.fireTick>e.tick)warnings.set(e.source+'|'+e.fireTick,e.tick);
  else if(e.event==='launch'&&e.id!=null&&finite(e.speed)&&e.speed>0&&finite(e.radius)&&e.radius>0)started.set(e.id,e);
  else if(['hit','blocked','expired','offscreen'].includes(e.event)&&e.id!=null)fates.set(e.id,e);
  else if(e.event==='zone'&&finite(e.range)&&e.range>0){
   const w=warnings.get(e.source+'|'+e.tick);if(w!=null)entries.push({source:e.source,tick:e.tick,warningTick:w,hit:e.hit===true,blocked:e.blocked===true,clearance:finite(e.clearance)?e.clearance:null});
  }
 }
 for(const [id,b] of started){
  const w=warnings.get(b.source+'|'+b.tick),f=fates.get(id);
  if(w==null||!f||f.source!==b.source||f.tick<b.tick)continue;
  entries.push({source:b.source,tick:b.tick,warningTick:w,hit:f.event==='hit',blocked:f.event==='blocked',clearance:finite(f.minClearance)?f.minClearance:null});
 }
 return entries;
}
function evidenceFor(rows){
 const active=rows.filter(r=>r.answer?.result==='lost'),idle=rows.filter(r=>r.idle?.result==='won');
 if(!active.length||!idle.length)return null;
 const pressure=active.flatMap(r=>asArray(r.answer.trace)).filter(e=>
  e.event==='pressure-loss'&&finite(e.tick)&&Array.isArray(e.spawnIndexes)&&e.spawnIndexes.every(Number.isInteger))
 .sort((a,b)=>(b.weight??0)-(a.weight??0)||a.tick-b.tick)
 .map(e=>({spawnIndexes:[...new Set(e.spawnIndexes)].sort((a,b)=>a-b),tick:e.tick})).filter(r=>r.spawnIndexes.length>1).slice(0,12);
 const emissions=idle.flatMap(r=>liveEmissions(r.idle.trace)).slice(0,100);
 return {active:{result:'lost',pressure},idle:{result:'won',emissions}};
}
function judgeCounterplay(required,rows,sources,{minHpRatio=.12}={}){
 if(!required.length||!['save','pistol-skills'].every(k=>required.some(r=>r.policy===k)))return {pass:false,reason:'MISSING_REQUIRED_POLICY'};
 const byKey=new Map();
 for(const r of rows){const id=key(r);if(byKey.has(id))return {pass:false,reason:'MISSING_OR_DUPLICATE_REQUIRED_ROW'};byKey.set(id,r);}
 const check=required.map(r=>byKey.get(key(r)));
 if(check.some(r=>!r))return {pass:false,reason:'MISSING_OR_DUPLICATE_REQUIRED_ROW'};
 if(check.some(r=>r.idle?.result!=='lost'))return {pass:false,reason:'IDLE_NOT_STOPPED'};
 if(check.some(r=>r.answer?.result!=='won'||!finite(r.answer.hp)||!finite(r.answer.max)||r.answer.max<=0||r.answer.hp/r.answer.max<minHpRatio))return {pass:false,reason:'ACTIVE_NOT_PROVEN'};
 const chosen=new Set(sources.filter(s=>typeof s==='string'));
 const idleHits=check.flatMap(r=>liveEmissions(r.idle.trace)).filter(e=>chosen.has(e.source)&&e.hit);
 const avoids=check.flatMap(r=>liveEmissions(r.answer.trace)).filter(e=>chosen.has(e.source)&&!e.hit&&!e.blocked&&finite(e.clearance)&&e.clearance>0);
 if(!idleHits.length||!avoids.length)return {pass:false,reason:'NO_OBSERVED_CHANGED_ATTACK'};
 return {pass:true,idleHits:idleHits.length,avoidances:avoids.length,checked:check.length};
}
module.exports={evidenceFor,judgeCounterplay,liveEmissions};
