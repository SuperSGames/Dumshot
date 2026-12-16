'use strict';
/* Opt-in native 1-1 comparison. Never writes checkpoints, saves, or game source. */
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),crypto=require('node:crypto');
const {loadCore,root}=require('../stage-core.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const hash=x=>sha(JSON.stringify(x));
const round=x=>Number(Number(x).toFixed(2));
const sec=t=>round(t/60);
const stage='1-1', supported=new Set(['5.39','5.41','5.42','5.43']), maxAuthoredTicks=3600;
const normalEnds=['hit','blocked','expired','offscreen'];
function instrument(html,{requireFinale=true}={}){
 const one=(key,value)=>{a.equal(html.split(key).length,2,'Unknown native phase/feel probe anchor: '+key.slice(0,90));html=html.replace(key,()=>value);};
 const phase='if(g.galagaReadyAt==null){', tail='}if(g.tick<g.galagaReadyAt)break;';
 if(requireFinale||html.includes(phase)||html.includes(tail)){
  one(phase,phase+'g.labPhaseFeel?.("phase-before",g);');
  one(tail,'g.labPhaseFeel?.("phase-after",g);'+tail);
 }
 const barrel='g.obstacles=g.obstacles.filter(z=>z!==o);g.barrelBlasts=';
 one(barrel,'g.labPhaseFeel?.("destroy-barrel",g,o);'+barrel);
 const turret='if(turret.hp<=0){';
 one(turret,turret+'g.labPhaseFeel?.("destroy-turret",g,turret);');
 const impact='if(e.hp>0){const size=(b.critical?125';
 one(impact,'if(e.hp>0){g.labPhaseFeel?.("enemy-survives-hit",g,e);const size=(b.critical?125');
 const death='for(const e of g.enemies)if(e.hp<=0){emitFX(g,"death"';
 one(death,'for(const e of g.enemies)if(e.hp<=0){g.labPhaseFeel?.("enemy-kill",g,e);emitFX(g,"death"');
 const fx='g.fx.push({kind,x,y,age:0,life,id:++g.fxId,...opts});';
 one(fx,fx+'g.labPhaseFeel?.("fx",g,g.fx.at(-1));');
 return html;
}
function reconcile(events,phaseIds,terminalIds){
 const launches=new Set(events.filter(e=>e.event==='launch').map(e=>e.id));
 const ended=new Map(events.filter(e=>normalEnds.includes(e.event)).map(e=>[e.id,e.event]));
 const gone=new Set(phaseIds), terminal=new Set(terminalIds);
 let unknown=[],phase=0,liveAtEnd=0,normal=Object.fromEntries(normalEnds.map(k=>[k,0]));
 for(const id of launches){
  if(ended.has(id))normal[ended.get(id)]++;
  else if(gone.has(id))phase++;
  else if(terminal.has(id))liveAtEnd++;
  else unknown.push(id);
 }
 return {launched:launches.size,normal,phase,liveAtEnd,unknown};
}
function laneGeometry(C,g,lines,{y=229,ticks,bulletRadius=5}){
 if(!Array.isArray(lines)||!lines.length)return {intersections:0,reachableSafe:0,widestClearance:null,checked:[],note:'no warning geometry'};
 const cross=lines.flatMap(l=>{
  if(l.toY===l.y)return [];
  const t=(y-l.y)/(l.toY-l.y);
  return t>=0&&t<=1?[l.x+t*(l.toX-l.x)]:[];
 });
 const candidate=[80,107,137,161,183,207,232,262,287,314,334];
 const checked=candidate.map(x=>{
  const open=C.visibleSegment(g,g.x,g.y,x,y,15);
  const reachable=open&&Math.hypot(x-g.x,y-g.y)<=g.stats.speed*ticks/60;
  // Width at this cut only: not a future moving-player collision prediction.
  const margin=cross.length?Math.min(...cross.map(q=>Math.abs(x-q)))-(15+bulletRadius):null;
  return {x,open,reachable,margin:margin==null?null:round(margin),safe:reachable&&margin!=null&&margin>0};
 });
 const choice=checked.filter(x=>x.safe).sort((x,y)=>y.margin-x.margin);
 return {y,intersections:cross.length,reachableSafe:choice.length,widestClearance:choice[0]?.margin??null,checked,
  recommendedX:choice[0]?.x??null,note:'sampled straight move by firing time, at one horizontal cut; confirm with actual impacts'};
}
function catalogNames(html){
 const paths=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)(?:\?[^"]*)?"\s*><\/script>/g)].map(m=>m[1]);
 a(paths.length>0&&paths.length===new Set(paths).size,'Missing or repeated native catalog files');return paths;
}
function acquire(names,roots){
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 return names.map(name=>{
  const pathname=roots.map(root=>path.join(root,name)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
  a(pathname,'Missing catalog asset: '+name);
  const bytes=fs.readFileSync(pathname),s=bytes.toString('utf8').trimEnd();
  a(s.startsWith(prefix)&&s.endsWith(');'),'Unexpected catalog format: '+name);
  const rows=JSON.parse(s.slice(prefix.length,-2));a(Array.isArray(rows));
  return {name,sha256:sha(bytes),rows};
 });
}
function core(html,catalog){
 const prior=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 try{
  Object.defineProperty(globalThis,'DumshotCatalog506',{configurable:true,writable:true,value:catalog.flatMap(x=>x.rows)});
  const c=loadCore(html);a(supported.has(c.version),'Untested native hook contract version '+c.version);a(c.playtestHasCatalog);
  return c;
 }finally{
  delete globalThis.DumshotCatalog506;if(prior)Object.defineProperty(globalThis,'DumshotCatalog506',prior);
 }
}
const fxNames={zombieHit:'nonlethalEnemyFx',death:'deathPopFx',damage:'normalNumberFx',crit:'criticalNumberFx'};
function newCounter(){return {count:0,firstTick:null};}
function inc(e,t){e.count++;if(e.firstTick===null)e.firstTick=t;}
function renderProfile(html){
 const clean=html.includes('if(clean&&f.kind==="damage")continue;')&&html.includes('clean&&f.kind==="zombieHit"?Math.min(59,');
 return clean?{normalDamageNumbers:'filtered from renderer',nonlethalMaxSpritePx:59}
 :{normalDamageNumbers:'native code has no intro filter',nonlethalMaxSpritePx:null};
}
function shotState(g){
 return [g.tick,g.result,g.x,g.y,g.hp,g.kills,g.earned,g.distance,g.spawnIndex,g.galagaReadyAt??null,g.bossKilled,g.barrelBlasts??0,
  g.enemies.map(x=>[x.uid,x.hp,x.x,x.y,x.volleyIndex]),g.turrets.map(x=>[x.id,x.hp,x.warning,x.parked??false]),
  g.obstacles.map(x=>[x.kind,x.col,x.row]),g.shots.map(x=>[x.x,x.y,x.life,x.damage]),g.hostile.map(x=>[x.id,x.x,x.y,x.life]),
  g.fx.map(x=>[x.kind,x.id,x.x,x.y,x.age,x.size]),g.trace];
}
function run(C,html,input,{probed=true,game=null,step=C.step,limit=maxAuthoredTicks}={}){
 let g=game;
 if(!g){
  const s=C.blank();s.seed=input.seed;
  const n=C.atlasGrow(s.seed,12).items.find(x=>x.n.displayId===stage)?.n;
  a(n,'Stage 1-1 was not found on this map');
  g=C.start(s,'stage',n);a.equal(g.node?.displayId,stage);g.trace=[];
 }
 let phaseRaw=null,phase=null,destruction={barrel:[],turret:[]},bossId=null,warnings=[],cursor=0,idx=0,snaps=new Map;
 const pressure={samples:0,occupiedSamples:0,nearEnemyTotal:0,peakNearEnemies:0,peakNearBullets:0};
 let measuredDistance=0,lastX=g.x,lastY=g.y;
 const effects=Object.fromEntries(['enemySurvivesHit','enemyKills',...Object.values(fxNames)].map(k=>[k,newCounter()]));
 const flag=(name,t)=>{if(Number.isInteger(t)&&t>=0&&!snaps.has(name))snaps.set(name,{name,tick:t,seconds:sec(t)});};
 const prop=o=>{const q=C.obstacleRect(g,o);return {kind:o.kind,col:o.col,row:o.row,visible:q.y<680&&q.y+q.h>0};};
 const tur=t=>{const y=C.turretCenter(g,t).y,active=t.hp>0&&!t.parked&&g.tick>=t.startTick&&g.tick<=t.endTick&&y>=C.TILE/2&&y<=680-C.TILE/2;
  return {id:t.id,kind:t.kind,col:t.col,row:t.row,hp:t.hp,visible:y>=0&&y<=680,active,parked:Boolean(t.parked),warning:Boolean(t.warning),endTick:t.endTick};};
 const live=b=>b.life>0&&!b.ended;
 const bullet=b=>({id:b.id,source:b.source,x:round(b.x),y:round(b.y),life:round(b.life)});
 if(probed) Object.defineProperty(g,'labPhaseFeel',{value:(kind,game,data)=>{
  if(kind==='phase-before'){
   a.equal(phaseRaw,null,'Repeated finale transition');
   phaseRaw={tick:game.tick,objects:game.obstacles.map(o=>[o,prop(o)]),turrets:game.turrets.map(t=>[t,tur(t)]),
    hostile:game.hostile.filter(live).map(b=>[b,bullet(b)]),x:game.x,y:game.y,distance:game.distance};
  }else if(kind==='phase-after'){
   a(phaseRaw,'Missing raw handoff');const before=phaseRaw,bx=new Set(game.obstacles),bt=new Set(game.turrets),bb=new Set(game.hostile.filter(live));
   const gone=(entries,set)=>entries.filter(([b])=>!set.has(b)).map(([,info])=>info);
   phase={tick:game.tick,seconds:sec(game.tick),distance:round(game.distance),before:{objects:before.objects.length,
      visibleObjects:before.objects.filter(([,x])=>x.visible).length,turrets:before.turrets.length,activeTurrets:before.turrets.filter(([,x])=>x.active).length,hostile:before.hostile.length},
     after:{objects:bx.size,turrets:bt.size,activeTurrets:game.turrets.filter(x=>tur(x).active).length,hostile:bb.size},
     removed:{objects:gone(before.objects,bx),turrets:gone(before.turrets,bt),hostile:gone(before.hostile,bb)},
     parked:before.turrets.filter(([t,id])=>bt.has(t)&&!id.parked&&t.parked).map(([t])=>tur(t)),
     scriptedCoverCue:game.galagaCoverBreak?.at===game.tick?prop(game.galagaCoverBreak.obstacle):null};
   flag('phase-pre',game.tick-1);flag('phase-post',game.tick);flag('phase-12-ticks-later',game.tick+12);
  }else if(kind==='destroy-barrel'){
   destruction.barrel.push({tick:game.tick,...prop(data)});flag('real-barrel-blast',game.tick+4);
  }else if(kind==='destroy-turret'){
   const base=game.obstacles.filter(o=>o.kind==='turret_base'&&o.col===data.col&&o.row===data.row).map(prop);
   destruction.turret.push({tick:game.tick,...tur(data),base});flag('real-turret-destruction',game.tick+3);
  }else if(kind==='enemy-survives-hit'){
   inc(effects.enemySurvivesHit,game.tick);flag('nonlethal-hit',game.tick+2);
  }else if(kind==='enemy-kill'){
   inc(effects.enemyKills,game.tick);flag('enemy-kill',game.tick+4);
  }else if(kind==='fx'&&Object.hasOwn(fxNames,data.kind))inc(effects[fxNames[data.kind]],game.tick);
 }});
 let digest=crypto.createHash('sha256');
 while(!g.result&&g.tick<limit){
  while(input.rows[idx+1]&&input.rows[idx+1][0]<=g.tick)idx++;
  [,g.targetX,g.targetY]=input.rows[idx];
  step(g,C.TICK);
  measuredDistance+=Math.hypot(g.x-lastX,g.y-lastY);lastX=g.x;lastY=g.y;
  if(g.tick%12===0){
   const mob=g.enemies.filter(e=>e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680&&Math.hypot(e.x-g.x,e.y-g.y)<=130).length;
   const shots=g.hostile.filter(b=>live(b)&&Math.hypot(b.x-g.x,b.y-g.y)<=85).length;
   pressure.samples++;pressure.occupiedSamples+=+(mob>0||shots>0);pressure.nearEnemyTotal+=mob;
   pressure.peakNearEnemies=Math.max(pressure.peakNearEnemies,mob);pressure.peakNearBullets=Math.max(pressure.peakNearBullets,shots);
  }
  const boss=g.enemies.find(e=>e.type==='boss');
  if(boss&&!bossId){bossId=boss.uid;flag('boss-spawn',g.tick);}
  for(;cursor<g.trace.length;cursor++){
   const e=g.trace[cursor];
   if(e.source!==bossId||e.event!=='warning'||!boss)continue;
   const lines=C.firstTankTelegraph(g,boss);
   warnings.push({tick:e.tick,fireTick:e.fireTick,leadTicks:e.fireTick-e.tick,lines:lines?.length??0,
    geometry:laneGeometry(C,g,lines,{ticks:e.fireTick-e.tick,bulletRadius:boss.behavior.radius})});
   flag('boss-warning-'+warnings.length,g.tick);flag('boss-fire-'+warnings.length,e.fireTick+3);
  }
  // Include real time samples for equality with the uninstrumented control, not a different debug combat path.
  if(g.tick%120===0)digest.update(JSON.stringify(shotState(g))+'\n');
 }
 digest.update(JSON.stringify(shotState(g)));
 const terminal=g.hostile.filter(live).map(x=>x.id);
 const bossEvents=g.trace.filter(e=>bossId&&e.source===bossId);
 const launchGroups=new Map;
 for(const e of bossEvents.filter(e=>e.event==='launch')){if(!launchGroups.has(e.tick))launchGroups.set(e.tick,[]);launchGroups.get(e.tick).push(e);}
 const volleys=[...launchGroups].map(([tick,rows])=>({
  tick:Number(tick),seconds:sec(tick),launched:rows.length,hits:rows.filter(e=>bossEvents.some(f=>f.id===e.id&&f.event==='hit')).length,
  angles:rows.map(e=>round(e.angle)),warningLines:warnings.find(w=>w.fireTick===Number(tick))?.lines??null
 }));
 const close=bossEvents.filter(x=>normalEnds.includes(x.event)&&Number.isFinite(x.minClearance));
 const projectiles=reconcile(g.trace,(phase?.removed.hostile??[]).map(x=>x.id),terminal);
 const sources={};
 for(const e of g.trace){
  if(!['launch','warning','dash-warning','hit'].includes(e.event))continue;
  const k=(typeof e.source==='string'?e.source:'unknown');
  if(!Object.hasOwn(sources,k))Object.defineProperty(sources,k,{enumerable:true,value:{launch:0,warning:0,'dash-warning':0,hit:0}});
  sources[k][e.event]++;
 }
 return {input:{seed:input.seed,sha256:hash(input.rows),choice:input.choice},fingerprint:C.fingerprint(g.definition),
  result:g.result??'timed-out',tick:g.tick,seconds:sec(g.tick),kills:g.kills,earned:g.earned,hp:round(g.hp),phase,destruction,
  pressure:{samples:pressure.samples,occupiedFraction:round(pressure.occupiedSamples/Math.max(1,pressure.samples)),averageNearEnemies:round(pressure.nearEnemyTotal/Math.max(1,pressure.samples)),
   peakNearEnemies:pressure.peakNearEnemies,peakNearBullets:pressure.peakNearBullets,travelPx:round(measuredDistance)},threatSources:sources,effects:{...effects,renderer:renderProfile(html)},
  boss:{id:bossId,warnings,volleys,actualHits:bossEvents.filter(x=>x.event==='hit').length,closestResolvedClearance:close.length?round(Math.min(...close.map(x=>x.minClearance))):null,
    fate:reconcile(bossEvents,[],terminal)},projectiles,snapshots:[...snaps.values()].filter(x=>x.tick<=g.tick).sort((a,b)=>a.tick-b.tick),
  engineStateSha256:digest.digest('hex')};
}
function compare({files,assets=[root],seed=50,inputs='authored',integrity=false}){
 a(files?.length===2&&seed===50,'Use exactly two HTML builds and seed 50 for the intended tutorial fixture');
 const builds=files.map(file=>({file,html:fs.readFileSync(file,'utf8')}));
 const names=catalogNames(builds[0].html);a.deepEqual(catalogNames(builds[1].html),names,'Paired catalog manifest differs');
 const data=acquire(names,assets),engines=builds.map(b=>core(b.html,data));
 const reference=engines[0].stageData,next=engines[1].stageData;
 a.deepEqual(Object.keys(reference).sort(),Object.keys(next).sort(),'Paired stage catalog keys differ');
 const other=Object.keys(reference).filter(k=>k!==stage);
 for(const k of other)a.equal(hash(reference[k]),hash(next[k]),'Unrelated stage changed: '+k);
 a.equal(hash(engines[0].economyPolicy),hash(engines[1].economyPolicy),'Protected shared economy changed');
 a.deepEqual(reference[stage].route,next[stage].route,'Stage changed its authored input trace');
 a(['authored','fixed-side'].includes(inputs),'Unknown input policy');
 const rows=structuredClone(reference[stage].route);
 if(inputs==='fixed-side'){const from=2154;while(rows.at(-1)[0]>=from)rows.pop();rows.push([from,262,229],[2284,107,229]);}
 const opts={seed,rows,choice:inputs};
 const actual=builds.map(({file,html},i)=>{
  const Q=core(instrument(html),data);
  const result=run(Q,html,opts);
  if(integrity){
   const control=run(engines[i],html,opts,{probed:false});
   a.equal(result.engineStateSha256,control.engineStateSha256,'Probe changed the native result or sampled engine state');
  }
  return {file,version:engines[i].version,sha256:sha(html),...result,effectSourceInfluence:integrity?'identical-engine-state':'not-run'};
 });
 return {scope:'one local A/B feel diagnostic; not pass/fail, strict or final certification',stage,
  protected:{otherStageData:other.length,sharedEconomy:true,catalog:data.map(({name,sha256})=>({name,sha256})),sameInput:actual[0].input.sha256===actual[1].input.sha256},
  baseline:actual[0],candidate:actual[1]};
}
function compactPair(q){
 const describe=x=>({fingerprint:x.fingerprint,result:x.result,seconds:x.seconds,hp:x.hp,
  erased:{props:x.phase?.removed.objects.length??null,turrets:x.phase?.removed.turrets.length??null,activeTurrets:x.phase?.removed.turrets.filter(t=>t.active).length??null,hostile:x.phase?.removed.hostile.length??null},
  physical:{barrels:x.destruction.barrel.length,turrets:x.destruction.turret.length},parked:x.phase?.parked.length??null,
  normalEnds:x.projectiles.normal,terminalLive:x.projectiles.liveAtEnd,unknown:x.projectiles.unknown,
  volleys:x.boss.volleys.map(y=>y.launched),bossActualHits:x.boss.actualHits,
  safeWarningChoices:x.boss.warnings.map(w=>w.geometry.reachableSafe),
  nonlethalFx:x.effects.nonlethalEnemyFx.count,killEvents:x.effects.enemyKills.count,
  renderer:x.effects.renderer,snapshotTicks:Object.fromEntries(x.snapshots.map(x=>[x.name,x.tick]))});
 return {scope:q.scope,stage:q.stage,sameInput:q.protected.sameInput,otherDataUnchanged:q.protected.otherStageData,baseline:describe(q.baseline),candidate:describe(q.candidate)};
}
const kinds=['horde','formation','blast','barrage','boss'];
function packSuite({packs,bridge,integrity=false}){
 const B=require(path.resolve(bridge)),data=[];
 for(const family of kinds){
  const started=process.hrtime.bigint();
  try{
   const file=path.join(packs,family+'.json'),pack=JSON.parse(fs.readFileSync(file,'utf8'));
   const res=B.resolve(pack),program=B.buildRuntime(pack);
   const create=src=>new Function(src+';return {C,labBridge};')();
   const boundary='\nconst labBridge=(()=>';
   a.equal(program.split(boundary).length,2,'Unknown preview bridge runtime boundary');
   const at=program.indexOf(boundary);
   const {C,labBridge}=create(instrument(program.slice(0,at),{requireFinale:false})+program.slice(at));
   const g=labBridge.start();
   const {definition}=g;
   a(Array.isArray(definition.route)&&definition.route.length,'Pack has no fixed authored path');
   const input={seed:res.prep.state.seed,rows:structuredClone(definition.route),choice:'authored-pack'};
   const options={game:g,step:labBridge.step,limit:Math.ceil((definition.duration+45)/C.TICK)};
   const replay=run(C,res.src.html,input,options),raw=labBridge.report(g);
   if(integrity){
    const clean=create(program),controlGame=clean.labBridge.start();
    const control=run(clean.C,res.src.html,input,{...options,probed:false,game:controlGame,step:clean.labBridge.step});
    a.equal(replay.engineStateSha256,control.engineStateSha256,'Probe changed pinned preview native result or sampled combat');
    a.deepEqual(clean.labBridge.report(controlGame),raw,'Probe changed research profile metrics');
   }
   const {movement,formation,boss,barrage,objects,feel}=raw.metrics;
   // These extra witnesses only come from the existing profile that actually ran.
   const by=e=>Object.entries(e).reduce((n,[,v])=>n+(Number(v.steeringTicks)||0),0);
   const profile={
    movement:movement?{steeringTicks:by(movement.byType??{})}:null,
    formation:formation?{entries:formation.transitions?.entry??0,dives:formation.transitions?.dive??0,completedCycles:formation.completedCycles}:null,
    objects:objects?{blastEvents:objects.events.filter(e=>e.event==='blast'||e.event==='explode').map(x=>({tick:x.tick,id:x.id,event:x.event})),
      eventKinds:[...new Set(objects.events.map(x=>x.event))],explosions:objects.explosions??null}:null,
    barrage:barrage?{eventKinds:[...new Set(barrage.events.map(x=>x.event))],
      scheduled:barrage.events.filter(e=>e.event==='schedule').length,launched:barrage.events.filter(e=>e.event==='launch').length,
      cancelled:barrage.events.filter(e=>e.event==='cancel').length}:null,
    boss:boss?{phaseTicks:boss.phaseTicks,firstEvents:boss.events.filter(e=>['phase','warning','attack','launch'].includes(e.event)).slice(0,9)}:null,
    feel:feel?{kinds:Object.keys(feel.kinds??{})}:null};
   const previewEffects=g.labFeelProfile?labBridge.effects(g).length:null;
   data.push({family,pinned:{gameVersion:pack.gameVersion,engineRevision:pack.engineRevision,digest:pack.digest,compiled:pack.compiledDigest,
      sourceHtmlSha256:sha(res.src.html)},phaseEvidence:replay.phase?'source transition observed':definition.design?.galagaFinale===true?'no recognized transition observed':'not applicable: no 1-1 finale flag',
     profile,previewEffects,replay,integrity:integrity?'paired-control-match':'not-run',seconds:Number(process.hrtime.bigint()-started)/1e9});
  }catch(e){data.push({family,error:e.message,seconds:Number(process.hrtime.bigint()-started)/1e9});}
 }
 return {scope:'existing unapproved representative previews, not five generated stages or certified gameplay',familiesRequested:kinds.length,
  measured:data.filter(x=>!x.error).length,data};
}
if(require.main===module)try{
 const args=process.argv.slice(2);
 if(args[0]==='--packs'){
  args.shift();const packs=args.shift(),marker=args.shift(),bridge=args.shift();
  a(packs&&marker==='--bridge'&&bridge&&args.every(x=>x==='--json'||x==='--verify'),
   'node tools/stage-lab/phase-feel-ab.cjs --packs PACK_DIR --bridge EXACT_LAB/game-bridge.cjs [--verify] [--json]');
  const started=process.hrtime.bigint(),out=packSuite({packs,bridge,integrity:args.includes('--verify')});
  out.elapsedWallSeconds=Number(process.hrtime.bigint()-started)/1e9;
  if(!args.includes('--json'))out.data=out.data.map(r=>r.error?r:{family:r.family,version:r.pinned.gameVersion,phase:r.phaseEvidence,
   result:r.replay.result,simSeconds:r.replay.seconds,enemyKills:r.replay.kills,enemyHitFx:r.replay.effects.nonlethalEnemyFx.count,
   nativeBarrels:r.replay.destruction.barrel.length,nativeTurrets:r.replay.destruction.turret.length,
   projectiles:r.replay.projectiles,bossVolleys:r.replay.boss.volleys.map(v=>v.launched),nearby:r.replay.pressure,profile:r.profile,
   snapshots:r.replay.snapshots,integrity:r.integrity,wallSeconds:r.seconds});
  console.log(JSON.stringify(out,null,2));if(out.measured!==out.familiesRequested)process.exitCode=1;
 }else{
 a(args.length>=2,'node tools/stage-lab/phase-feel-ab.cjs BASELINE_HTML CANDIDATE_HTML [--assets ROOT]… [--verify] [--fixed-side] [--json]');
 const files=args.splice(0,2),assets=[], flags=new Set();
 while(args.length){
  const x=args.shift();
  if(x==='--assets'){a(args.length&&!args[0].startsWith('--'),'Specify asset root');assets.push(args.shift());}
  else {a(['--json','--verify','--fixed-side'].includes(x)&&!flags.has(x),'Unknown/duplicate flag: '+x);flags.add(x);}
 }
 const begin=process.hrtime.bigint();
 const result=compare({files,assets:[...assets,root],integrity:flags.has('--verify'),inputs:flags.has('--fixed-side')?'fixed-side':'authored'});
 const value=flags.has('--json')?result:compactPair(result);
 value.elapsedWallSeconds=Number(process.hrtime.bigint()-begin)/1e9;
 console.log(JSON.stringify(value,null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={compare,packSuite,compactPair,instrument,reconcile,laneGeometry,measureReplay:run,core,catalogNames,acquire};
