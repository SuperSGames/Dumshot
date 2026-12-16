"use strict";
// Five independent design prototypes, all on the same sandbox node and starting equipment.
// No region checkpoint, production index, certification or player progression is written.
const L=require("./lab-core.cjs"),TL=require("./research-timeline.cjs"),FUN=require("./research-fun.cjs"),SD=require("./research-stage-diversity.cjs"),B=require("./game-bridge.cjs");
const C=TL.engine(),R=require("./research-v3.cjs").factory(C),Adaptive=require("./adaptive-balance.cjs");
const cp=x=>JSON.parse(JSON.stringify(x));
const recipes=[
 {key:"horde",name:"포위망 돌파",intent:"느린 좀비와 빠른 좀비를 몰아 빈 방향으로 돌파; 근접 압박과 대량 처치",seed:71201,duration:34,pattern:"pincer",terrain:"dirt",difficulty:3,turrets:1,routeStyle:"three-lane",tuning:{density:1.4,waveIntensity:1.24,spacing:12,cover:3,fireTempo:1.35}},
 {key:"formation",name:"편대 습격",intent:"상단 V 편대의 예고·이탈·복귀를 보고 옆으로 회피, 일반 추격과 구별",seed:71202,duration:30,pattern:"ambush",terrain:"grass",difficulty:3,turrets:2,routeStyle:"diagonal",tuning:{density:.85,waveIntensity:.85,cover:3,fireTempo:1.4}},
 {key:"blast",name:"폭발통 연쇄 골목",intent:"자동 사격과 접근 발동으로 적 무리를 폭발 반경에 유도; 자해 없음",seed:71203,duration:32,pattern:"corridor",terrain:"brick",difficulty:2,turrets:1,routeStyle:"depth-shift",tuning:{density:1.05,waveIntensity:1,cover:4,fireTempo:1.4}},
 {key:"barrage",name:"교차 탄막 도로",intent:"포탑 시간차 파동탄과 대형의 조준탄 사이에서 안전 방향 선택",seed:71204,duration:36,pattern:"crossfire",terrain:"asphalt",difficulty:3,turrets:4,routeStyle:"three-lane",tuning:{density:.85,waveIntensity:.85,cover:3,fireLanes:1,fireTempo:1.35}},
 {key:"boss",name:"호위대 지휘관",intent:"호위 추격을 처리하면서 상단 보스의 페이즈 전환, 증원, 부채꼴·방사 공격 대응",seed:71205,duration:36,pattern:"boss",terrain:"stone",difficulty:3,turrets:2,routeStyle:"diagonal",tuning:{density:.9,waveIntensity:.95,cover:3,arenaAt:.58,fireTempo:1.4}}
];
function barrelPair(def){const a=def.obstacles.filter(o=>o[4]!=="turret_base"),pairs=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const x=a[i],y=a[j],dist=Math.hypot(x[0]-y[0],x[1]-y[1])*82.8;if(dist<=175&&dist>=80)pairs.push({i,j,score:Math.abs(x[1]+5)+Math.abs(y[1]+5)+dist/200});}pairs.sort((x,y)=>x.score-y.score||x.i-y.i||x.j-y.j);if(!pairs.length)throw Error("no pair of nearby objects");const {i,j}=pairs[0];return [i,j].map(i=>({id:"o"+i,kind:"barrel",hp:1,destructible:true}));}
function design(recipe,attempt,variant=0){
 const d=L.draftCandidate({displayId:"1-1",seed:recipe.seed,duration:recipe.duration,difficulty:recipe.difficulty,pattern:recipe.pattern,terrain:recipe.terrain,attempt,regionBoss:recipe.key==="boss",turretCount:recipe.turrets,routeStyle:recipe.routeStyle,tuning:recipe.tuning,progression:{mapSeed:42,shopSeed:42,purchases:[]}});
 d.notes="대표 검수용 · "+recipe.name+" · "+recipe.intent+" · 동일 샌드박스 노드(정식 번호 아님)";
 // Stage-specific authored composition; preserve the dispersed entrance coordinates and collision checks.
 const intensity=attempt%4,ordinary=d.waves.filter(w=>!w.screenPattern);
 if(recipe.key==="horde"){
  ordinary.forEach((w,i)=>{w.type=i%4===1||i%4===3?"runner":i%4===2?"animal":"walker";});
  for(const w of d.waves.filter(w=>w.screenPattern))Object.assign(w,{hpMultiplier:6,bulletCount:3,bulletSpread:44,cooldown:2.5,damageFactor:.7});
  d.turrets.forEach(q=>Object.assign(q,{hp:250,damage:14,cooldown:3,windup:1.1}));
 }
 if(recipe.key==="formation"){
  ordinary.forEach((w,i)=>{w.type=i%3===0?"walker":i%3===1?"animal":"runner";});
  d.turrets.forEach((q,i)=>Object.assign(q,{hp:300+intensity*70,damage:16+intensity*4,fire:"aimed",count:1,spread:0,cooldown:2.6,windup:1.0,speed:105,range:650}));
  for(const w of d.waves.filter(w=>w.screenPattern))Object.assign(w,{hpMultiplier:6,attack:"fan",bulletCount:5,bulletSpread:62,cooldown:2.1,damageFactor:.85});
 }
 if(recipe.key==="blast"&&attempt>0){
  // Separate the alley's encounter pacing and emphasize slow, dense clusters over fast pursuit.
  ordinary.forEach((w,i)=>{w.type=i%5===4?"runner":"walker";});
  for(const o of d.obstacles)if(["crate","rock","sandbags","road_barrier"].includes(o.kind))o.kind=o.row%3===0?"crate":o.row%3===1?"barrel":"sandbags";
 }
 if(recipe.key==="barrage"){
  ordinary.forEach((w,i)=>{w.type=i%3===1?"clown":i%3===2?"walker":"runner";});
  d.turrets.forEach((q,i)=>Object.assign(q,{kind:i%2?"dual_gun_turret":"gun_turret",fire:"fan",count:3,spread:48,hp:440+intensity*150,damage:20+intensity*5,range:650,windup:1.15,cooldown:2.3,speed:110,life:5}));
  for(const w of d.waves.filter(w=>w.screenPattern))Object.assign(w,{hpMultiplier:6,attack:"fan",bulletCount:5,bulletSpread:68,cooldown:2.4,damageFactor:.8});
 }
 // Keep the successful V3.17 layout as a control. Tune threat strengths independently of layout.
 if(variant&&recipe.key==="formation"){
  const level=[0,1,2,3,4,5,6,7,8][variant];
  d.turrets.forEach((q,i)=>Object.assign(q,{hp:340+level*20,damage:18+level*2,cooldown:2.7,windup:1.05}));
  for(const w of d.waves.filter(w=>w.screenPattern))Object.assign(w,{hpMultiplier:5,damageFactor:.7+level*.045,cooldown:2.4});
 }
 if(variant&&recipe.key==="barrage"){
  const damage=[0,7,9,11,13,15,10,12,14][variant],hp=[0,190,220,240,260,280,310,330,360][variant];
  ordinary.forEach((w,i)=>{w.type=i%5===4?"clown":i%3===1?"runner":"walker";});
  d.turrets.forEach((q,i)=>Object.assign(q,{hp,damage,windup:1.2,cooldown:2.8,speed:100}));
  for(const w of d.waves.filter(w=>w.screenPattern))Object.assign(w,{hpMultiplier:5,bulletCount:3,bulletSpread:54,cooldown:3.1,damageFactor:.55});
 }
 const b=L.compile(d);if(b.unsupported.length)throw Error(b.unsupported.join(","));
 const profiles={feelDesign:{general:{audio:false},effects:{zombieHit:{sizeFactor:1.15,lifeFactor:.8},death:{sizeFactor:1.2}}}};
 if(recipe.key==="horde")profiles.movement={type:"all",speedFactor:1.35+intensity*.2,acceleration:420,deceleration:640,turnRate:720,stopDistance:8,separationGap:24,separationStrength:75,knockbackFactor:.65};
 if(recipe.key==="formation")profiles.formation={type:"walker",members:5,maxGroups:2,layout:"vee",centerY:80,gapX:50,gapY:34,groupGap:100,swayAmplitude:8,entrySide:"original",entryCurve:"arc",entryAmplitude:25,entrySpeed:230,holdTicks:12,attackIntervalTicks:24,maxAttackers:2,warningTicks:40,diveCurve:"arc",diveAmplitude:30,diveTarget:"fixed",maxDiveY:475,diveSpeed:230,returnSpeed:250,cycles:2,attackMode:"fan",bulletCount:3,bulletSpread:40,bulletSpeed:115,bulletDamageFactor:.9+intensity*.2,legTimeoutTicks:420};
 if(recipe.key==="blast")profiles.objectDesign={trigger:attempt===0?"either":"proximity",proximityRadius:attempt===0?105:120,proximityCount:attempt===0?2:3,fuseTicks:4,radius:attempt===0?125:160,damage:attempt===0?115:180,falloff:.25,chainRadius:175,chainDelay:10,objects:barrelPair(b.definition)};
 if(recipe.key==="barrage")profiles.barrage={source:"turret",occurrence:0,windup:65,rest:85-intensity*10,cycles:0,layers:[{shape:"fan",count:5,spread:65,stagger:9,trajectory:"wave",waveAngle:22,wavePeriod:90,speed:105,life:5,damage:.85},{shape:"aimed",delay:70,repeat:2,repeatGap:22,trajectory:"straight",speed:135,life:5,damage:1}]};
 if(recipe.key==="boss")profiles.bossDesign={type:"boss",bossHP:10,soloEnabled:false,phases:[{hpPercent:100,motion:"stationary",minTicks:120,pauseTicks:30,reinforceCount:3,reinforceDelay:60,reinforceSpacing:28,attacks:[{pattern:"aimed",windup:60,cooldown:110,speed:95,damage:.45},{pattern:"fan",count:3,spread:48,windup:60,cooldown:120,speed:95,damage:.4}]},{hpPercent:65,trigger:"either",afterTicks:480,motion:"zigzag",amplitudeX:45,periodTicks:300,reinforceCount:2,reinforceType:"runner",reinforceDelay:60,reinforceSpacing:35,attacks:[{pattern:"fan",count:5,spread:75,windup:65,cooldown:140,speed:95,damage:.4}]},{hpPercent:30,trigger:"hp",motion:"curve",amplitudeX:40,amplitudeY:12,attacks:[{pattern:"radial",count:8,windup:75,cooldown:160,speed:85,damage:.4}]}]};
 if(variant&&recipe.key==="horde"){
  Object.assign(profiles.movement,{speedFactor:[1.35,1.12,1.18,1.23,1.28,1.32,1.38,1.42,1.25][variant],knockbackFactor:variant===8?.85:.65});
 }
 if(variant&&recipe.key==="formation"){
  Object.assign(profiles.formation,{diveTarget:"player",maxDiveY:variant>=5?525:475,holdTicks:12,bulletDamageFactor:[1.1,1.1,1.25,1.4,1.55,1.15,1.3,1.45,1.6][variant],legTimeoutTicks:360});
  profiles.bossDesign={type:"tank",tankHP:5,soloEnabled:false,phases:[{hpPercent:100,motion:"zigzag",amplitudeX:42,periodTicks:270,speed:95,minTicks:60,pauseTicks:30,attacks:[{pattern:"aimed",windup:60,cooldown:90,speed:110,damage:.7+variant*.045},{pattern:"fan",count:3,spread:52,windup:60,cooldown:100,speed:105,damage:.6+variant*.04}]}]};
 }
 if(variant&&recipe.key==="blast"){
  profiles.movement={type:"all",speedFactor:[1,1.04,1.08,1.12,1.16,1.2,1.1,1.15,1.22][variant],acceleration:340,deceleration:480,turnRate:640,knockbackFactor:.9};
  Object.assign(profiles.objectDesign,{proximityRadius:variant>=6?110:120,proximityCount:3,radius:variant>=6?150:160,damage:variant>=6?165:180});
 }
 if(variant&&recipe.key==="barrage"){
  Object.assign(profiles.barrage,{windup:72,rest:variant>=6?125:145,layers:[{shape:"fan",count:5,spread:65,stagger:10,trajectory:"wave",waveAngle:18,wavePeriod:105,speed:95,life:4.5,damage:.65},{shape:"aimed",delay:75,repeat:2,repeatGap:30,trajectory:"straight",speed:115,life:4.5,damage:.75}]});
 }
 return {draft:d,timeline:{profiles,analysis:{windowTicks:120}}};
}
const policies=["authored","horizontal","orbit","cutback","vertical","edge","idle"],idleDead=x=>x.result==="lost"&&x.hp===0;
function feature(key,r){if(key==="horde")return r.movementMetrics?.byType&&Object.values(r.movementMetrics.byType).some(x=>x.steeringTicks>0)?{steering:Object.values(r.movementMetrics.byType).reduce((s,x)=>s+x.steeringTicks,0),cluster:r.funMetrics.clusterFraction}:null;
 if(key==="formation")return {entries:r.formationMetrics?.transitions.entry??0,dives:r.formationMetrics?.transitions.dive??0,cycles:r.formationMetrics?.completedCycles??0,timeouts:r.formationMetrics?.timeouts??0};
 if(key==="blast")return {exploded:r.objectMetrics?.exploded??0,chains:r.objectMetrics?.chains??0,blastKills:r.objectMetrics?.enemyKills??0};
 if(key==="barrage")return {launched:r.barrageMetrics?.launched??0,cycles:r.barrageMetrics?.cycles??0};
 if(key==="boss")return {phases:Object.keys(r.bossMetrics?.transitions??{}),volleys:r.bossMetrics?.volleys??0,reinforcements:r.bossMetrics?.reinforcementQueued??0};}
function active(key,f){return !!f&&(key==="horde"?f.steering>0:key==="formation"?f.dives>=3:key==="blast"?f.chains>0&&f.blastKills>=3:key==="barrage"?f.launched>=20:f.phases.length>=3&&f.volleys>=5);}
function summarize(r,key){const m=r.funMetrics;return {failureEvidence:r.failureEvidence??null,policy:r.policy,result:r.result,ticks:r.ticks,hp:r.hp,maxHp:r.maxHp,kills:r.kills,scheduled:r.scheduled,escaped:r.escaped,firstKill:r.firstKill,peakKills:r.peakKillsPerSecond,peakBullets:r.peakBullets,pressureSeconds:Math.round(m.pressureTicks/6)/10,reliefs:m.reliefCount,emptySeconds:Math.round(m.emptyTicks/6)/10,longestQuiet:r.longestQuiet,feature:feature(key,r),remainingEnemies:r.remainingEnemies,remainingTurrets:r.remainingTurrets,spawned:r.spawned,damageWindows:r.rows.filter(x=>x.hpLoss>0).sort((a,b)=>b.hpLoss-a.hpLoss).slice(0,4).map(x=>({tick:x.startTick,loss:x.hpLoss,alive:x.peakAlive,bullets:x.peakBullets,pending:x.pending})),hitSources:r.sources.reduce((a,x)=>(a[x.kind]=(a[x.kind]??0)+x.hits,a),{})};}
function evaluate(recipe,design,memo=new Map(),memory=null,node=null){
 const prep=L.playtestPrepare(design.draft,"minimum"),runs=[],raw=[],first=TL.prepare(prep.definition,design.timeline),routes=policies.map(policy=>R.makeRoute(design.draft,policy));
 const identity=require("./learning-memory.cjs").digest([recipe.key,prep.id,first.definition,first.normalized,prep.state,routes]);if(memo.has(identity))return {...cp(memo.get(identity)),reusedEvaluation:true};const cached=memory?.lookup(identity);if(cached){memo.set(identity,cached);return {...cp(cached),reusedEvaluation:true};}const known=node?.parent!=null?memory?.failure(identity):null;if(known)return {knownFailure:known};
 for(const [i,policy] of policies.entries()){const exp=i===0?first:TL.prepare(prep.definition,design.timeline),hook=FUN.hooks(exp.normalized.analysis,TL.hooks(exp));hook.captureFrames=false;const r=R.run(prep.id,exp.definition,prep.state,routes[i],policy,hook);raw.push(r);runs.push(summarize(r,recipe.key));}
 const idle=runs.at(-1),move=runs.slice(0,-1),wins=move.filter(x=>x.result==="won"),featured=wins.filter(x=>active(recipe.key,x.feature)),hp=x=>x.hp/x.maxHp,band=x=>hp(x)>=.25&&hp(x)<=.85;
 const rank=x=>(x.result==="won"?100000:0)+(active(recipe.key,x.feature)?10000:0)+1000*x.kills/Math.max(1,x.scheduled)-Math.abs(hp(x)-.55)*100;
 const best=(featured.length?featured:wins.length?wins:move).slice().sort((a,b)=>rank(b)-rank(a))[0];
 const easiest=wins.length?Math.max(...wins.map(hp)):null,qualifies=featured.some(band)&&idleDead(idle)&&easiest<=.85,score=(wins.length?1000000:0)+(idleDead(idle)?200000:0)+(featured.length?100000:0)+(featured.some(band)?50000:0)+(qualifies?50000:0)+wins.length*1500+(easiest===null?0:-Math.max(0,easiest-.85)*60000)-Math.max(0,.25-hp(best))*50000-Math.abs(hp(best)-.55)*1000+best.kills/Math.max(1,best.scheduled)*100;
 const result={runs,best,idle,score,qualifies,easiest,winCount:wins.length,playbacks:raw.map(SD.playback)};result.measurementIdentity=identity;memo.set(identity,cp(result));memory?.measure(identity,result);return result;
}
let cache=null;
const controls={horde:4,formation:9,blast:6,barrage:2,boss:0};
function controlDesign(recipe){
 const seed=design(recipe,recipe.key==="formation"?6:controls[recipe.key]),{draft:d,timeline:{profiles:p}}=seed;
 if(recipe.key!=="horde"&&recipe.key!=="formation")return seed;
 const tank=d.waves.find(w=>w.screenPattern);
 // These are ordinary authored starting candidates, not passes: all seven
 // existing route/idle tests and the shared diversity checks still run.
 if(recipe.key==="horde"){
  // Let a second retreat route reach the tank without fighting two fast
  // waves at once. Keep the count, pincer sides and late fast threat.
  for(const tick of [622,1069])d.waves.find(w=>w.tick===tick).type="walker";
  for(const tick of [1069,1435]){
   const wave=d.waves.find(w=>w.tick===tick);
   wave.entries=wave.entries.map(([t,x,y],i)=>[t+i*10,x,y]);
  }
  const offsets=new Map([[-25,2],[-7,1],[-14,4]]);
  for(const o of d.obstacles)if(offsets.has(o.row))o.col=offsets.get(o.row);
  p.movement.speedFactor=1.38;
  Object.assign(tank,{tick:1350,motion:"zigzag",attack:"aimed",amplitude:83,period:3,windup:1.2,cooldown:2.2,bulletSpeed:111,bulletLife:5,damageFactor:.77});
 }else{
  // Keep side cover, not a permanently shielded center. Let the V formation
  // telegraph, dive in order, and return before the separate tank pattern.
  const openings=new Set([-5,-7,-16,-20]);
  d.obstacles=d.obstacles.filter(o=>o.col!==2||!openings.has(o.row));
  for(const q of d.turrets)q.damage*=.84;
  p.movement={type:"all",speedFactor:.84,acceleration:320,deceleration:450,stopDistance:14,separationGap:27,separationStrength:95};
  Object.assign(p.formation,{diveTarget:"player",attackOrder:"center-out",maxDiveY:560,warningTicks:52,attackIntervalTicks:37,diveAmplitude:40,legTimeoutTicks:366});
  Object.assign(tank,{tick:1130,motion:"zigzag",amplitude:43,period:3,windup:1.18,cooldown:2.25,bulletCount:3,bulletSpread:56,bulletSpeed:112,bulletLife:5,damageFactor:.79});
 }
 return seed;
}
function learningRevision(readFile){return require("./measurement-revision.cjs").revision([policies,evaluate.toString(),summarize.toString(),feature.toString(),active.toString(),idleDead.toString()],readFile);}
function buildStage(recipe,onProgress=()=>{},stages=[]){
 const history=[],base=controls[recipe.key],budget=recipe.key==="boss"?16:36,memo=new Map(),memory=require("./learning-memory.cjs").open(recipe.key,learningRevision());
 onProgress({type:"stage-start",key:recipe.key,name:recipe.name,budget});
  const compareProfile=SD.validate({}).profile;
  const neighborCheck=(q,ev)=>{if(!stages.length)return 0;const def=TL.prepare(L.compile(q.draft).definition,q.timeline).definition,v={normal:SD.vector(def),mirror:SD.vector(def,true)};let warnings=0;for(const other of stages){const o=TL.prepare(L.compile(other.draft).definition,other.timeline).definition,ov={normal:SD.vector(o),mirror:SD.vector(o,true)};if(SD.structure(v,ov,compareProfile).score>=compareProfile.nearThreshold||SD.play(ev.playbacks,other.playbacks)?.score>=compareProfile.playThreshold)warnings++;}return warnings;};
  const search=Adaptive.refine({seed:controlDesign(recipe),seedFirst:recipe.key==="horde"||recipe.key==="formation",evaluate:(q,node)=>evaluate(recipe,q,memo,memory,node),memory,featureActive:f=>active(recipe.key,f),neighborCheck,minWins:recipe.key==="boss"?1:2,budget,alternate:i=>design(recipe,(base+i*3)%12,0),onAttempt:r=>{console.log("LAB_REFINEMENT "+JSON.stringify({stage:recipe.key,...r}));onProgress({type:"attempt",key:recipe.key,attempt:r.freshAttempts??r.id+1,budget,record:r});}});
  history.push(...search.history);
  const a={...search.winner.design,...search.winner.evaluation,attempt:search.winner.design.draft.attempt,variant:search.winner.id};
  const pack=B.makePack(a.draft,a.timeline,"minimum"),flags=[];
  if(a.best.result!=="won")flags.push("NO_TESTED_CLEAR");if(!idleDead(a.idle))flags.push("IDLE_DEATH_NOT_PROVEN");if(!active(recipe.key,a.best.feature))flags.push("SIGNATURE_FEATURE_INSUFFICIENT");
  if(a.best.result==="won"&&a.best.hp/a.best.maxHp<.25)flags.push("LOW_HP_ON_SELECTED_ROUTE");
  if(a.easiest!==null&&a.easiest>.85)flags.push("LOW_DAMAGE_ON_EASIEST_ROUTE");
  if(a.winCount<2&&recipe.key!=="boss")flags.push("ONLY_ONE_OR_NO_TESTED_CLEAR_ROUTE");
  const stage={key:recipe.key,name:recipe.name,intent:recipe.intent,attempt:a.attempt,variant:a.variant,draft:a.draft,timeline:pack.timeline,pack,best:a.best,idle:a.idle,runs:a.runs,winCount:a.winCount,easiest:a.easiest,playbacks:a.playbacks,flags,history,search:{attempted:search.attempted,stop:search.stop,selected:search.winner.id,errors:search.errors,reused:search.reused,visited:search.visited,learning:memory.summary()}};
  onProgress({type:"stage-done",key:recipe.key,attempt:search.attempted,budget,flags,best:a.best.result,winCount:a.winCount});
 return stage;
}
function finalize(stages,onProgress=()=>{}){
 onProgress({type:"diversity"});
 const rows=stages.map(x=>{const def=TL.prepare(L.compile(x.draft).definition,x.timeline).definition;return {key:x.key,signature:L.signature(x.draft),features:{normal:SD.vector(def),mirror:SD.vector(def,true)},playbacks:x.playbacks};});
 const diversity=SD.report(rows,SD.validate({}));for(const pair of diversity.pairs.filter(x=>x.flags.includes("SIMILAR_STRUCTURE")||x.flags.includes("SIMILAR_PLAYBACK")))for(const key of [pair.a,pair.b]){const q=stages.find(x=>x.key===key);q.flags.push("SIMILAR_TO_"+(pair.a===key?pair.b:pair.a));}return {schema:1,status:"UNAPPROVED_GAME_TEST",sampleQualityReady:stages.every(s=>!s.flags.length),stages,diversity:{pairs:diversity.pairs.map(x=>({a:x.a,b:x.b,structure:x.structure,play:x.play,flags:x.flags})),summary:diversity.summary},scope:"동일 1-1 샌드박스 노드·최저 성장 기반 독립 시안 5개. 고정 입력 정책의 실제 게임 엔진 결과; 사람 재미/출시 승인/지역 제작 완료 아님. 실측 실패 원인별 피드백 탐색, 6종 이동 공략과 무조작 비교. 가장 쉬운 성공 경로의 잔여 체력도 검사하며, 미달 후보는 경고 상태로 보존."};
}
function build(onProgress=()=>{}){if(cache)return cache;const stages=[];for(const recipe of recipes)stages.push(buildStage(recipe,onProgress,stages));return cache=finalize(stages,onProgress);}
function list(result=build()){const {stages,...rest}=result;return {...rest,stages:stages.map(({draft,timeline,pack,playbacks,...s})=>s)};}
function get(key,result=build()){const s=result.stages.find(x=>x.key===key);if(!s)throw Error("unknown representative stage");return s;}
module.exports={recipes,build,buildStage,finalize,list,get,learningRevision,evaluate,active};
