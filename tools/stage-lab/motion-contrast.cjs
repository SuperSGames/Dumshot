'use strict';
const a=require('node:assert/strict');
const valid=x=>Number.isFinite(x)&&x>=0;
const PROFILES=['save','pistol-skills'];
function sourceKey(x){
 const enemy=/^(enemy-\d+-\d+)-\d+$/.exec(x??'');
 return enemy?.[1]??(/^turret-\d+$/.test(x??'')?x:null);
}
function complete(v){
 if(!Array.isArray(v?.sources)||!valid(v.totalHpRemoved)&&v.sourcesComplete!==true)return false;
 if(v.sources.some(x=>!valid(x.hpRemoved)))return false;
 return v.sourcesComplete===true||Math.abs(v.sources.reduce((n,x)=>n+x.hpRemoved,0)-v.totalHpRemoved)<=.06;
}
function motionContrast(report){
 a(report?.terminal===true&&report.status==='REQUIRED_PRESSURE_ONLY'&&report.disposition==='not-installable','need exact required, unaltered diagnostic');
 const fail=reason=>({disposition:'diagnostic-only',reason,shared:[]});
 const rows=PROFILES.map(p=>report.outcomes?.filter(r=>r.policy===p)??[]);
 if(rows.some(x=>x.length!==1))return fail('REQUIRED_POLICY_MISSING_OR_AMBIGUOUS');
 const pairs=rows.map(x=>x[0]);
 if(pairs.some(x=>x.active!=='won'||x.idle!=='lost'||x.idleDiagnosis?.cause!=='HP_DEPLETED'))return fail('MOTION_NOT_REQUIRED');
 if(pairs.some(x=>!complete(x.activeAttribution)))return fail('INCOMPLETE_ACTIVE_SOURCES');
 const threats=pairs.map(o=>{
  const applied=new Map(),confirmed=new Map();
  for(const e of o.idleAttribution?.sources??[]){
   const key=sourceKey(e.source);
   if(e.kind==='projectile'&&key&&valid(e.hpRemoved))applied.set(key,(applied.get(key)??0)+e.hpRemoved);
  }
  const active=new Set(o.activeAttribution.sources.filter(e=>e.kind==='projectile'&&e.hpRemoved>0).map(e=>sourceKey(e.source)));
  for(const e of o.idleAttacks??[]){
   const key=sourceKey(e.source);
   if(!key||active.has(key)||e.hit!==true||e.blocked===true||!valid(e.warningTick)||!valid(e.tick)||
      e.tick-e.warningTick<32||e.tick>o.idleDiagnosis.tick||(applied.get(key)??0)<16)continue;
   const p=confirmed.get(key)??{key,idleHp:applied.get(key),warnings:[]};
   p.warnings.push([e.warningTick,e.tick]);confirmed.set(key,p);
  }
  return [...confirmed.values()].sort((a,b)=>b.idleHp-a.idleHp);
 });
 const shared=threats[0].filter(t=>threats[1].some(x=>x.key===t.key)).map(t=>({key:t.key,idleHp:[t.idleHp,threats[1].find(x=>x.key===t.key).idleHp]}));
 return {disposition:'diagnostic-only',reason:shared.length?'OBSERVED_PAIRED_CONTRAST':'NO_SHARED_WARNED_CONTRAST',shared,
   threats:Object.fromEntries(PROFILES.map((p,i)=>[p,threats[i]]))};
}
module.exports={motionContrast};
