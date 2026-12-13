"use strict";
function researchFactory(C){
 const clone=x=>JSON.parse(JSON.stringify(x)), round=n=>Math.round(n*100)/100, clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), finite=x=>typeof x==="number"&&Number.isFinite(x), fail=(ok,msg)=>{if(!ok)throw Error(msg)};
 const fields={
  waves:{tick:[1,5400,"tick"],spacing:[1,240,"tick"],count:[1,24,"개"],motion:[["stationary","zigzag","curve","dash","chase"]],attack:[["aimed","fan","radial","cross","native"]],speedFactor:[.2,3,"배"],amplitude:[0,160,"px"],period:[.5,10,"초"],activeSeconds:[.25,15,"초"],windup:[.25,3,"초"],cooldown:[.3,8,"초"],bulletCount:[1,12,"발"],bulletSpread:[0,180,"도"],bulletSpeed:[40,450,"px/s"],bulletRadius:[1,8,"px"],bulletLife:[.25,5,"초"],damageFactor:[.1,3,"배"],aimMode:[["fixed","track"]],aimAngle:[0,360,"도"],attackRange:[60,650,"px"],hpMultiplier:[5,15,"배"]},
  turrets:{col:[0,4,"열"],row:[-80,-1,"행"],angle:[0,360,"도"],rotation:[0,360,"도/s"],range:[40,680,"px"],windup:[.1,5,"초"],cooldown:[.15,10,"초"],count:[1,24,"발"],speed:[30,500,"px/s"],spread:[0,360,"도"],damage:[1,100,"HP"],hp:[1,5000,"HP"],aimMode:[["fixed","track"]],startTick:[1,5400,"tick"],endTick:[1,8100,"tick"],radius:[1,8,"px"],life:[.25,5,"초"]},
  obstacles:{col:[0,4,"열"],row:[-80,-1,"행"]},
  environment:{radius:[70,160,"px"],damage:[20,160,"HP"],selfDamage:[0,50,"HP"],turretMultiplier:[.25,4,"배"]}
 };
 const domains=[
  ["actor","몬스터·군집","실제 개체 수·밀집·방향·이동 경로",["waves"],"partial","정밀 추격은 연구 전용; 특수 이동의 세부 가속 및 정식 게임 적용 미지원"],
  ["formation","편대","진입·진형·이탈·복귀·재정렬 실험",["waves"],"partial","정식 게임 반영·편대 간 지휘 연동은 미지원"],
  ["projectile","탄막","복합 발사 그룹·시간차·곡선/파동/유도·가감속",["waves","turrets"],"partial","정식 게임 반영 및 보스 페이즈별 복합 탄막 연결은 미지원"],
  ["boss","대형·보스","체력·시간 기반 순차 페이즈, 공격 순서, 호위 증원, 단독 패턴",["waves","turrets"],"partial","정식 게임 반영 및 임의 분기 페이즈 그래프 미지원"],
  ["arena","전투 공간","배치·내구도·발동·연쇄 폭발·포탑 협동",["obstacles","turrets","environment"],"partial","정식 적용 및 연속 안전 영역/미적 평가 미구현"],
  ["timeline","통합 타임라인","틱 단위 등장·포탑 활성·직접 발사 예약 및 연구 프로필 조합",[],"partial","정식 스테이지 반영 및 충돌하는 공격 프로필 합성 미지원"],
  ["rhythm","웨이브·리듬","생존수·생성·처치·HP 유입·공백·공격 시간표",["waves"],"partial","동적 유지수 스폰 감독기 미지원"],
  ["growth","양손·성장","양손 무기·스킬·관통·실제 유효 피해와 명중 비교",[],"partial","정식 구매/스킬 가격 및 신규 무기 아트·효과 미지원"],
  ["feel","조작·타격감","실제 효과 이벤트·원화 표시·반동·시험음·진동 A/B",[],"partial","실기기 지연·실제 게임 사운드/렌더러 검증 미지원"],
  ["fun","재미 분석","압박·해소·몰이·대량 처치·초반 성장·무처치/빈 구간",[],"partial","실제 사람의 재미 및 회피 인과 관계는 별도 평가"],
  ["quality","공략·다양성","지역 후보 간 구조·전투 리듬·공략 유사성·난이도 차이",[],"partial","고정 입력 표본이며 사람 재미 및 정식 인증은 별도"]
 ];
 function catalog(){return {version:"3.21",fields:clone(fields),domains:clone(domains),policies:["authored","idle","horizontal","vertical","orbit","cutback","edge"],modes:["primary","minimum"],scope:"실험 전용. 기존 인증과 별개. 미지원 동작은 적용하지 않음."};}
 function changes(d,patches){
  fail(Array.isArray(patches)&&patches.length>=1&&patches.length<=12,"1~12개 명시적 수정 필요");
  const out=clone(d),diff=[];
  for(const p of patches){
   const {group,index,key,value}=p??{};fail(Object.hasOwn(fields,group)&&Object.hasOwn(fields[group],key),"미지원 연구 필드");
   let row;if(group==="environment"){fail(out.environment&&index===0,"환경 설정 없음");row=out.environment;}else{fail(Number.isInteger(index)&&index>=0&&index<out[group].length,"연구 개체 번호");row=out[group][index];}
   const spec=fields[group][key];fail(Array.isArray(spec[0])?spec[0].includes(value):finite(value)&&value>=spec[0]&&value<=spec[1],"필드 범위 오류: "+key);
   if(["tick","spacing","count","bulletCount","col","row","startTick","endTick"].includes(key))fail(Number.isInteger(value),"정수 필요: "+key);
   if(group==="waves"){
    const large=row.type==="boss"||row.type==="tank";
    if(["hpMultiplier","bulletCount","bulletSpread","bulletSpeed","bulletRadius","bulletLife","damageFactor","aimMode","aimAngle","attackRange","cooldown","amplitude","period"].includes(key))fail(large&&row.screenPattern===true,"해당 적에 지원되는 필드가 아님");
    if(key==="hpMultiplier")fail(value>=(row.type==="boss"?10:5)&&value<=(row.type==="boss"?15:7),"기존 대형/보스 HP 배율 제한");
    if(key==="speedFactor"||key==="activeSeconds"||key==="windup")fail(large||row.motion==="dash","일반 추격에는 해당 동작 수치 미적용");
    if(key==="motion")fail(large?["stationary","zigzag","curve"].includes(value):["chase","dash"].includes(value),"현행 hybrid 이동 정책");
    if(key==="attack")fail(large?["aimed","fan","radial","cross"].includes(value):value==="native","현행 hybrid 공격 정책");
    if(["count","spacing","tick"].includes(key)&&Array.isArray(row.entries))fail(false,"분산 출현은 기존 웨이브 편집기의 개별 entries로 수정");
   }
   if(group==="turrets"&&key==="startTick")fail(value<= (row.endTick??out.duration*60),"포탑 활성 시간 역전");
   if(group==="turrets"&&key==="endTick")fail(value>= (row.startTick??1),"포탑 활성 시간 역전");
   diff.push({group,index,key,before:row[key]??null,after:value});row[key]=value;
  }
  return {draft:out,diff};
 }
 function makeRoute(d,policy){
  fail(catalog().policies.includes(policy),"unknown research policy");
  if(policy==="authored")return clone(d.route);
  if(policy==="idle")return [[0,207,460]];
  const pts={horizontal:[[75,460],[339,460]],vertical:[[207,580],[207,170]],orbit:[[85,520],[85,190],[329,190],[329,520]],cutback:[[85,500],[310,350],[125,200],[330,530]],edge:[[45,580],[45,120],[369,120],[369,580]]}[policy];
  const route=[[0,207,460]],end=(d.duration+45)*60;
  for(let t=30,i=0;t<=end;t+=150,i++)route.push([t,...pts[i%pts.length]]);
  return route;
 }
 function validRoute(route,d){return Array.isArray(route)&&route.length>0&&route.length<=2000&&route.every((p,i)=>Array.isArray(p)&&p.length===3&&Number.isInteger(p[0])&&(i?p[0]>route[i-1][0]:p[0]===0)&&p[0]<=(d.duration+45)*60&&finite(p[1])&&p[1]>=12&&p[1]<=402&&finite(p[2])&&p[2]>=12&&p[2]<=668);}
 function run(id,d,state,route,policy="authored",hooks=null,probeOptions=null){
  fail(validRoute(route,d),"invalid research route");const g=C.verificationStart(hooks?.prepareState?hooks.prepareState(clone(state)):clone(state),id,d);g.trace=[];hooks?.start?.(g);const frames=hooks?.captureFrames?[]:null;const capture=()=>{if(!frames)return;frames.push({t:g.tick,hp:g.hp,player:[g.x,g.y],...(g.labTimelineMetrics?{cueWarnings:Object.entries(g.labTimelineMetrics.cues).filter(([,c])=>c.status==="warned").map(([id,c])=>{const s=[...g.enemies,...g.turrets].find(e=>e.labTimelineId===c.source&&e.hp>0);if(!s)return null;const q=g.turrets.includes(s)?C.turretCenter(g,s):s;return {id,x:q.x,y:q.y,angle:c.angle,fireTick:c.tick};}).filter(Boolean)}:{}),...(g.labFeelProfile?{distance:g.distance,hands:g.hands.map(w=>({id:w.id,side:w.side,angle:w.angle,recoil:w.recoil})),flash:g.playerFlash}:{}),enemies:g.enemies.map(e=>[e.x,e.y,e.type,e.hp,e.labFormation?.phase??(e.labBoss?"보스 "+String(e.labBoss.phase):null)]),shots:g.shots.map(b=>[b.x,b.y]),hostile:g.hostile.map(b=>[b.x,b.y,b.radius??2,b.id]),turrets:g.turrets.map(t=>({...C.turretCenter(g,t),kind:t.kind,hp:t.hp,maxHp:t.maxHp,angle:t.heading,locked:t.locked,warning:t.warning,range:t.range,fireTick:t.fireTick})),obstacles:g.obstacles.map(o=>({...C.obstacleRect(g,o),kind:o.kind,hp:o.labHP??null,maxHp:o.labMaxHP??null,due:o.labDue??null})),kills:g.kills,escaped:g.escaped});};capture();const audit=require("./research-audits.cjs").factory(C);if(probeOptions)audit.check(probeOptions,d);let safety=probeOptions?.atTick===0?audit.probe(g,probeOptions):null;let observedEnemyDamage=0,observedLargeDamage=0,observedTurretDamage=0;
  let i=0,firstKill=null,firstLarge=null,firstDamage=null,firstTurret=null,prevKills=g.kills,prevSpawn=g.spawnIndex,prevLaunch=g.threats.launched,prevHP=g.hp,prevTurrets=g.turrets.filter(t=>t.hp>0).length,prevFired=(g.hands??[]).map(h=>h.fired??0),prevX=g.x,prevY=g.y,peakAlive=0,peakBullets=0,peakKills=0,quiet=0,maxQuiet=0,damage=0,travel=0,visibleSum=0,nearSum=0,coverMin=null,largeTicks=0,mixedTicks=0,soloTicks=0,spawnedHP=0,seen=new Set(),seenTurrets=new Set(g.turrets.map(t=>t.id)),lastKillWindow=[],rows=[],bin=null,hitCells=new Map(),visitCells=new Map(),killEvents=[],turretEvents=[],bossSources=new Set(),bossVolleys=new Map(),actorSeen=new Map();
  const cell=(x,y)=>Math.floor(clamp(x,0,413)/32)+","+Math.floor(clamp(y,0,679)/32);
  function flush(){if(!bin)return;rows.push({...bin,meanAlive:round(bin.aliveSum/bin.ticks),meanNear:round(bin.nearSum/bin.ticks),hpIn:round(bin.hpIn),hpLoss:round(bin.hpLoss),travel:round(bin.travel)});bin=null;}
  const limit=Math.ceil((d.duration+45)/C.TICK);
  for(let j=0;j<limit&&!g.result;j++){
   while(i+1<route.length&&route[i+1][0]<=g.tick)i++;
   g.targetX=policy==="idle"?g.x:route[i][1];g.targetY=policy==="idle"?g.y:route[i][2];
   const priorEnemies=g.enemies.filter(e=>e.hp>0).map(e=>({e,hp:e.hp})),priorTurrets=g.turrets.filter(e=>e.hp>0).map(e=>({e,hp:e.hp}));
   hooks?.before?.(g);C.step(g,C.TICK);hooks?.after?.(g);if(frames&&(g.tick%6===0||g.result||g.tick===limit))capture();
   for(const {e,hp} of priorEnemies){const loss=Math.max(0,hp-Math.max(0,e.hp));observedEnemyDamage+=loss;if(e.type==="tank"||e.type==="boss")observedLargeDamage+=loss;}
   for(const {e,hp} of priorTurrets)observedTurretDamage+=Math.max(0,hp-Math.max(0,e.hp));
   if(probeOptions&&g.tick===probeOptions.atTick&&!g.result)safety=audit.probe(g,probeOptions);
   const tick=g.tick,alive=g.enemies.filter(e=>e.hp>0),visible=alive.filter(e=>e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680),large=alive.filter(e=>e.behavior?.screenPattern||e.type==="boss"||e.type==="tank"),ordinary=visible.filter(e=>!e.behavior?.screenPattern&&e.type!=="boss"&&e.type!=="tank"),near=ordinary.filter(e=>Math.hypot(e.x-g.x,e.y-g.y)<=120).length,bullets=g.hostile.length,turrets=g.turrets.filter(t=>t.hp>0),k=Math.max(0,g.kills-prevKills),spawn=Math.max(0,g.spawnIndex-prevSpawn),launch=Math.max(0,g.threats.launched-prevLaunch),lost=Math.max(0,prevHP-g.hp),move=Math.hypot(g.x-prevX,g.y-prevY);
   let hpIn=0;for(const e of alive){if(!seen.has(e.uid)){seen.add(e.uid);hpIn+=e.hp;}if(large.includes(e)){bossSources.add(e.uid);bossVolleys.set(e.uid,Math.max(bossVolleys.get(e.uid)??0,e.volleyIndex??0));}if(!actorSeen.has(e.uid))actorSeen.set(e.uid,{id:e.uid,type:e.type,firstSeenTick:tick});actorSeen.get(e.uid).lastSeenTick=tick;}
   spawnedHP+=hpIn;for(const t of turrets)seenTurrets.add(t.id);
   if(k){if(firstKill===null)firstKill=tick;killEvents.push({tick,count:k});lastKillWindow.push({tick,k});}
   while(lastKillWindow.length&&lastKillWindow[0].tick<=tick-60)lastKillWindow.shift();
   peakKills=Math.max(peakKills,lastKillWindow.reduce((n,x)=>n+x.k,0));
   if(large.length&&firstLarge===null)firstLarge=tick;
   if(lost&&firstDamage===null)firstDamage=tick;
   const destroyed=Math.max(0,prevTurrets-turrets.length);if(destroyed){if(firstTurret===null)firstTurret=tick;turretEvents.push({tick,count:destroyed});}
   const cover=g.obstacles.filter(o=>{const r=C.obstacleRect(g,o);return o.kind!=="turret_base"&&r.y<650&&r.y+r.h>30;}).length;
   if(large.length){largeTicks++;if(ordinary.length)mixedTicks++;else soloTicks++;coverMin=coverMin===null?cover:Math.min(coverMin,cover);}
   peakAlive=Math.max(peakAlive,visible.length);peakBullets=Math.max(peakBullets,bullets);visibleSum+=visible.length;nearSum+=near;damage+=lost;travel+=move;
   quiet=visible.length||bullets||launch||k?0:quiet+1;maxQuiet=Math.max(maxQuiet,quiet);
   const c=cell(g.x,g.y);visitCells.set(c,(visitCells.get(c)||0)+1);if(lost)hitCells.set(c,(hitCells.get(c)||0)+lost);
   if(!bin)bin={startTick:tick,endTick:tick,ticks:0,aliveSum:0,nearSum:0,peakAlive:0,peakBullets:0,spawned:0,kills:0,launches:0,hpIn:0,hpLoss:0,travel:0,largeTicks:0,mixedTicks:0,turretDestroyed:0,pending:0,playerHP:g.hp,hands:[]};
   bin.ticks++;bin.endTick=tick;bin.aliveSum+=visible.length;bin.nearSum+=near;bin.peakAlive=Math.max(bin.peakAlive,visible.length);bin.peakBullets=Math.max(bin.peakBullets,bullets);bin.spawned+=spawn;bin.kills+=k;bin.launches+=launch;bin.hpIn+=hpIn;bin.hpLoss+=lost;bin.travel+=move;bin.largeTicks+=+(large.length>0);bin.mixedTicks+=+(large.length>0&&ordinary.length>0);bin.turretDestroyed+=destroyed;bin.pending=Math.max(0,d.spawns.length-g.spawnIndex);bin.playerHP=round(g.hp);
   const fired=(g.hands??[]).map(h=>h.fired??0);bin.hands=fired.map((v,n)=>(bin.hands[n]??0)+Math.max(0,v-(prevFired[n]??0)));prevFired=fired;
   prevKills=g.kills;prevSpawn=g.spawnIndex;prevLaunch=g.threats.launched;prevHP=g.hp;prevTurrets=turrets.length;prevX=g.x;prevY=g.y;
   if(tick%60===0||g.result)flush();
  }
  flush();
  hooks?.finish?.(g);
  const sources=new Map(),warnings=new Map();let orphanLaunches=0,warningMatches=0,minWarning=null;
  const source=x=>{const k=String(x??"unknown");if(!sources.has(k))sources.set(k,{id:k,kind:bossSources.has(x)?"large":seenTurrets.has(x)?"turret":"other",warnings:0,launches:0,hits:0,terminal:0});return sources.get(k);};
  const launched=new Map();for(const e of g.trace){if(e.event==="warning"||e.event==="dash-warning"){source(e.source).warnings++;warnings.set(String(e.source)+":"+e.fireTick,e.tick);}else if(e.event==="launch"){const s=source(e.source);s.launches++;launched.set(e.id,s);const wt=warnings.get(String(e.source)+":"+e.tick);if(wt!==undefined){warningMatches++;const t=(e.tick-wt)/60;minWarning=minWarning===null?t:Math.min(minWarning,t);}}else if(launched.has(e.id)&&["hit","wall","expired","exit","despawn","miss","blocked","out","expire"].includes(e.event)){const s=launched.get(e.id);if(e.event==="hit")s.hits++;s.terminal++;launched.delete(e.id);}else if(e.event==="hit")orphanLaunches++;}
  const cells=[...visitCells].map(([key,ticks])=>({key,ticks,netDamage:round(hitCells.get(key)||0),damagePerSecond:round((hitCells.get(key)||0)*60/ticks)}));
  const sec=t=>t===null?null:round(t/60),scheduled=d.spawns.length,won=g.result==="won",completion=d.bossEncounter?!!g.bossKilled:g.kills===scheduled&&g.escaped===0&&g.spawnIndex===scheduled;
  const damageByCause={},blockByObject={},damageEvents=g.trace.filter(e=>e.event==="lab-damage");
  for(const e of damageEvents){const q=damageByCause[e.category]??={amount:0,count:0,examples:[]};q.amount+=e.amount;q.count++;if(q.examples.length<4)q.examples.push(e);}
  for(const e of g.trace.filter(e=>e.event==="lab-move-block"))for(const o of e.obstacles){const k=o.col+","+o.row+","+o.kind,q=blockByObject[k]??={...o,count:0,firstTick:e.tick};q.count++;q.lastTick=e.tick;}
  const failureEvidence={damageByCause,blocks:Object.values(blockByObject).sort((a,b)=>b.count-a.count).slice(0,8),damageEvents:damageEvents.sort((a,b)=>b.amount-a.amount).slice(0,12)};
  return {failureEvidence,policy,result:g.result??"timeout",ticks:g.tick,hp:round(g.hp),maxHp:g.maxHp,kills:g.kills,escaped:g.escaped,scheduled,spawned:g.spawnIndex,completionObserved:won&&completion,remainingEnemies:g.enemies.filter(e=>e.hp>0).map(e=>({type:e.type,x:round(e.x),y:round(e.y),hp:round(e.hp),group:e.behavior?.group??null,motion:e.behavior?.motion??null,phase:e.labFormation?.phase??null,entryComplete:e.entryComplete??null})),remainingTurrets:g.turrets.filter(t=>t.hp>0).map(t=>({id:t.id,hp:round(t.hp),...C.turretCenter(g,t)})),firstKill:sec(firstKill),firstLarge:sec(firstLarge),firstDamage:sec(firstDamage),firstTurret:sec(firstTurret),peakAlive,meanAlive:round(visibleSum/Math.max(1,g.tick)),meanNear:round(nearSum/Math.max(1,g.tick)),peakBullets,peakKillsPerSecond:peakKills,longestQuiet:round(maxQuiet/60),netHpLoss:round(damage),travel:round(travel),observedSpawnHp:round(spawnedHP),largeSeconds:round(largeTicks/60),mixedSeconds:round(mixedTicks/60),soloSeconds:round(soloTicks/60),coverMin,volleyCounts:[...bossVolleys].map(([id,count])=>({id,count})),hands:(g.hands??[]).map(h=>({id:h.id,level:h.level,fired:h.fired,damage:h.damage,delay:h.delay,count:h.count})),warnings:{matchedLaunches:warningMatches,minSeconds:minWarning,unmatchedHitEvents:orphanLaunches,unresolvedTraceIds:launched.size},sources:[...sources.values()],cells,rows,killEvents,turretEvents,actorSeen:[...actorSeen.values()],experimentEvents:hooks?.events??[],movementMetrics:g.labMovementMetrics??null,formationMetrics:g.labFormationMetrics??null,bossMetrics:g.labBossMetrics??null,barrageMetrics:g.labBarrageMetrics??null,timelineMetrics:g.labTimelineMetrics??null,objectMetrics:g.labObjectMetrics??null,weaponMetrics:g.labWeaponMetrics??null,feelMetrics:g.labFeelMetrics??null,funMetrics:g.labFunMetrics??null,...(frames?{frames}:{}),safety,observedEnemyDamage:round(observedEnemyDamage),observedLargeDamage:round(observedLargeDamage),observedTurretDamage:round(observedTurretDamage),scope:"공통 게임 엔진 60Hz 재생. 관측 HP/처치/공간 지표이며 실제 유효 DPS, 회피 가능 영역, 사람 재미, 렌더 성능 또는 정식 인증을 증명하지 않음."};
 }
 function compare(a,b){
  const fields=["ticks","hp","kills","peakAlive","meanAlive","peakBullets","peakKillsPerSecond","longestQuiet","netHpLoss","travel","observedSpawnHp","largeSeconds","mixedSeconds","soloSeconds"];
  return fields.map(key=>({key,a:a[key],b:b[key],delta:round(b[key]-a[key])}));
 }
 return {catalog,changes,makeRoute,validRoute,run,compare};
}
module.exports={factory:researchFactory};
