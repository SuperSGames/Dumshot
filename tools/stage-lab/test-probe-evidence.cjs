'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {mergeBoundScouts}=require('./merge-probe-evidence.cjs');
const source=Object.fromEntries(['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'].map(k=>[k,'b'.repeat(64)]));
const cand=(policy,active,idle)=>({policy,shopSeed:42,active,idle,activePressure:[{tick:500,weight:15,spawnIndexes:[3,4]}],idleAttacks:[{source:'turret-1',tick:500,warningTick:460,hit:false,blocked:false,clearance:12}]});
const row=(outcomes)=>({source,stage:'2-1',base:'97592b37',status:'PROFILE_PROBE_ONLY',terminal:true,disposition:'not-installable',outcomes});
const merge=(rows)=>mergeBoundScouts(rows,{manifest:source,stage:'2-1',base:'97592b37'});
t('combines only recorded active losses and idle wins from source-bound probes',()=>{
 const d=merge([row([cand('skill','lost','lost')]),row([cand('power-first','won','won')])]);
 a.equal(d.active.pressure.length,1);a.equal(d.idle.emissions.length,1);
});
t('mismatched engine, stage definition and trace policy refuse before any replay',()=>{
 for(const mutant of [r=>({...r,stage:'2-2'}),r=>({...r,base:'00000000'}),r=>({...r,source:{...source,diagnosticSha256:'old'}}),r=>({...r,status:'AUDITED'}),r=>({...r,outcomes:[cand('save','lost','won')]})])
  a.throws(()=>merge([mutant(row([cand('skill','lost','lost')]))]));
});
t('duplicate profile seed does not count twice or fabricate missing evidence',()=>{
 const r=row([cand('weapon','won','lost')]);a.throws(()=>merge([r,r]),/duplicate/i);
 a.equal(merge([r]),null);
});
