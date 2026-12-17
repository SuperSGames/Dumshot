'use strict';
const a=require('node:assert/strict');
const LABEL=/^\d+-\d+$/;
const SIGNALS=new Set(['ACTIVE_LOSS','IDLE_WIN','ACTIVE_LOSS_AND_IDLE_WIN','INCOMPLETE_TARGET']);
function portfolioQueue(p){
 a(p?.disposition==='diagnostic-only'&&Array.isArray(p.stages)&&Array.isArray(p.blockers),'diagnostic portfolio required');
 const tasks=new Map(),targets=new Set(),partialPassed=[],partialObservedIssues=[];
 function task(id,stage){
  if(!tasks.has(id))tasks.set(id,{stage,internalIds:new Set(),affects:new Set(),signals:new Set()});
  return tasks.get(id);
 }
 for(const x of p.stages){
  a(LABEL.test(x.stage)&&!targets.has(x.stage),'duplicate or invalid target');targets.add(x.stage);
  if(SIGNALS.has(x.kind)){
   const q=task('display:'+x.stage,x.stage);
   if(x.kind==='ACTIVE_LOSS_AND_IDLE_WIN'){q.signals.add('ACTIVE_LOSS');q.signals.add('IDLE_WIN');}
   else q.signals.add(x.kind);
  }else if(x.kind==='PREDECESSOR_BLOCKED'){
   for(const s of x.paths??[]){
    if(s.kind==='REPLAYED'&&s.active==='won'&&s.idle==='lost')partialPassed.push({stage:x.stage,policy:s.policy});
    else if(['REPLAYED','NONTERMINAL'].includes(s.kind))partialObservedIssues.push({stage:x.stage,policy:s.policy,
      active:s.active??null,idle:s.idle??null,activeCause:s.activeCause??null,idleCause:s.idleCause??null});
   }
  }
 }
 for(const b of p.blockers){
  a(typeof b.predecessor==='string'&&Array.isArray(b.stages)&&b.stages.every(x=>targets.has(x)),'invalid predecessor block');
  const stage=LABEL.test(b.displayStage??'')?b.displayStage:null,id=stage?'display:'+stage:'internal:'+b.predecessor;
  const q=task(id,stage);q.internalIds.add(b.predecessor);for(const s of b.stages)q.affects.add(s);
 }
 const queue=[...tasks].map(([id,q])=>({...q,id,internalIds:[...q.internalIds],affects:[...q.affects].sort(),signals:[...q.signals]}))
  .sort((a,b)=>b.affects.length-a.affects.length||b.signals.length-a.signals.length||a.id.localeCompare(b.id));
 return {disposition:'diagnostic-only',queue,partialPassed,partialObservedIssues,recheckAfterRepair:[...new Set(queue.flatMap(x=>x.affects))].sort()};
}
if(require.main===module){
 const fs=require('node:fs');a(process.argv.length===3,'one portfolio file');
 process.stdout.write(JSON.stringify(portfolioQueue(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2)+'\n');
}
module.exports={portfolioQueue};
