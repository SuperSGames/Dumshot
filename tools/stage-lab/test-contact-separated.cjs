'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {separatedWindows}=require('./contact-separated.cjs');
const keys=['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'];
const manifest=Object.fromEntries(keys.map(k=>[k,'a'.repeat(64)]));
const digest='b'.repeat(64);
const row=(outcomes,source={...manifest,damageProbeSha256:digest})=>({status:'PROFILE_PROBE_ONLY',terminal:true,disposition:'not-installable',stage:'2-1',base:'abcd1234',source,outcomes});
const shot=(tick,more={})=>({source:'turret-9',tick,warningTick:tick-60,blocked:false,hit:true,clearance:0,...more});
const loss={policy:'skill',shopSeed:1,active:'lost',observedContactPressure:[{tick:900,weight:25,spawnIndexes:[14,15]}],activePressure:[{tick:1900,weight:60,spawnIndexes:[84,85]}]};
const conf={stage:'2-1',base:'abcd1234',manifest,contactDigest:digest};
test('only exact contacts and strictly later warned attack with an open missed ray',()=>{
 const winner={policy:'rapid-first',shopSeed:2,idle:'won',idleAttacks:[shot(700),shot(1030),shot(1030,{hit:false,clearance:55}),shot(1130),shot(1130,{hit:false,blocked:true,clearance:100})]};
 const k=separatedWindows([row([loss]),row([winner])],conf);
 a.equal(k.pairs.length,1);a.equal(k.pairs[0].attack.tick,1030);a.equal(k.pairs[0].contact.tick,900);a.equal(k.pairs[0].attack.openClearance,55);
});
test('legacy guessed separation is never mistaken for a proof',()=>{
 const win={policy:'rapid-first',shopSeed:2,idle:'won',idleAttacks:[shot(600),shot(600,{hit:false,clearance:35})]};
 a.equal(separatedWindows([row([loss]),row([win])],conf).reason,'NO_LATER_CLEAR_WARNING');
 a.equal(separatedWindows([row([loss],{...manifest}),row([win])],conf).reason,'NO_EXACT_CONTACT');
 a.throws(()=>separatedWindows([row([loss],{...manifest,htmlSha256:'e'.repeat(64)}),row([win])],conf),/source/);
});
