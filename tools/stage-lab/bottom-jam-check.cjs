'use strict';
// Diagnostic only: project normal player drag/camera on an already observed 60-tick clip.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{performance}=require('node:perf_hooks'),{parseArgs}=require('node:util');
const WINDOW=60,MIN_ESCAPE_SCROLL=12,MIN_ADVANCING_RUN=12;
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const insist=(ok,reason)=>{if(!ok)throw Error(reason);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const nodeOk=x=>typeof x==='string'&&/^\d{1,4}-\d{1,3}$/.test(x);
const assetRule=/^assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js$/;
function get(root,expected){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),htmlSha256=sha(html);
 if(expected)insist(expected.htmlSha256===htmlSha256,'stale-html');
 const names=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g)].map(m=>m[1]);
 insist(names.length>0&&names.length<=12&&new Set(names).size===names.length&&names.every(x=>assetRule.test(x)),'unknown-catalog-layout');
 const assets=names.map(x=>[x,fs.readFileSync(path.join(root,x),'utf8')]);
 const catalogSha256=digest(assets.map(([n,b])=>[n,sha(b)]));
 if(expected)insist(expected.catalogSha256===catalogSha256,'stale-catalog');
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...',rows=[];
 for(const [,source] of assets){
  const body=source.trimEnd();
  insist(body.startsWith(prefix)&&body.endsWith(');'),'unknown-catalog-format');
  const parsed=JSON.parse(body.slice(prefix.length,-2));
  insist(Array.isArray(parsed),'unknown-catalog-format');
  rows.push(...parsed);
 }
 const native=html.split('<script>')[1]?.split('})();(function mount(C)')[0];
 const anchor='return {playtestHasCatalog:';
 insist(native?.split(anchor).length===2&&native.split('function scrollPlayer(g,scroll,budget)').length===2
     &&native.split('function movePlayerDirect(g,tx,ty)').length===2
     &&native.split('function maskPoint(g,o,x,y,r)').length===2
     &&native.includes('const scroll=scrollPlayer(g,locked?0:g.scrollSpeed*dt,g.stats.speed*dt);g.moveBudget=Math.max(0,g.stats.speed*dt-Math.hypot(g.x-oldPlayer.x,g.y-oldPlayer.y))')
     &&native.includes('Math.atan2(dy,dx);movePlayerDirect(g,g.targetX,g.targetY);'),'unsupported-core-layout');
 // Only export private helpers from the trusted, hash-pinned input core in memory.
 // No runtime/game file is altered, and no alternate collision formulas are used.
 const patched=native.replace(anchor,'return {playerScroll:scrollPlayer,playerMove:movePlayerDirect,playerBlockedBy:maskPoint,playtestHasCatalog:');
 const C=new Function('globalThis',patched+'})();return C;')({DumshotCatalog506:rows});
 insist(C.playtestHasCatalog&&C.TICK===1/60,'unsupported-player-core');
 return {C,htmlSha256,catalogSha256};
}
function describeFrom({C,htmlSha256,catalogSha256},node,override,expected){
 insist(nodeOk(node),'invalid-node-id');
 const def=override??C.stageData[node];
 insist(def&&Array.isArray(def.spawns)&&Array.isArray(def.obstacles),'unknown-definition');
 const identity={htmlSha256,catalogSha256,version:C.version,node,fingerprint:C.fingerprint(def),definitionSha256:digest(def)};
 if(expected)insist(Object.keys(identity).every(k=>identity[k]===expected[k]),'stale-definition-or-engine');
 return {C,def,identity};
}
function describe(root,node,override,expected){return describeFrom(get(root,expected),node,override,expected);}
const frame=g=>({tick:g.tick,x:g.x,y:g.y,distance:g.distance,slideSide:g.slideSide??0});
function startOk(s){
 return s&&Number.isInteger(s.tick)&&s.tick>=0&&finite(s.x,12,402)&&finite(s.y,650,668)
  &&finite(s.distance,0,1e5)&&[-1,0,1].includes(s.slideSide)&&finite(s.speed,5,1000);
}
function observe(E,s,targets){
 const {C,def,identity}=E,state=C.blank();state.seed=50;
 const g=C.verificationStart(state,identity.node,def);
 insist(s.tick+WINDOW<g.arenaTick,'expected-arena-camera-lock');
 Object.assign(g,{tick:s.tick,x:s.x,y:s.y,distance:s.distance,slideSide:s.slideSide,labNoFX:true});
 g.stats.speed=s.speed;
 let frozen=0,maxFrozen=0,lastAdvance=0,alt=0,blockers=[],checks=0;const t=performance.now();
 for(const [tx,ty] of targets){
  g.tick++;g.targetX=tx;g.targetY=ty;
  const before=g.distance,ox=g.x,oy=g.y,sp=g.stats.speed*C.TICK,delta=g.scrollSpeed*C.TICK;
  insist(delta>0&&sp>delta,'unsupported-motion-budget');
  // Reject locally relevant dynamic blockers. Their HP, death, or barrel
  // chain is intentionally not simulated by this no-combat projection.
  for(const o of g.obstacles){
   if(o.kind!=='barrel'&&o.kind!=='turret_base')continue;
   const r=C.obstacleRect(g,o);
   if(r.x<=ox+sp+12&&r.x+r.w>=ox-sp-12&&r.y<=oy+sp+12&&r.y+r.h+delta>=oy-48-sp-12)
    throw Error('dynamic-obstacle-near-witness');
  }
  const step=C.playerScroll(g,delta,sp);
  g.moveBudget=Math.max(0,sp-Math.hypot(g.x-ox,g.y-oy));
  if(Math.hypot(tx-g.x,ty-g.y)>.001)C.playerMove(g,tx,ty);
  checks++;
  if(step===0&&g.y>650){
   frozen++;maxFrozen=Math.max(maxFrozen,frozen);lastAdvance=0;
   if(frozen===1){
    const saved=g.distance;g.distance=before+delta;
    const objs=g.obstacles.filter(o=>C.playerBlockedBy(g,o,ox,oy,12));
    g.distance=saved;
    const permanent=objs.filter(o=>!['barrel','turret_base'].includes(o.kind));
    if(permanent.length)blockers=permanent.map(o=>({col:o.col,row:o.row,kind:o.kind}));
   }
  }else{
   frozen=0;lastAdvance=step>0?lastAdvance+1:0;
   if(lastAdvance>alt)alt=lastAdvance;
  }
 }
 return {end:frame(g),advancePx:g.distance-s.distance,maxFrozen,maxAdvancingRun:alt,staticBlockers:blockers,ticks:checks,ms:performance.now()-t};
}
function check({baseRoot,candidateRoot,witness,candidateDefinition}){
 const result={outcome:'indeterminate',scope:'observed-player-bottom-camera-witness-only',limit:WINDOW,base:null,candidate:null};
 try{
  insist(witness?.schema===1&&nodeOk(witness.node)&&witness.baseline?.node===witness.node&&witness.candidate?.node===witness.node,'invalid-witness-identities');
  const {start,targets,knownEnd}=witness;
  insist(startOk(start)&&knownEnd&&knownEnd.tick===start.tick+WINDOW,'invalid-hop-or-player-state');
  insist(Array.isArray(targets)&&targets.length===WINDOW&&targets.every(p=>Array.isArray(p)&&p.length===2&&finite(p[0],0,414)&&finite(p[1],0,549.9999)),'missing-or-nonactive-drag');
  result.start=start;
  const A=describe(baseRoot,witness.node,null,witness.baseline),B=describe(candidateRoot,witness.node,candidateDefinition,witness.candidate);
  result.base={identity:A.identity}; result.candidate={identity:B.identity};
  const before=observe(A,start,targets);
  result.base.trace=before;
  insist(same(before.end,knownEnd)&&before.maxFrozen===WINDOW&&before.advancePx===0&&before.staticBlockers.length>0,'baseline-witness-not-reproduced');
  const after=observe(B,start,targets);
  result.candidate.trace=after;
  if(after.maxFrozen===WINDOW&&after.advancePx===0&&after.staticBlockers.length){result.outcome='fail';result.reason='same-drag-still-pins-camera';}
  else if(after.advancePx>=MIN_ESCAPE_SCROLL&&after.maxAdvancingRun>=MIN_ADVANCING_RUN){result.outcome='escape';result.reason='same-drag-sustains-camera-advance';}
  else result.reason='movement-changed-without-clear-escape';
 }catch(error){result.reason=error.message;}
 return result;
}
function main(argv){
 const {values:v}=parseArgs({args:argv,options:{'sample':{type:'string'},'base-root':{type:'string'},'candidate-root':{type:'string'},
  'candidate-definition':{type:'string'},'describe':{type:'string'}}});
 const root=loc=>path.resolve(loc??path.join(__dirname,'../..'));
 const variant=v['candidate-definition']?JSON.parse(fs.readFileSync(v['candidate-definition'],'utf8')):null;
 if(v.describe){const d=describe(root(v['candidate-root']),v.describe,variant);console.log(JSON.stringify(d.identity,null,2));return;}
 insist(v.sample,'--sample <private or fixture JSON path> is required');
 const w=JSON.parse(fs.readFileSync(v.sample,'utf8'));
 // Do not emit the supplied movement tape or a user-save payload.
 const result=check({baseRoot:root(v['base-root']),candidateRoot:root(v['candidate-root']),witness:w,candidateDefinition:variant});
 console.log(JSON.stringify(result,null,2));
 process.exitCode=result.outcome==='escape'?0:result.outcome==='fail'?1:2;
}
if(require.main===module)try{main(process.argv.slice(2));}catch(error){console.log(JSON.stringify({outcome:'indeterminate',reason:error.message}));process.exitCode=2;}
module.exports={describe,describeFrom,loadSource:get,check,WINDOW};
