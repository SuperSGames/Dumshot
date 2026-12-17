'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {probeShopPlan}=require('./profile-probe-plan.cjs');
t('rapid-first and power-first use the genuine purchase path in a distinct order',()=>{
 a.deepEqual(Array.from({length:3},(_,i)=>probeShopPlan('rapid-first',i).skill),['rapid','rapid','power']);
 a.deepEqual(Array.from({length:3},(_,i)=>probeShopPlan('power-first',i).skill),['power','power','rapid']);
 a.deepEqual(Array.from({length:3},(_,i)=>probeShopPlan('pistol-skills',i).skill),['power','rapid','power']);
 a.deepEqual(Array.from({length:3},(_,i)=>probeShopPlan('rapid-first',i).side),[1,0,1]);
 a.deepEqual(Array.from({length:3},(_,i)=>probeShopPlan('pistol-skills',i).side),[0,1,0]);
});
t('unknown policy and invalid steps fail explicitly',()=>{
 a.throws(()=>probeShopPlan('wat',0));a.throws(()=>probeShopPlan('rapid-first',-1));a.throws(()=>probeShopPlan('rapid-first',.4));
});
