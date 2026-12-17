'use strict';
const t=require('node:test'),a=require('node:assert/strict'),{growthPortfolio}=require('./growth-portfolio.cjs');
const source=Object.fromEntries(['htmlSha256','catalogSha256','runnerSha256','plannerSha256','diagnosticSha256','damageProbeSha256'].map(k=>[k,'a'.repeat(64)]));
const report=(stage,outcomes,failures=[])=>({stage,base:'abcdef01',source,terminal:true,status:'REQUIRED_PRESSURE_ONLY',disposition:'not-installable',outcomes,failures});
const o=(policy,active,idle)=>({policy,active,idle,idleDiagnosis:{cause:'HP_DEPLETED',tick:4}});
t('keeps target combat separate from predecessor blocks and incomplete terminal states',()=>{
 const rows=growthPortfolio([
  report('2-4',[o('pistol-skills','won','lost')],[{policy:'save',predecessor:'2-1',reason:'GROWTH_PATH_REPLAY_FAILED'}]),
  report('1-12',[o('save','won','lost'),o('pistol-skills','won','lost')]),
  report('1-18',[o('save','lost','lost'),o('pistol-skills','won','won')]),
  report('3-1',[o('save',null,'lost'),o('pistol-skills','won','lost')])
 ]);
 a.deepEqual(rows.stages.map(q=>q.kind),['PREDECESSOR_BLOCKED','MOTION_CONTRAST_OBSERVED','ACTIVE_LOSS_AND_IDLE_WIN','INCOMPLETE_TARGET']);
 a.deepEqual(rows.blockers,[{predecessor:'2-1',stages:['2-4']}]);a.equal(rows.targetMeasured,3);
});
t('will not merge covered results from different HTML, altered damage or duplicate tests',()=>{
 const row=report('1-2',[]);
 a.throws(()=>growthPortfolio([row,{...row}]),/duplicate/);
 a.throws(()=>growthPortfolio([row,{...row,stage:'1-3',source:{...source,htmlSha256:'b'.repeat(64)}}]),/mismatched/);
 a.throws(()=>growthPortfolio([{...row,status:'COUNTERFACTUAL_PRESSURE_ONLY'}]),/required/);
});
t('source-bound display aliases never guess which internal predecessor blocked the route',()=>{
 const r=report('2-2',[o('pistol-skills','won','lost')],[{policy:'save',predecessor:'18-4',reason:'GROWTH_PATH_REPLAY_FAILED'}]);
 const map={htmlSha256:source.htmlSha256,displayById:{'18-4':'2-1'}};
 a.equal(growthPortfolio([r],map).blockers[0].displayStage,'2-1');a.throws(()=>growthPortfolio([r],{...map,htmlSha256:'wrong'}),/alias source/);
});
