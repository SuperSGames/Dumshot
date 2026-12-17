'use strict';
const a=require('node:assert/strict');
const PROBE_ROTATIONS=Object.freeze(['rapid-first','power-first']);
function probeShopPlan(policy,step){
 a(Number.isInteger(step)&&step>=0,'invalid purchase step');
 if(policy==='pistol-skills')return {skill:step%2?'rapid':'power',side:step%2};
 const first=policy==='rapid-first'?'rapid':policy==='power-first'?'power':null;
 a(first,'unsupported rotating policy');
 const other=first==='rapid'?'power':'rapid';
 return {skill:step%3===2?other:first,side:policy==='rapid-first'?1-step%2:step%2};
}
module.exports={probeShopPlan,PROBE_ROTATIONS};
