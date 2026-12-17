'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {inspectCombat}=require('./combat-diagnose.cjs');
const initial={hp:80,maxHp:100,tick:1900,spawnIndex:18,kills:15,escaped:0,result:null,enemies:[{type:'boss',hp:300},{type:'walker',hp:1}],definition:{spawns:Array(20),bossEncounter:true}};
t('death and escape are distinct even when both occur',()=>{
 a.equal(inspectCombat({...initial,hp:0,escaped:1,result:'lost'}).cause,'HP_DEPLETED');
 a.equal(inspectCombat({...initial,escaped:1,result:'lost'}).cause,'ENEMY_ESCAPED');
});
t('deadline distinguishes unspawned targets, live enemies and boss',()=>{
 a.equal(inspectCombat(initial).cause,'BOSS_STILL_ALIVE');
 a.equal(inspectCombat({...initial,enemies:[{type:'walker',hp:1}]}).cause,'WAVE_NOT_FINISHED');
 a.equal(inspectCombat({...initial,spawnIndex:20,bossKilled:true,enemies:[{type:'walker',hp:1}]}).cause,'ENEMIES_STILL_ALIVE');
});
t('movement and danger are evidence fields, not guessed damage sources',()=>{
 const r=inspectCombat(initial,{minHp:40,pathNearBlocked:7,damage:[{tick:18,x:22,y:44,weight:3},{tick:30,x:31,y:111,weight:25}]});
 a.deepEqual(r.hits[0],{tick:30,x:31,y:111,weight:25});a.equal(r.hpPct,80);a.equal(r.minHpPct,40);a.equal(r.pathNearBlocked,7);
});

t('movement-only search refuses any idle clear and needs a failed active run',()=>{
 const can=require('./combat-diagnose.cjs').movementSearchStatus;
 a.equal(can([{active:'lost',idle:'lost'},{active:'won',idle:'won'}]),'IDLE_CLEAR_REQUIRES_ENCOUNTER_CHANGE');
 a.equal(can([{active:'lost',idle:'lost'},{active:'won',idle:'lost'}]),'ROUTE_SEARCH_ELIGIBLE');
 a.equal(can([{active:'won',idle:'lost'}]),'ACTIVE_PROOF_PRESENT');
 a.equal(can([{active:'lost',idle:null}]),'IDLE_NOT_PROVEN');
 a.equal(can([]),'IDLE_NOT_PROVEN');
});
