'use strict';
const a=require('node:assert/strict'),test=require('node:test'),{motionContrast}=require('./motion-contrast.cjs');
const policy=(policy)=>({policy,active:'won',idle:'lost',idleDiagnosis:{cause:'HP_DEPLETED',tick:800},
 idleAttacks:[{source:'enemy-3-600-1',warningTick:600,tick:645,hit:true},{source:'turret-9',warningTick:630,tick:650,hit:true}],
 activeAttribution:{sources:[{source:'enemy-8-300-1',kind:'projectile',hpRemoved:12}],sourcesComplete:true,windows:[]},
 idleAttribution:{totalHpRemoved:100,sources:[{source:'enemy-3-600-1',hpRemoved:75,kind:'projectile'},{source:'turret-9',hpRemoved:25,kind:'projectile'}],windows:[]}
});
const base={status:'REQUIRED_PRESSURE_ONLY',terminal:true,disposition:'not-installable',outcomes:[policy('save'),policy('pistol-skills')]};
test('finds a shared warned source with actual idle damage, preserving noncausal interpretation',()=>{
 const x=motionContrast(base);a.deepEqual(x.shared,[{key:'enemy-3-600',idleHp:[75,75]}]);
 a.equal(x.reason,'OBSERVED_PAIRED_CONTRAST');a.equal(x.disposition,'diagnostic-only');
});
test('does not classify a stationary clear or silently use a truncated active source list',()=>{
 const r=structuredClone(base);r.outcomes[1].idle='won';
 a.equal(motionContrast(r).reason,'MOTION_NOT_REQUIRED');
 const y=structuredClone(base);delete y.outcomes[0].activeAttribution.sourcesComplete;
 a.equal(motionContrast(y).reason,'INCOMPLETE_ACTIVE_SOURCES');
 const z=structuredClone(base);z.outcomes[0].activeAttribution.sources=[{source:'enemy-3-600-7',kind:'projectile',hpRemoved:4}];
 a.deepEqual(motionContrast(z).shared,[]);
});
