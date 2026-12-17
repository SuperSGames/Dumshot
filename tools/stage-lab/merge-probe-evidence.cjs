'use strict';
const a=require('node:assert/strict');
const keys=['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'];
const number=Number.isFinite;
const alternatives=new Set(['weapon','shotgun','rifle','split','skill','mixed','rapid-first','power-first']);
function mergeBoundScouts(reports,{stage,base,manifest}){
 a(reports.length>=1&&reports.length<=8,'expect 1–8 source-bound probe reports');
 const pressure=[],emissions=[],seen=new Set();
 for(const row of reports){
  a(row?.terminal===true&&row.status==='PROFILE_PROBE_ONLY'&&row.disposition==='not-installable','only supplemental probe evidence');
  a(row.stage===stage&&row.base===base,'report does not match the stage definition');
  a(keys.every(k=>/^[0-9a-f]{64}$/.test(manifest[k])&&row.source?.[k]===manifest[k]),'report belongs to a different replay source');
  a(Array.isArray(row.outcomes)&&row.outcomes.length<=12,'invalid supplemental outcome set');
  for(const q of row.outcomes){
   a(alternatives.has(q.policy)&&Number.isInteger(q.shopSeed),'mandatory or invalid policy cannot be loaded as supplemental evidence');
   const key=q.policy+'|'+q.shopSeed;a(!seen.has(key),'duplicate supplemental profile and seed');seen.add(key);
   if(q.active==='lost')for(const e of (Array.isArray(q.activePressure)?q.activePressure:[]).slice(0,8)){
    if(Number.isInteger(e.tick)&&e.tick>=0&&Array.isArray(e.spawnIndexes)&&e.spawnIndexes.length>=2&&e.spawnIndexes.length<=5&&e.spawnIndexes.every(Number.isInteger))pressure.push({tick:e.tick,spawnIndexes:[...new Set(e.spawnIndexes)],weight:number(e.weight)?e.weight:1});
   }
   if(q.idle==='won')for(const e of (Array.isArray(q.idleAttacks)?q.idleAttacks:[]).slice(0,28)){
    if(typeof e.source==='string'&&Number.isInteger(e.tick)&&Number.isInteger(e.warningTick)&&e.tick>e.warningTick)emissions.push({source:e.source,tick:e.tick,warningTick:e.warningTick,hit:e.hit===true,blocked:e.blocked===true,clearance:number(e.clearance)?e.clearance:null});
   }
  }
 }
 if(!pressure.length||!emissions.length)return null;
 pressure.sort((a,b)=>b.weight-a.weight||a.tick-b.tick);
 return {active:{result:'lost',pressure:pressure.slice(0,32)},idle:{result:'won',emissions:emissions.slice(0,64)}};
}
module.exports={mergeBoundScouts};
