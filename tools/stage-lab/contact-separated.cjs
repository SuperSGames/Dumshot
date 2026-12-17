'use strict';
const a=require('node:assert/strict');
const keys=['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'];
const hash=/^[0-9a-f]{64}$/;
const integer=Number.isSafeInteger,num=Number.isFinite;
function separatedWindows(reports,{stage,base,manifest,contactDigest}){
 a(Array.isArray(reports)&&reports.length>=1&&reports.length<=8,'expect 1–8 reports');
 a(hash.test(contactDigest),'exact contact code digest is required');
 const contacts=[],attacks=[],profiles=new Set();
 for(const r of reports){
  a(r.status==='PROFILE_PROBE_ONLY'&&r.disposition==='not-installable'&&r.terminal===true,'requires read-only probe evidence');
  a(r.stage===stage&&r.base===base&&keys.every(k=>hash.test(manifest[k])&&r.source?.[k]===manifest[k]),'probe source mismatch');
  a(Array.isArray(r.outcomes)&&r.outcomes.length<=12,'invalid supplemental outcome set');
  for(const o of r.outcomes){
   const id=o.policy+'|'+o.shopSeed;
   a(typeof o.policy==='string'&&!['save','pistol-skills'].includes(o.policy)&&integer(o.shopSeed)&&!profiles.has(id),'invalid or duplicated supplemental profile');profiles.add(id);
   if(o.active==='lost'&&r.source.damageProbeSha256===contactDigest){
    for(const c of (o.observedContactPressure??[]).slice(0,8))if(integer(c.tick)&&c.tick>=0&&num(c.weight)&&c.weight>0&&
       Array.isArray(c.spawnIndexes)&&c.spawnIndexes.length>=2&&c.spawnIndexes.length<=5&&c.spawnIndexes.every(i=>integer(i)&&i>=0)&&
       new Set(c.spawnIndexes).size===c.spawnIndexes.length)contacts.push({...c,profile:id});
   }
   if(o.idle!=='won')continue;
   const groups=new Map();
   for(const e of (o.idleAttacks??[]).slice(0,28)){
    if(typeof e.source!=='string'||!integer(e.tick)||!integer(e.warningTick)||e.warningTick<0||
       e.tick-e.warningTick<32||e.blocked===true||!num(e.clearance))continue;
    const key=JSON.stringify([e.source,e.tick,e.warningTick]);
    const z=groups.get(key)??{source:e.source,tick:e.tick,warningTick:e.warningTick,hit:false,openClearance:0};
    if(e.hit===true)z.hit=true;
    if(e.hit===false)z.openClearance=Math.max(z.openClearance,e.clearance);
    groups.set(key,z);
   }
   attacks.push(...[...groups.values()].filter(x=>x.hit&&x.openClearance>=24).map(x=>({...x,profile:id})));
  }
 }
 const pairs=contacts.flatMap(contact=>attacks.filter(attack=>attack.warningTick>=contact.tick+30)
  .map(attack=>({contact,attack,gap:attack.warningTick-contact.tick}))).sort((x,y)=>y.contact.weight-x.contact.weight||x.gap-y.gap).slice(0,12);
 return {disposition:'diagnostic-only',pairs,reason:pairs.length?'HYPOTHESIS_ONLY':contacts.length?'NO_LATER_CLEAR_WARNING':'NO_EXACT_CONTACT',contactCount:contacts.length,attackCount:attacks.length};
}
module.exports={separatedWindows};
