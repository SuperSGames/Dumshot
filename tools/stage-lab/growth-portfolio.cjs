'use strict';
const a=require('node:assert/strict');
const {motionContrast}=require('./motion-contrast.cjs');
const KEYS=['htmlSha256','catalogSha256','runnerSha256','plannerSha256','diagnosticSha256','damageProbeSha256'];
const RECORD=new Set(['won','lost']), LABEL=/^\d+-\d+$/;
function growthPortfolio(reports,aliases=null){
 a(Array.isArray(reports)&&reports.length>=1&&reports.length<=100,'portfolio needs 1–100 unique targets');
 const src=reports[0]?.source, labels=new Set(), blockers=new Map();
 a(KEYS.every(k=>/^[0-9a-f]{64}$/.test(src?.[k])),'invalid source header');
 if(aliases)a(aliases.htmlSha256===src.htmlSha256&&aliases.displayById&&typeof aliases.displayById==='object','alias source mismatch');
 const display=id=>aliases&&Object.hasOwn(aliases.displayById,id)&&LABEL.test(aliases.displayById[id])?aliases.displayById[id]:null;

 const stages=reports.map(r=>{
  a(r?.terminal===true&&r.status==='REQUIRED_PRESSURE_ONLY'&&r.disposition==='not-installable'&&!r.experiment,'only required normal diagnostic report');
  a(KEYS.every(k=>r.source?.[k]===src[k]),'mismatched replay source in portfolio');
  a(LABEL.test(r.stage)&&typeof r.base==='string'&&!labels.has(r.stage),'invalid or duplicate stage');
  labels.add(r.stage);
  const paths=['save','pistol-skills'].map(policy=>{
   const rs=r.outcomes?.filter(x=>x.policy===policy)??[], errors=r.failures?.filter(x=>x.policy===policy)??[];
   a(rs.length<=1,'ambiguous required policy');
   const v=rs[0];
   const failedBefore=errors.filter(e=>typeof e.predecessor==='string'&&e.predecessor!==r.stage&&e.reason==='GROWTH_PATH_REPLAY_FAILED');
   if(!v&&failedBefore.length){
    for(const e of failedBefore){const set=blockers.get(e.predecessor)??new Set();set.add(r.stage);blockers.set(e.predecessor,set);}
    return {policy,kind:'PREDECESSOR_BLOCKED',predecessors:[...new Set(failedBefore.map(e=>e.predecessor))]};
   }
   return v?{policy,kind:RECORD.has(v.active)&&RECORD.has(v.idle)?'REPLAYED':'NONTERMINAL',active:v.active??null,idle:v.idle??null,
    activeCause:v.activeDiagnosis?.cause??null,idleCause:v.idleDiagnosis?.cause??null}:{policy,kind:'UNKNOWN'};
  });
  let kind='MOTION_CONTRAST_OBSERVED';
  if(paths.some(p=>p.kind==='PREDECESSOR_BLOCKED'))kind='PREDECESSOR_BLOCKED';
  else if(paths.some(p=>p.kind!=='REPLAYED'))kind='INCOMPLETE_TARGET';
  else{
   const failActive=paths.some(p=>p.active==='lost'), failIdle=paths.some(p=>p.idle==='won');
   if(failActive||failIdle)kind=failActive&&failIdle?'ACTIVE_LOSS_AND_IDLE_WIN':failActive?'ACTIVE_LOSS':'IDLE_WIN';
  }
  return {stage:r.stage,kind,paths,...(kind==='MOTION_CONTRAST_OBSERVED'?{shared:motionContrast(r).shared}:{})};
 });
 return {disposition:'diagnostic-only',targetMeasured:stages.filter(s=>s.paths.every(p=>p.kind==='REPLAYED'||p.kind==='NONTERMINAL')).length,stages,
  blockers:[...blockers].map(([predecessor,set])=>({predecessor,...(display(predecessor)?{displayStage:display(predecessor)}:{}),stages:[...set]}))};
}
if(require.main===module){
 const fs=require('node:fs');
 const flags=process.argv.slice(2),aliasFlags=flags.filter(x=>x.startsWith('--aliases='));a(aliasFlags.length<=1,'one alias manifest only');
 const inputs=flags.filter(x=>!x.startsWith('--aliases=')).map(f=>{
  const valid=fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse).filter(r=>r.terminal);
  a(valid.length===1,'one terminal diagnostic per file');return valid[0];});
 process.stdout.write(JSON.stringify(growthPortfolio(inputs,aliasFlags.length?JSON.parse(fs.readFileSync(aliasFlags[0].slice('--aliases='.length),'utf8')):null),null,2)+'\n');
}
module.exports={growthPortfolio};
