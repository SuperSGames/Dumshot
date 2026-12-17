'use strict';
const t=require('node:test'),a=require('node:assert/strict'),{portfolioQueue}=require('./portfolio-queue.cjs');
const p={disposition:'diagnostic-only',stages:[
 {stage:'2-1',kind:'ACTIVE_LOSS_AND_IDLE_WIN',paths:[{policy:'save',kind:'REPLAYED',active:'lost',idle:'lost'},{policy:'pistol-skills',kind:'REPLAYED',active:'won',idle:'won'}]},
 {stage:'2-2',kind:'PREDECESSOR_BLOCKED',paths:[{policy:'save',kind:'PREDECESSOR_BLOCKED',predecessors:['18-4']},{policy:'pistol-skills',kind:'REPLAYED',active:'won',idle:'lost'}]},
 {stage:'2-4',kind:'PREDECESSOR_BLOCKED',paths:[{policy:'save',kind:'PREDECESSOR_BLOCKED',predecessors:['18-4']}]},
 {stage:'2-6',kind:'PREDECESSOR_BLOCKED',paths:[{policy:'pistol-skills',kind:'PREDECESSOR_BLOCKED',predecessors:['15-0']}]}
],blockers:[{predecessor:'18-4',displayStage:'2-1',stages:['2-2','2-4']},{predecessor:'15-0',stages:['2-6']}]};
t('one task per upstream stage, no false combat failure on unreached targets',()=>{
 const r=portfolioQueue(p);a.equal(r.queue.length,2);a.equal(r.queue[0].stage,'2-1');
 a.deepEqual(r.queue[0].affects,['2-2','2-4']);a.deepEqual(r.queue[0].signals,['ACTIVE_LOSS','IDLE_WIN']);
 a.equal(r.queue[1].stage,null);a.deepEqual(r.recheckAfterRepair,['2-2','2-4','2-6']);a.equal(r.partialPassed[0].stage,'2-2');
});
t('does not merge unverified internal ID with similar displayed stage',()=>{
 const a0=structuredClone(p);delete a0.blockers[0].displayStage;a0.blockers[0].predecessor='2-1';
 a.equal(portfolioQueue(a0).queue.length,3);
});
t('keeps independently observed partial target failures without treating nonterminal idle as loss',()=>{
 const r0=structuredClone(p);r0.stages[2].paths.push({policy:'pistol-skills',kind:'NONTERMINAL',active:'lost',idle:null,activeCause:'HP_DEPLETED',idleCause:'ENEMIES_STILL_ALIVE'});
 const r=portfolioQueue(r0);
 a.equal(r.queue.length,2);
 a.deepEqual(r.partialObservedIssues,[{stage:'2-4',policy:'pistol-skills',active:'lost',idle:null,activeCause:'HP_DEPLETED',idleCause:'ENEMIES_STILL_ALIVE'}]);
});
