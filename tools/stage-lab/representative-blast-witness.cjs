'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),p=require('node:path'),crypto=require('node:crypto');
const Q=require('./blast-witness.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
function read(packs,bridge){
 const B=require(p.resolve(bridge)),report=JSON.parse(fs.readFileSync(p.join(packs,'report.json'))),
  R=require(p.join(p.dirname(p.resolve(bridge)),'research-v3.cjs')).factory({});
 return report.stages.map(s=>{
  const pack=JSON.parse(fs.readFileSync(p.join(packs,s.key+'.json'))),res=B.resolve(pack);
  return {B,s,pack,res,route:R.makeRoute(pack.draft,s.best.policy)};
 });
}
function run(src,route,{witness=false,given=null}={}){
 const {C,labBridge}=src; const g=given??labBridge.start(),o=witness?Q.observer():null;
 if(o)Object.defineProperty(g,'labBlastWitness',{value:o.event});
 const digest=crypto.createHash('sha256');let i=0,near=0,peakEnemy=0,peakBullets=0,nearSamples=0;
 function snap(){
  digest.update(JSON.stringify([g.tick,g.result,g.x,g.y,g.hp,g.kills,g.earned,g.escaped,g.spawnIndex,g.barrelBlasts,g.barrelKills,g.stats,
   g.enemies.map(e=>[e.uid,e.hp,e.x,e.y]),g.hostile.map(b=>[b.id,b.x,b.y,b.life]),g.obstacles.map(e=>[e.kind,e.col,e.row]),g.fx.map(e=>[e.id,e.kind,e.x,e.y,e.age]),g.trace])+'\n');
 }
 while(!g.result&&g.tick<7200){
  while(route[i+1]&&route[i+1][0]<=g.tick)i++;
  [,g.targetX,g.targetY]=route[i];labBridge.step(g,C.TICK);
  if(g.tick%12===0){
   nearSamples++;
   const n=g.enemies.filter(e=>e.hp>0&&e.y>=0&&e.y<=680&&Math.hypot(e.x-g.x,e.y-g.y)<=130).length;
   near+=n;peakEnemy=Math.max(peakEnemy,n);
   peakBullets=Math.max(peakBullets,g.hostile.filter(e=>!e.ended&&e.life>0&&Math.hypot(e.x-g.x,e.y-g.y)<=85).length);
  }
  if(g.tick%120===0)snap();
 }
 a(g.result,'bounded run did not reach a result');
 snap();return {hash:digest.digest('hex'),report:labBridge.report(g),earned:g.earned,barrels:g.barrelBlasts??0,
  near:{nearSamples,meanEnemy:+(near/nearSamples).toFixed(2),peakEnemy,peakBullets},witness:o?.read()??null};
}
function profile(g){
 const {formation:F,barrage:B,boss:O,movement:M}=g.report.metrics;
 return {formation:F&&{entry:F.transitions.entry,dive:F.transitions.dive,cycles:F.completedCycles},
  barrage:B&&{launch:B.launched,cycles:B.cycles},
  boss:O&&{phase:O.phaseTicks,volleys:O.volleys,bullets:O.bullets},
  profileIgnitions:g.report.metrics.objects?.events.filter(x=>['armed','blast'].includes(x.event))??[],
  movement:M&&Object.values(M.byType??{}).reduce((n,x)=>n+(x.steeringTicks??0),0)};
}
if(require.main===module){
 const [packs,bridge,out]=process.argv.slice(2);a(packs&&bridge&&out,'usage: node measure.cjs PACK_DIR GAME_BRIDGE RESULT_JSON');
 const begin=performance.now(),result=[];
 for(const {B,s,pack,res,route} of read(packs,bridge)){
  const raw=B.buildRuntime(pack),loader=r=>new Function(r+';return {C,labBridge};')();
  const start=performance.now(),clean=run(loader(raw),route),marked=run(loader(Q.instrument(raw)),route,{witness:true});
  a.equal(clean.hash,marked.hash,s.key);a.deepEqual(clean.report,marked.report,s.key);a.equal(clean.earned,marked.earned,s.key);
  for(const k of ['result','ticks','hp','kills','escaped'])a.equal(k==='hp'?+clean.report.hp.toFixed(2):clean.report[k],s.best[k],s.key+' '+k);
  a.equal(marked.barrels,marked.witness.blasts.length);
  const objects=marked.report.metrics.objects;
  if(objects){
   const b=marked.witness.blasts.filter(x=>x.kind==='profile'),hits=b.flatMap(x=>x.hits);
   a.equal(b.length,objects.exploded);a.equal(hits.filter(x=>x.killed).length,objects.enemyKills);
   a.ok(Math.abs(hits.reduce((n,x)=>n+x.hpRemoved,0)-objects.enemyDamage)<.0001);
  }
  const {report:r}=marked;marked.witness.summary.painted=null;
  result.push({key:s.key,pin:{engine:res.src.revision,html:sha(res.src.html),pack:pack.digest,input:sha(JSON.stringify(route)),build:pack.buildDigest,version:pack.gameVersion},policy:s.best.policy,
   controls:route.length,result:r.result,ticks:r.ticks,hp:r.hp,kills:r.kills,earned:marked.earned,near:marked.near,profile:profile(marked),witness:marked.witness,sameState:marked.hash,wallMs:Math.round(performance.now()-start)});
  console.log(JSON.stringify({...result.at(-1),witness:marked.witness.summary}));
 }
 fs.writeFileSync(out,JSON.stringify({scope:'pinned exact best input for each of five Phase Lab packs; not live 5.43, not general play, not final certification',enginePairRuns:result.length*2,wallMs:Math.round(performance.now()-begin),result},null,2));
}
module.exports={read,run};
