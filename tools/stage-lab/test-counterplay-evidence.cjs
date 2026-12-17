'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {evidenceFor,judgeCounterplay}=require('./counterplay-evidence.cjs');
const L={policy:'save',mode:'shortest',shopSeed:42,predecessors:['a']},P={policy:'pistol-skills',mode:'shortest',shopSeed:42,predecessors:['a']};
const loss={result:'lost',trace:[{event:'pressure-loss',tick:100,weight:12,spawnIndexes:[4,3,3]}]};
const threat=[{event:'warning',source:'t',tick:140,fireTick:171},{event:'launch',id:'b',source:'t',tick:171,speed:180,radius:6},{event:'hit',source:'t',id:'b',tick:206,minClearance:0}];
const triumph={result:'won',trace:threat};
const waited=threat.map(e=>e.event==='hit'?{...e,event:'expired',minClearance:12}:e);
t('pressure window and telegraphed emission come from separate mandatory replay outcomes',()=>{
 const v=evidenceFor([{...L,answer:loss,idle:loss},{...P,answer:triumph,idle:triumph}]);
 a.deepEqual(v.active.pressure[0],{spawnIndexes:[3,4],tick:100});
 a.deepEqual(v.idle.emissions[0],{source:'t',tick:171,warningTick:140,hit:true,blocked:false,clearance:0});
 a.deepEqual(evidenceFor([{...L,answer:loss,idle:{result:'won',trace:[]}}]).idle.emissions,[]);
 a.equal(evidenceFor([{...L,answer:loss,idle:loss}]),null);
});
t('do not qualify duplicate profile keys, missing policy or a stationary win',()=>{
 const required=[L,P];const win={result:'won',hp:50,max:100,trace:waited};
 const dead={result:'lost',trace:threat};
 a.equal(judgeCounterplay(required,[{...L,answer:win,idle:dead}],['t']).reason,'MISSING_OR_DUPLICATE_REQUIRED_ROW');
 a.equal(judgeCounterplay(required,[{...L,answer:win,idle:dead},{...P,answer:win,idle:dead},{...P,answer:win,idle:dead}],['t']).reason,'MISSING_OR_DUPLICATE_REQUIRED_ROW');
 a.equal(judgeCounterplay(required,[{...L,answer:win,idle:dead},{...P,answer:win,idle:win}],['t']).reason,'IDLE_NOT_STOPPED');
});
t('passing both profiles requires a recorded idle hit from the changed source',()=>{
 const win={result:'won',hp:50,max:100,trace:waited};
 const dead={result:'lost',trace:threat};
 const required=[L,P];
 a.equal(judgeCounterplay(required,[{...L,answer:win,idle:dead},{...P,answer:win,idle:dead}],['t']).pass,true);
 a.equal(judgeCounterplay(required,[{...L,answer:win,idle:dead},{...P,answer:win,idle:dead}],['missing']).reason,'NO_OBSERVED_CHANGED_ATTACK');
});
