'use strict';
const t=require('node:test'),a=require('node:assert/strict'),{mobilePressure}=require('./mobile-pressure.cjs');
const donor={spawns:[[700,'clown',430,265,{motion:'straight',heading:180,aimMode:'track',speedFactor:1.6,activeSeconds:1.55,attack:'aimed',windup:.74,damageFactor:9}]]};
const contrast={disposition:'diagnostic-only',reason:'OBSERVED_PAIRED_CONTRAST',shared:[{key:'enemy-1-700',idleHp:[42,77]}]};
const stage={spawns:[[350,'walker',-16,150],[500,'walker',430,260],[930,'animal',430,330],[970,'runner',-16,420],[1400,'tank',205,170,{motion:'stationary',group:'one',aimMode:'track',windup:1.1,attack:'fan',damageFactor:.44,hpMultiplier:5}]]};
const required={status:'REQUIRED_PRESSURE_ONLY',disposition:'not-installable',outcomes:[{policy:'save',active:'lost', observedContactPressure:[{tick:1210,spawnIndexes:[2,3],weight:20}]},{policy:'pistol-skills',idle:'won',idleAttribution:{sources:[{source:'enemy-5-1400-2',kind:'projectile',hpRemoved:51}]}}]};
t('promotes an observed geometry using target-native damage and conserves ordinary type counts/timing',()=>{
 const out=mobilePressure(stage,required,donor,contrast);a(out.length);for(const c of out){
  a.equal(c.definition.spawns[4][4].damageFactor,.44);a.equal(c.definition.spawns[4][4].hpMultiplier,5);
  a.equal(c.definition.spawns[4][4].windup,1.1);a.equal(c.definition.spawns[4][4].motion,'straight');a.equal(c.definition.spawns[4][4].attack,'fan');
  a.deepEqual(c.definition.spawns.map(r=>r[0]),stage.spawns.map(r=>r[0]));
  a.deepEqual(c.definition.spawns.map(r=>r[1]).sort(),stage.spawns.map(r=>r[1]).sort());
 }
});
t('refuses reusing a failed donor or a target without observed stationary contrast',()=>{
 a.deepEqual(mobilePressure(stage,required,donor,{...contrast,shared:[]}),[]);
 const s=structuredClone(required);s.outcomes[1].idle='lost';a.deepEqual(mobilePressure(stage,s,donor,contrast),[]);
});
