"use strict";
// Five independent design prototypes, all on the same sandbox node and starting equipment.
// No region checkpoint, production index, certification or player progression is written.
const L=require("./lab-core.cjs"),TL=require("./research-timeline.cjs"),FUN=require("./research-fun.cjs"),SD=require("./research-stage-diversity.cjs"),B=require("./game-bridge.cjs");
const C=TL.engine(),R=require("./research-v3.cjs").factory(C);
const cp=x=>JSON.parse(JSON.stringify(x));
const recipes=[
 {key:"horde",name:"포위망 돌파",intent:"느린 좀비와 빠른 좀비를 몰아 빈 방향으로 돌파; 근접 압박과 대량 처치",seed:71201,duration:34,pattern:"pincer",terrain:"dirt",difficulty:3,turrets:1,routeStyle:"three-lane",tuning:{density:1.4,waveIntensity:1.24,spacing:12,cover:3,fireTempo:1.35}},
 {key:"formation",name:"편대 습격",intent:"상단 V 편대의 예고·이탈·복귀를 보고 옆으로 회피, 일반 추격과 구별",seed:71202,duration:30,pattern:"ambush",terrain:"grass",difficulty:3,turrets:2,routeStyle:"diagonal",tuning:{density:.85,waveIntensity:.85,cover:3,fireTempo:1.4}},
 {key:"blast",name:"폭발통 연쇄 골목",intent:"자동 사격과 접근 발동으로 적 무리를 폭발 반경에 유도; 자해 없음",seed:71203,duration:32,pattern:"corridor",terrain:"brick",difficulty:2,turrets:1,routeStyle:"depth-shift",tuning:{density:1.05,waveIntensity:1,cover:4,fireTempo:1.4}},
 {key:"barrage",name:"교차 탄막 도로",intent:"포탑 시간차 파동탄과 대형의 조준탄 사이에서 안전 방향 선택",seed:71204,duration:36,pattern:"crossfire",terrain:"asphalt",difficulty:3,turrets:4,routeStyle:"three-lane",tuning:{density:.85,waveIntensity:.85,cover:3,fireLanes:1,fireTempo:1.35}},
 {key:"boss",name:"호위대 지휘관",intent:"호위 추격을 처리하면서 상단 보스의 페이즈 전환, 증원, 부채꼴·방사 공격 대응",seed:71205,duration:36,pattern:"boss",terrain:"stone",difficulty:3,turrets:2,routeStyle:"diagonal",tuning:{density:.9,waveIntensity:.95,cover:3,arenaAt:.58,fireTempo:1.4}}
];
function barrelPair(def){const a=def.obstacles.filter(o=>o[4]!=="turret_base"),pairs=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const x=a[i],y=a[j],dist=Math.hypot(x[0]-y[0],x[1]-y[1])*82.8;if(dist<=175&&dist>=80)pairs.push({i,j,score:Math.abs(x[1]+5)+Math.abs(y[1]+5)+dist/200});}pairs.sort((x,y)=>x.score-y.score||x.i-y.i||x.j-y.j);if(!pairs.length)throw Error("no pair of nearby objects");const {i,j}=pairs[0];return [i,j].map(i=>({id:"o"+i,kind:"barrel",hp:1,destructible:true}));}
function design(recipe,attempt){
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
 const b=L.compile(d);if(b.unsupported.length)throw Error(b.unsupported.join(","));
 const profiles={feelDesign:{general:{audio:false},effects:{zombieHit:{sizeFactor:1.15,lifeFactor:.8},death:{sizeFactor:1.2}}}};
 if(recipe.key==="horde")profiles.movement={type:"all",speedFactor:1.35+intensity*.2,acceleration:420,deceleration:640,turnRate:720,stopDistance:8,separationGap:24,separationStrength:75,knockbackFactor:.65};
 if(recipe.key==="formation")profiles.formation={type:"walker",members:5,maxGroups:2,layout:"vee",centerY:80,gapX:50,gapY:34,groupGap:100,swayAmplitude:8,entrySide:"original",entryCurve:"arc",entryAmplitude:25,entrySpeed:230,holdTicks:12,attackIntervalTicks:24,maxAttackers:2,warningTicks:40,diveCurve:"arc",diveAmplitude:30,diveTarget:"fixed",maxDiveY:475,diveSpeed:230,returnSpeed:250,cycles:2,attackMode:"fan",bulletCount:3,bulletSpread:40,bulletSpeed:115,bulletDamageFactor:.9+intensity*.2,legTimeoutTicks:420};
 if(recipe.key==="blast")profiles.objectDesign={trigger:attempt===0?"either":"proximity",proximityRadius:attempt===0?105:120,proximityCount:attempt===0?2:3,fuseTicks:4,radius:attempt===0?125:160,damage:attempt===0?115:180,falloff:.25,chainRadius:175,chainDelay:10,objects:barrelPair(b.definition)};
 if(recipe.key==="barrage")profiles.barrage={source:"turret",occurrence:0,windup:65,rest:85-intensity*10,cycles:0,layers:[{shape:"fan",count:5,spread:65,stagger:9,trajectory:"wave",waveAngle:22,wavePeriod:90,speed:105,life:5,damage:.85},{shape:"aimed",delay:70,repeat:2,repeatGap:22,trajectory:"straight",speed:135,life:5,damage:1}]};
 if(recipe.key==="boss")profiles.bossDesign={type:"boss",bossHP:10,soloEnabled:false,phases:[{hpPercent:100,motion:"stationary",minTicks:120,pauseTicks:30,reinforceCount:3,reinforceDelay:60,reinforceSpacing:28,attacks:[{pattern:"aimed",windup:60,cooldown:110,speed:95,damage:.45},{pattern:"fan",count:3,spread:48,windup:60,cooldown:120,speed:95,damage:.4}]},{hpPercent:65,trigger:"either",afterTicks:480,motion:"zigzag",amplitudeX:45,periodTicks:300,reinforceCount:2,reinforceType:"runner",reinforceDelay:60,reinforceSpacing:35,attacks:[{pattern:"fan",count:5,spread:75,windup:65,cooldown:140,speed:95,damage:.4}]},{hpPercent:30,trigger:"hp",motion:"curve",amplitudeX:40,amplitudeY:12,attacks:[{pattern:"radial",count:8,windup:75,cooldown:160,speed:85,damage:.4}]}]};
 return {draft:d,timeline:{profiles,analysis:{windowTicks:120}}};
}
const policies=["authored","horizontal","orbit","cutback","idle"],idleDead=x=>x.result==="lost"&&x.hp===0;
function feature(key,r){if(key==="horde")return r.movementMetrics?.byType&&Object.values(r.movementMetrics.byType).some(x=>x.steeringTicks>0)?{steering:Object.values(r.movementMetrics.byType).reduce((s,x)=>s+x.steeringTicks,0),cluster:r.funMetrics.clusterFraction}:null;
 if(key==="formation")return {entries:r.formationMetrics?.transitions.entry??0,dives:r.formationMetrics?.transitions.dive??0,cycles:r.formationMetrics?.completedCycles??0,timeouts:r.formationMetrics?.timeouts??0};
 if(key==="blast")return {exploded:r.objectMetrics?.exploded??0,chains:r.objectMetrics?.chains??0,blastKills:r.objectMetrics?.enemyKills??0};
 if(key==="barrage")return {launched:r.barrageMetrics?.launched??0,cycles:r.barrageMetrics?.cycles??0};
 if(key==="boss")return {phases:Object.keys(r.bossMetrics?.transitions??{}),volleys:r.bossMetrics?.volleys??0,reinforcements:r.bossMetrics?.reinforcementQueued??0};}
function active(key,f){return !!f&&(key==="horde"?f.steering>0:key==="formation"?f.dives>=3:key==="blast"?f.chains>0&&f.blastKills>=3:key==="barrage"?f.launched>=20:f.phases.length>=3&&f.volleys>=5);}
function summarize(r,key){const m=r.funMetrics;return {policy:r.policy,result:r.result,ticks:r.ticks,hp:r.hp,maxHp:r.maxHp,kills:r.kills,scheduled:r.scheduled,escaped:r.escaped,firstKill:r.firstKill,peakKills:r.peakKillsPerSecond,peakBullets:r.peakBullets,pressureSeconds:Math.round(m.pressureTicks/6)/10,reliefs:m.reliefCount,emptySeconds:Math.round(m.emptyTicks/6)/10,longestQuiet:r.longestQuiet,feature:feature(key,r)};}
function evaluate(recipe,design){const prep=L.playtestPrepare(design.draft,"minimum"),runs=[],raw=[];for(const policy of policies){const exp=TL.prepare(prep.definition,design.timeline),hook=FUN.hooks(exp.normalized.analysis,TL.hooks(exp));hook.captureFrames=false;const r=R.run(prep.id,exp.definition,prep.state,R.makeRoute(design.draft,policy),policy,hook);raw.push(r);runs.push(summarize(r,recipe.key));}const idle=runs.at(-1),move=runs.slice(0,-1),rank=x=>(x.result==="won"?100000:0)+(active(recipe.key,x.feature)?10000:0)+1000*x.kills/Math.max(1,x.scheduled)+x.hp/Math.max(1,x.maxHp)*100;const best=move.slice().sort((a,b)=>rank(b)-rank(a))[0];const quality=(best.hp/best.maxHp),pressure=best.pressureSeconds,feature=best.feature??{},extra=recipe.key==="blast"?Math.min(20,feature.blastKills??0)*90:recipe.key==="formation"?Math.min(16,feature.dives??0)*60:recipe.key==="barrage"?Math.min(100,feature.launched??0)*12:Math.min(20,pressure)*30;const score=rank(best)+(idleDead(idle)?30000:0)+extra- Math.max(0,quality-.8)*5000-Math.max(0,.25-quality)*3000;return {runs,best,idle,score,playbacks:raw.map(SD.playback)};}
let cache=null;
function build(){if(cache)return cache;const stages=[];for(const recipe of recipes){const history=[],candidates=[];for(let attempt=0;attempt<(recipe.key==="boss"?2:12);attempt++){try{const q=design(recipe,attempt),ev=evaluate(recipe,q);history.push({attempt,best:ev.best.result,idle:ev.idle.result,feature:active(recipe.key,ev.best.feature),score:ev.score});candidates.push({...q,...ev,attempt});if(ev.best.result==="won"&&idleDead(ev.idle)&&active(recipe.key,ev.best.feature)&&ev.best.hp/ev.best.maxHp<=.85&&ev.best.hp/ev.best.maxHp>=.25)break;}catch(e){history.push({attempt,error:e.message});}}
  if(!candidates.length)throw Error(recipe.key+" — "+JSON.stringify(history));candidates.sort((a,b)=>b.score-a.score||a.attempt-b.attempt);const a=candidates[0],pack=B.makePack(a.draft,a.timeline,"minimum"),flags=[];if(a.best.result!=="won")flags.push("NO_TESTED_CLEAR");if(!idleDead(a.idle))flags.push("IDLE_DEATH_NOT_PROVEN");if(!active(recipe.key,a.best.feature))flags.push("SIGNATURE_FEATURE_INSUFFICIENT");if(a.best.result==="won"&&a.best.hp/a.best.maxHp>.85)flags.push("LOW_DAMAGE_ON_BEST_ROUTE");
  stages.push({key:recipe.key,name:recipe.name,intent:recipe.intent,attempt:a.attempt,draft:a.draft,timeline:pack.timeline,pack,best:a.best,idle:a.idle,runs:a.runs,playbacks:a.playbacks,flags,history});
 }
 const rows=stages.map(x=>{const def=TL.prepare(L.compile(x.draft).definition,x.timeline).definition;return {key:x.key,signature:L.signature(x.draft),features:{normal:SD.vector(def),mirror:SD.vector(def,true)},playbacks:x.playbacks};});
 const diversity=SD.report(rows,SD.validate({}));for(const pair of diversity.pairs.filter(x=>x.flags.includes("SIMILAR_STRUCTURE")||x.flags.includes("SIMILAR_PLAYBACK")))for(const key of [pair.a,pair.b]){const q=stages.find(x=>x.key===key);q.flags.push("SIMILAR_TO_"+(pair.a===key?pair.b:pair.a));}cache={schema:1,status:"UNAPPROVED_GAME_TEST",stages,diversity:{pairs:diversity.pairs.map(x=>({a:x.a,b:x.b,structure:x.structure,play:x.play,flags:x.flags})),summary:diversity.summary},scope:"동일 1-1 샌드박스 노드·최저 성장 기반 독립 시안 5개. 고정 입력 정책의 실제 게임 엔진 결과; 사람 재미/출시 승인/지역 제작 완료 아님. 실패한 후보는 경고 상태로 보존."};return cache;
}
function list(){const {stages,...rest}=build();return {...rest,stages:stages.map(({draft,timeline,pack,playbacks,...s})=>s)};}
function get(key){const s=build().stages.find(x=>x.key===key);if(!s)throw Error("unknown representative stage");return s;}
module.exports={recipes,build,list,get};
