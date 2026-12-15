'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(process.argv[2]??path.resolve(__dirname,'../../..')),mod=process.argv[3]??'baseline';
const req=f=>require(path.join(root,f));
const C=req('tools/stage-core.cjs').loadCore(),L=req('tools/stage-lab/lab-core.cjs'),R=req('tools/stage-lab/region-batch.cjs').factory(L),P=req('tools/stage-lab/design-priors.cjs'),econ=req('tools/stage-lab/economy.cjs');
const mapSeed=50, batch=R.init({mapSeed});
function make(id,variant=0){
 const stage=batch.stages.find(s=>s.displayId===id),pr=P.select(stage,variant,[]);
 const d=L.draftCandidate({...stage.settings,tuning:pr.tuning,seed:((stage.settings.seed??42)+104729*variant)%2147483648});
 const large=d.waves?.find(w=>w.screenPattern);
 if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}
 P.transferTiming(d,pr);
 return {key:'generated '+id+' v'+variant,draft:d,pr};
}
const fixtures=req('tools/stage-lab/reports/lab-edge-witness-fixtures-534.json').map(({stage,draft,scenario})=>({key:'fixture '+stage,draft,scenario}));
const cases=[...fixtures,make('1-3'),make('1-8'),make('1-14'),make('1-16')];
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
const digest=d=>crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex');
function trace(d,b,seed,mode){
 const state=econ.resolve(d.id,d.progression??{}).state;state.seed=seed;
 const g=C.verificationStart(state,d.id,b.definition),monitor=L.stuckMonitor(),limit=(d.duration+45)*60;
 g.labNoFX=true;let first=null,maxDrift=0,stuck=null,stuckGeometry=null;
 const snapshot=e=>{
  const nominal=C.stageDistance(b.definition,g.tick),r=e.type==='boss'?24:12;
  const nearby=g.obstacles.map(o=>{const q=C.obstacleRect(g,o);return {col:o.col,row:o.row,kind:o.kind,distance:Math.hypot(Math.max(q.x-e.x,0,e.x-q.x-q.w),Math.max(q.y-e.y,0,e.y-q.y-q.h))};}).filter(o=>o.distance<=r+36).sort((a,b)=>a.distance-b.distance).slice(0,4);
  return {tick:g.tick,bornTick:e.bornTick??null,type:e.type??'player',x:e.x,y:e.y,entryComplete:e.entryComplete??null,actual:g.distance,nominal,drift:nominal-g.distance,actualBlocked:e===g?C.blocked(g,e.x,e.y):C.blocked(g,e.x,e.y,r),nominalBlocked:e===g?C.blocked({...g,distance:nominal},e.x,e.y):C.blocked({...g,distance:nominal},e.x,e.y,r),nearby};
 };
 while(!g.result&&g.tick<limit){
  g.targetX=mode==='real-no-input'?g.x:207;
  g.targetY=mode==='real-no-input'?g.y:460;
  C.step(g,C.TICK);
  maxDrift=Math.max(maxDrift,C.stageDistance(b.definition,g.tick)-g.distance);
  if(!first){const e=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==='boss'?24:12));if(e)first=snapshot(e);}
  if(stuck=monitor(g)){const e=g.enemies.find(e=>e.uid===stuck.uid);if(e)stuckGeometry=snapshot(e);break;}
 }
 const result=stuck?'stuck':g.result??'timeout';
 return {seed,mode,tick:g.tick,result,hp:g.hp,kills:g.kills,escaped:g.escaped,overlap:!!first,firstOverlap:first,maxDrift,stuck,stuckGeometry,passed:!stuck&&!first&&result==='lost'&&g.hp<=0&&g.escaped===0};
}
const start=performance.now();
console.log(JSON.stringify({mod,root,engine:C.version,source:{index:hash('index.html'),lab:hash('tools/stage-lab/lab-core.cjs')},mapSeed}));
const selected=process.env.GEN002_CASE?cases.filter(x=>x.key===process.env.GEN002_CASE):cases;
for(const {key,draft:d,scenario,pr} of selected){
 if(process.env.GEN002_ONLY_LOCAL==='1'){ const r=L.screenCandidate(d,[]);console.log(JSON.stringify({key,local:{passed:r.passed,flags:r.flags,basic:r.basic&&{passed:r.basic.passed,flags:r.basic.flags,primary:r.basic.primary&&{passed:r.basic.primary.passed,seed:r.basic.primary.seed,hp:r.basic.primary.hp,reason:r.basic.primary.reason},minimum:r.basic.minimum&&{passed:r.basic.minimum.passed,seed:r.basic.minimum.seed,hp:r.basic.minimum.hp,reason:r.basic.minimum.reason}},baseline:r.baseline},elapsedMs:Math.round(performance.now()-start)}));continue;}
 const b=L.compile(d),spawn=L.spawnQuality(b.definition),density=L.densityQuality(d,b.definition),composition=L.requiredComposition(d,b.definition),state=econ.resolve(d.id,d.progression??{}).state;
 const row={key,id:d.id,draftSeed:d.seed,draftDigest:digest(d),preflight:!b.unsupported.length&&spawn.passed&&density.passed&&!composition.length,flags:[...b.unsupported,...spawn.flags,...density.flags,...composition],population:b.definition.spawns.length,objects:b.definition.obstacles.length,turrets:b.definition.turrets.length};
 const sc=scenario??{seed:1,mode:'real-no-input',minimum:false};
 const preview=L.previewIdle(d,scenario);
 row.preview={passed:preview.passed,seed:preview.seed,mode:preview.mode,result:preview.result,tick:preview.seconds===undefined?null:Math.round(preview.seconds*60),reason:preview.reason??null,hp:preview.hp??null,stuck:preview.stuck??null,overlap:preview.overlap??null,witness:preview.witness??null};
 row.trace=trace(d,b,preview.seed??sc.seed,preview.mode??sc.mode);
 row.elapsedMs=Math.round(performance.now()-start);
 console.log(JSON.stringify(row));
 if(process.env.GEN002_LOCAL==='1'){
  const q=pr?L.previewRoute(d,pr.probe??0)??d:d;
  const r=L.screenCandidate(q,[]);
  console.log(JSON.stringify({key,local:{passed:r.passed,flags:r.flags,basic:r.basic&&{passed:r.basic.passed,flags:r.basic.flags,primary:r.basic.primary&&{passed:r.basic.primary.passed,seed:r.basic.primary.seed,hp:r.basic.primary.hp,reason:r.basic.primary.reason},minimum:r.basic.minimum&&{passed:r.basic.minimum.passed,seed:r.basic.minimum.seed,hp:r.basic.minimum.hp,reason:r.basic.minimum.reason}},baseline:r.baseline},elapsedMs:Math.round(performance.now()-start)}));
 }
}
