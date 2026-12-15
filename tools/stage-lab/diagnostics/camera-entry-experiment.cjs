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

const begin=performance.now(), baselineRows=fs.readFileSync(process.env.GEN002_BASELINE_JSONL??'/tmp/dumshot-gen002-baseline.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.trace);
console.log(JSON.stringify({mod,root,engine:C.version,source:{index:hash('index.html'),lab:hash('tools/stage-lab/lab-core.cjs')},mapSeed}));
function shape(d,b){return {spawns:b.definition.spawns.map(s=>[...s.slice(0,2),...s.slice(4)]),turrets:d.turrets?.map(({col,row,...t})=>t),obstacles:d.obstacles?.map(({col,row,...o})=>o),route:d.route,loadout:d.loadout,progression:d.progression,waveCount:d.waves?.length,duration:d.duration};}
function geometrySummary(d,b){const sp=L.spawnQuality(b.definition),de=L.densityQuality(d,b.definition),co=L.requiredComposition(d,b.definition);return {passed:!b.unsupported.length&&sp.passed&&de.passed&&!co.length,flags:[...b.unsupported,...sp.flags,...de.flags,...co]};}
for(const {key,draft:d,scenario} of cases){
 if(process.env.GEN002_CASE&&key!==process.env.GEN002_CASE)continue;
 const old=baselineRows.find(r=>r.key===key), b=L.compile(d),sc=scenario??{seed:old.trace.seed,mode:old.trace.mode,minimum:false};
 const proposals=L.cameraEntryProposals(d,sc,Number(process.env.GEN002_ROUNDS??2));
 const before=proposals.before, summarize=t=>({keys:Object.keys(t??{}),passed:t?.passed,reason:t?.reason,result:t?.result,hp:t?.hp,seed:t?.seed,mode:t?.mode,seconds:t?.seconds,overlap:t?.overlap,stuck:t?.stuck,firstOverlap:t?.camera?.firstOverlap,terminalStuck:t?.camera?.terminalStuck,birthCollisions:t?.camera?.births?.filter(b=>b.actualBlocked),maxDrift:t?.camera?.maxDrift});
 console.log(JSON.stringify({key,scenario:sc,baselineDigestMatches:digest(d)===old.draftDigest,before:summarize(before),beforeMatchesBaseline:before.passed===old.trace.passed&&before.hp===old.trace.hp&&Math.round(before.seconds*60)===old.trace.tick&&before.result===old.trace.result&&before.overlap===old.trace.overlap,...(old.trace.passed?{allPreview:L.previewIdle(d)}:{}),proposals:proposals.proposals?.map(({kind,changes})=>({kind,changes})),conflicts:proposals.conflicts,elapsedMs:Math.round(performance.now()-begin)}));
 let idlePassed=0,localPassed=0,geometryPassed=0,selected=0;
 for(const p of proposals.proposals??[]){
  selected++;
  const q=p.draft,c=L.compile(q),g=geometrySummary(q,c),invariants=JSON.stringify(shape(q,c))===JSON.stringify(shape(d,b)),exact=trace(q,c,sc.seed,sc.mode);
  if(g.passed)geometryPassed++;if(exact.passed)idlePassed++;
  const patchTrace=L.previewCameraTrace(q,sc);const row={key,patchTrace:summarize(patchTrace),patchTraceMatches:patchTrace.passed===exact.passed&&patchTrace.hp===exact.hp&&Math.round(patchTrace.seconds*60)===exact.tick&&patchTrace.result===exact.result&&patchTrace.overlap===exact.overlap,operator:p.kind,proposal:selected,changes:p.changes,preflight:g,invariants,trace:exact,changedDigest:digest(q)!==digest(d),oldCollisionTick:old.trace.firstOverlap?.tick??null,oldCollisionHorizonReached:old.trace.firstOverlap?exact.tick>=old.trace.firstOverlap.tick:null,elapsedMs:Math.round(performance.now()-begin)};
  if(exact.passed&&g.passed&&invariants){
   const official=L.previewIdle(q,sc);
   const full=L.previewIdle(q);
   row.officialIdle=official;
   row.allPreviewIdle=full;
   if(official.passed&&full.passed){
    const local=L.screenCandidate(q,[]);
    row.local={passed:local.passed,flags:local.flags};if(local.passed)localPassed++;
   }
  }
  console.log(JSON.stringify(row));
 }
 console.log(JSON.stringify({key,count:selected,geometryPassed,idlePassed,localPassed,elapsedMs:Math.round(performance.now()-begin)}));
}
