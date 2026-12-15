"use strict";
const {loadCore}=require("../stage-core.cjs");
const {verifyStage}=require("../verify-stages.cjs");
const {probabilityCurve}=require("./route-probability.cjs");
const economy=require("./economy.cjs");
const precision=require("./precision.cjs");
const spatial=require("./spatial.cjs");
const design=require("./design-audit.cjs");
const experience=require("./experience.cjs");
const investment=require("./investment.cjs");
const solver=require("./solver.cjs");
const causal=require("./causal-learning.cjs");
function labFactory(C,verifyStage){
const fs=require("node:fs"),path=require("node:path");
function readRequiredRules(){const md=fs.readFileSync(path.join(__dirname,"STAGE_DESIGN_SPEC.md"),"utf8");for(const rule of ["IDLE_MUST_DIE","IDLE_REAL_INPUT_MULTI_SEED","STREET_HORDE_DAMAGE","LARGE_HP_5_BOSS_HP_10","NO_STUCK_MONSTERS","REGIONAL_GROWTH_REQUIRED","ADJACENT_REGION_OVERLAP"])if(!md.includes("<!-- LAB_REQUIRED_RULE: "+rule+" -->"))throw Error("필수 검증 규칙 누락: "+rule);return {idleMustDie:true,noStuckMonsters:true};}
const TYPES=["walker","runner","tank","clown","animal","boss"];
const FORMATIONS=["line","row","vee","diagonal","pincer","ring","escort","zigzag","blockade","stagger","rear","split"];
const MOTIONS=["chase","straight","zigzag","curve","dash","orbit","stationary","reentry","escort","split","wait","block"];
const TURRETS=["gun_turret","toxic_turret","dual_gun_turret","flame_turret","electric_coil","rocket_turret","saw_turret","flail_turret","fortified_gun_turret"];
const FIRE=["aimed","fan","radial","spiral","cross","sweep","burst","homing","cone","pulse","melee"];
const THEMES=["dirt","grass","stone","brick","asphalt"];
const PATTERNS=["crossfire","corridor","ambush","mixed","pincer","rear","escort","blockade","gauntlet","boss"];
const OBSTACLES={spiked_barricade:1,concrete_barrier:1,barrel:1,crate:1,rock:1,medical_cart:1,road_barrier:1,sandbags:1,generator:1,wrecked_car:2,broken_wall:2,concrete_barrier_wide:2,barrel_group:2,crate_wide:2,sandbags_wide:2};
const LIMITS={depth:1000,seconds:90,enemies:240,waves:36,obstacles:64,turrets:20,route:400,searchAttempts:100};
const fail=(b,m)=>{if(!b)throw Error(m)};
const finite=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const copy=o=>JSON.parse(JSON.stringify(o));
function rng(seed){let n=seed>>>0;return()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}}
function legacyDraft(input={}){
 const id=String(input.id??"2-2"),m=/^([1-9]\d*)-([0-4])$/.exec(id);fail(m&&+m[1]<=1000,"스테이지 ID: 1~1000-0~4");
 const seed=Number(input.seed??271828),duration=Number(input.duration??45),difficulty=Number(input.difficulty??3),pattern=String(input.pattern??"mixed"),terrain=String(input.terrain??"brick"),attempt=Number(input.attempt??0);
 fail(integer(seed,0,2147483647)&&integer(duration,20,90)&&integer(difficulty,1,10)&&PATTERNS.includes(pattern)&&THEMES.includes(terrain)&&integer(attempt,0,99),"제작 설정 범위 오류");
 const r=rng(seed+Number(m[1])*7919+Number(m[2])*113+attempt*65537),pick=a=>a[Math.floor(r()*a.length)];
 const d={schema:2,gridCols:5,id,seed,attempt,duration,tier:+m[1]%10===0||pattern==="boss"?3:difficulty>=5?2:1,difficulty,pattern,terrain,notes:"",loadout:{left:"pistol",right:"pistol",leftLevel:1,rightLevel:1,skills:{}},criteria:{minHp:25,maxSimpleWinRate:.35,requireMovement:true,requireAlternative:false},phases:[],waves:[],obstacles:[],turrets:[],route:[[0,207,460]],terrainSegments:[{start:0,end:duration,kind:terrain}],revision:1};
 const phaseKinds=["intro","teach","pressure","relief","finale"];
 for(let i=0;i<5;i++)d.phases.push({name:phaseKinds[i],start:Math.round(i*duration/5),end:Math.round((i+1)*duration/5),intensity:[2,4,7,3,9][i],intent:["observe","choose-side","switch-lane","recover","combine"][i]});
 const rows=new Set();const oc=new Set();
 function block(col,row,kind){const w=OBSTACLES[kind];if(col+w>5)return;for(let x=col;x<col+w;x++)if(oc.has(x+","+row))return;const fill=Array.from({length:5},(_,i)=>oc.has(i+","+row)||i>=col&&i<col+w).filter(Boolean).length;if(fill>3)return;for(let x=col;x<col+w;x++)oc.add(x+","+row);d.obstacles.push({col,row,kind});rows.add(row);}
 const count=Math.min(12,3+Math.floor(difficulty*.8)),types=terrain==="dirt"?["crate","rock","sandbags"]:terrain==="asphalt"?["concrete_barrier","wrecked_car","road_barrier"]:["barrel","crate","broken_wall","concrete_barrier_wide"];
 for(let i=0;i<count;i++){const row=-11-Math.floor(i*(duration*32/82.8-2)/Math.max(1,count));const side=(i+attempt)%2;const kind=pick(types);block(side?5-OBSTACLES[kind]:0,row,kind);if(pattern==="corridor"&&i%2===0)block(side?0:3,row,"concrete_barrier_wide");}
 const form=pattern==="corridor"?["line","blockade","stagger"]:pattern==="ambush"?["pincer","diagonal","rear"]:pattern==="pincer"?["pincer","vee"]:pattern==="rear"?["rear","pincer"]:pattern==="escort"||pattern==="boss"?["escort","row"]:pattern==="blockade"?["blockade","row"]:pattern==="gauntlet"?["stagger","pincer","zigzag"]:["row","vee","diagonal","pincer","stagger","zigzag","rear"];
 const waveN=Math.min(20,Math.max(5,Math.round(duration/(5.2-difficulty*.26))));
 for(let i=0;i<waveN;i++){const t=Math.round((1.5+i*(duration-5)/(waveN-1))*60),phase=d.phases.find(p=>t/60>=p.start&&t/60<p.end)||d.phases[4],pressure=phase.intensity;
 const count=Math.min(12,Math.max(2,Math.round(1+difficulty*.55+pressure*.24+(r()-.5)*2)));const formation=pick(form),type=i===0?"walker":pick(difficulty>=4?["walker","runner","animal","clown","tank"]:["walker","runner","animal"]);
 d.waves.push({tick:t,formation,type,count,spacing:Math.max(8,24-difficulty),side:formation==="rear"?"rear":formation==="pincer"?"both":pick(["front","front","left","right"]),motion:"chase",attack:"native",offset:0,intent:phase.intent});}
 if(d.tier===3)d.waves.push({tick:Math.round((duration-8)*60),formation:"line",type:"boss",count:1,spacing:18,side:"front",motion:"chase",attack:"native",offset:0,intent:"boss"});
 d.waves.sort((a,b)=>a.tick-b.tick);return d;
}

 // Shared checks for every draft and search candidate; terrain metadata is not a visual approval.
 function terrainQuality(id,duration,spec){
  const [depth,lane]=id.split("-").map(Number),seed=C.background.seed({node:{depth,lane}},spec.variant);
  const groups={dirt:[[0,1,2,3,4,5,6,7],[8,9,10,11,12,13,14,15],[16,17,18,19,20,21,22,23]],stone:[[24,27],[26,28,31],[25,29,30]],grass:[[48,50,53],[49,52,55],[51,54]],brick:[[45,69],[40,41,43,47,67,70,71],[42,44,46,65,66]],roadStone:[[24,27],[26,28,31],[58,59,60,61,62,63]]},lanes=[[34,35,36,37,39,56,57],[38],[33],[32]];
  const cols=C.background.cols,rows=C.background.rows,count=cols*rows,flags=new Set(),first=Math.floor(-(Math.ceil(duration*32/C.background.tileSize)+1)/(rows*2))*2;
  let cells=0,soil=0,pairs=0,repeated=0,brickPairs=0,brickError=0,prev=null;
  for(let block=first;block<=1;block++){
   const tiles=C.background.block(seed,block,spec);if(tiles.length!==count){flags.add("TERRAIN_TILE_COUNT");continue;}
   for(let i=0;i<count;i++){
    const a=tiles[i],x=i%cols,y=Math.floor(i/cols),allow=a.family==="asphalt"?lanes[a.laneStrength]:groups[a.family]?.[a.family==="dirt"?a.tone:a.grade-1];
    if(!allow?.includes(a.tile))flags.add("TERRAIN_CLASSIFICATION");
    if(a.family==="asphalt"&&(a.flip||a.grade!==4||a.laneStrength&&x!==a.laneAxis))flags.add("TERRAIN_LANE_AXIS");
    cells++;soil+=+(a.family==="dirt");
    for(const [b,ai,bi] of [[x?tiles[i-1]:null,3,1],[y?tiles[i-cols]:prev?.[count-cols+x],0,2]]){
     if(!b)continue;pairs++;repeated+=+(a.tile===b.tile);
     if(Math.abs(a.grade-b.grade)>1)flags.add("TERRAIN_MATERIAL_JUMP");
     if(a.family==="dirt"&&b.family==="dirt"&&Math.abs(a.tone-b.tone)>1)flags.add("TERRAIN_SOIL_JUMP");
     if(a.family==="asphalt"&&b.grade<3||b.family==="asphalt"&&a.grade<3)flags.add("TERRAIN_ROAD_TRANSITION");
     if(ai===0&&Math.abs(a.laneStrength-b.laneStrength)>1)flags.add("TERRAIN_LANE_JUMP");
     if(a.family==="brick"&&b.family==="brick"&&a.edges&&b.edges){brickPairs++;brickError+=Math.abs(a.edges[ai]-b.edges[bi]);}
    }
   }prev=tiles;
  }
  const soilRatio=soil/Math.max(1,cells);if(spec.mode==="auto"&&Math.abs(soilRatio-.75)>.012)flags.add("TERRAIN_SOIL_RATIO");
  const repetition=repeated/Math.max(1,pairs),edgeMismatch=brickError/Math.max(1,brickPairs);
  return {passed:flags.size===0,flags:[...flags],cells,soilRatio,repetition,edgeMismatch,score:repetition*2+edgeMismatch,variant:spec.variant};
 }
 
const entrySide=(x,y)=>x<0?"left":x>414?"right":y<0?"front":y>=680?"rear":"inside";
const edgeNames=["front","left","rear","right"];
const edgeSlots={front:[35,85,135,185,235,285,335,380].map(x=>[x,-16]),rear:[35,85,135,185,235,285,335,380].map(x=>[x,680]),left:[70,135,200,265,330,395,460,525,590].map(y=>[-16,y]),right:[70,135,200,265,330,395,460,525,590].map(y=>[430,y])};
// Conservative straight-entry prior: a full-tile envelope, not collision proof.
function entranceSamples(w,entryClear){
 if(w.type==="boss"||w.screenPattern)return [[w.tick,w.anchorX,w.anchorY,24]];
 const result=[],r=Math.max(14,entryClear),speed=C.enemies[w.type]?.speed??57;
 for(let i=0;i<w.count;i++){const [t,x,y]=w.entries?.[i]??[w.tick+i*w.spacing,w.anchorX+i*(w.stepX||0),w.anchorY+i*(w.stepY||0)];
  const tx=x<0?70:x>414?344:x,ty=y<0?80:y>=680?596:y;
  const len=Math.hypot(tx-x,ty-y),steps=Math.max(1,Math.ceil(len/speed*60/4));
  for(let j=0;j<=steps;j++){const f=j/steps;result.push([t+Math.round(f*len/speed*60),x+(tx-x)*f,y+(ty-y)*f,r+4]);}
 }return result;
}
function crossesEntrance(samples,col,row,distance){return samples.some(([t,x,y,r])=>{const top=680+row*82.8+distance(t);return x+r>col*82.8&&x-r<(col+1)*82.8&&y+r>top&&y-r<top+82.8;});}
function blockedEntrance(w,e,entryClear,objects,distance){
 const samples=entranceSamples({...w,count:1,entries:[e]},entryClear);
 return objects.some(o=>Array.from({length:OBSTACLES[o.kind]??1},(_,i)=>i).some(i=>crossesEntrance(samples,o.col+i,o.row,distance)));
}
function spawnQuality(def){
 const e=def.spawns.filter(z=>!["tank","boss"].includes(z[1])),sides=new Set(),flags=[],repeated=[];
 for(let i=0;i<e.length;i++){const a=e[i],side=entrySide(a[2],a[3]);sides.add(side);if(side==="inside")flags.push("INTERIOR_ZOMBIE_SPAWN");for(let j=i-1;j>=0&&a[0]-e[j][0]<=60;j--){const b=e[j];if(Math.hypot(a[2]-b[2],a[3]-b[3])<42){repeated.push([b[0],a[0],side]);break;}}}
 if(repeated.length)flags.push("REPEATED_ENTRY_CLUSTER");
 let singleSideWindows=0,windows=0;
 for(let t=0;t<=def.duration*60;t+=120){const recent=e.filter(z=>z[0]>=t&&z[0]<t+300);if(recent.length<5)continue;windows++;if(new Set(recent.map(z=>entrySide(z[2],z[3]))).size<2)singleSideWindows++;}
 if(e.length>=12&&(sides.size<3||singleSideWindows>Math.max(1,windows*.30)))flags.push("ENTRY_DIRECTION_MONOTONY");
 return {passed:!flags.length,flags:[...new Set(flags)],repeated:repeated.length,examples:repeated.slice(0,8),sides:[...sides],singleSideWindows,windows};
}
function crowdFrame(enemies){
 const a=enemies.filter(e=>e.hp>0&&!e.behavior?.screenPattern&&!["tank","boss"].includes(e.type)&&e.x>=15&&e.x<=399&&e.y>=20&&e.y<=660),n=a.length,neighbors=Array.from({length:n},()=>[]),overlap=new Set();
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(a[i].x-a[j].x,a[i].y-a[j].y);if(d<18){overlap.add(i);overlap.add(j);}if(d<65){neighbors[i].push(j);neighbors[j].push(i);}}
 const visited=new Set();let chain=0;
 for(let i=0;i<n;i++){if(visited.has(i))continue;const group=[i];visited.add(i);for(let j=0;j<group.length;j++)for(const k of neighbors[group[j]])if(!visited.has(k)){visited.add(k);group.push(k);}
  if(group.length<5)continue;const mx=group.reduce((s,k)=>s+a[k].x,0)/group.length,my=group.reduce((s,k)=>s+a[k].y,0)/group.length;let xx=0,yy=0,xy=0;for(const k of group){const x=a[k].x-mx,y=a[k].y-my;xx+=x*x;yy+=y*y;xy+=x*y;}xx/=group.length;yy/=group.length;xy/=group.length;const disc=Math.hypot(xx-yy,2*xy),major=Math.sqrt((xx+yy+disc)/2),minor=Math.sqrt(Math.max(0,(xx+yy-disc)/2));if(major>=32&&minor<Math.max(9,major*.14))chain=Math.max(chain,group.length);
 }
 return {n,overlap:overlap.size,overlapRatio:overlap.size/Math.max(1,n),chain};
}

 function densityQuality(d,definition){
  const n=definition.spawns.length,objects=definition.obstacles.length,seconds=d.duration,stop=C.arenaTick(definition),arenaDistance=C.stageDistance(definition,stop);
  const minimumEnemies=Math.ceil(seconds*(d.criteria?.minEnemyRate??(d.tier===3?1.8:2.5))),minimumObjects=Math.max(7,Math.ceil(Math.min(seconds,stop/60)*.25)+5),flags=[];
  if(n<minimumEnemies)flags.push("DENSITY_TOO_FEW_ENEMIES");if(objects<minimumObjects)flags.push("DENSITY_TOO_FEW_OBJECTS");
  let visible=0,empty=0,samples=0;
  for(let t=0;t<=seconds;t+=.5){const k=definition.obstacles.filter(([c,row,w,h])=>{const y=680+row*82.8+C.stageDistance(definition,t*60);return y<650&&y+h*82.8>30;}).length;visible+=k;empty+=+(k<2);samples++;}
  const meanVisibleObjects=visible/samples;if(meanVisibleObjects<2.5||empty/samples>.25)flags.push("DENSITY_OBJECT_GAPS");
  const arena=definition.obstacles.filter(([c,row,w,h])=>{const y=680+row*82.8+arenaDistance;return y<650&&y+h*82.8>30;});const arenaRatio=arena.reduce((n,o)=>n+o[2]*o[3],0)/(5*680/82.8);if(definition.bossEncounter&&Number.isFinite(stop)&&(arena.length<5||arenaRatio>.26||!arena.some(o=>o[0]<3)||!arena.some(o=>o[0]>=2)))flags.push("ARENA_OBJECT_LAYOUT");
  const ordinary=definition.spawns.filter(e=>!["boss","tank"].includes(e[1]));
   for(const e of definition.spawns.filter(e=>["boss","tank"].includes(e[1]))){const t=e[0];if(d.finaleTank||!ordinary.some(z=>z[0]>=t&&z[0]<=t+300)||ordinary.filter(z=>z[0]>=t&&z[0]<=t+600).length<3)flags.push("LARGE_ENEMY_MIXED_WAVES_REQUIRED");if(!e[4]?.screenPattern||!["stationary","zigzag","curve"].includes(e[4]?.motion)||!finite(e[4]?.hpMultiplier,e[1]==="boss"?10:5,e[1]==="boss"?15:7))flags.push("LARGE_ENEMY_PATTERN_HP_REQUIRED");for(let dt=0;dt<=600;dt+=120){const dist=C.stageDistance(definition,t+dt),visible=definition.obstacles.filter(([c,row,w,h,kind])=>kind!=="turret_base"&&680+row*82.8+dist<650&&680+(row+h)*82.8+dist>30);if(visible.length<3)flags.push("LARGE_ENEMY_OBJECT_GAP");}}
   const ticks=[0,...definition.spawns.map(z=>z[0])],maxSpawnGap=Math.max(...ticks.slice(1).map((t,i)=>(t-ticks[i])/60));
  if(maxSpawnGap>5)flags.push("DENSITY_SPAWN_GAP");const entry=spawnQuality(definition);flags.push(...entry.flags);
  return {passed:!flags.length,flags,enemies:n,objects,minimumEnemies,minimumObjects,meanVisibleObjects,lowObjectFraction:empty/samples,maxSpawnGap,arenaObjects:arena.length,arenaRatio,stopTick:stop,entry};
 }

function regionalStage(seed,displayId){
 const m=/^([1-9]\d*)-([1-9]\d*)$/.exec(String(displayId));fail(m&&Number(m[1])<=100,"지역-스테이지 번호");
 const zone=C.atlasGrow(seed,0,0,Number(m[1])).regions[Number(m[1])-1];
 const record=zone.records.find(p=>p.n.displayId===displayId);fail(record,"해당 지도에 없는 스테이지: "+displayId);return record.n;
}
// Public 1-1 is the first atlas node. Derive the exception from the map
// rather than a draft-provided label or the region's generic intro role.
function allowsRepeatedMovement(d){
 if(d.tier===3)return false;
 const seed=d.progression?.mapSeed??42;
 return C.atlasGrow(seed,0,0,1).regions[0].start.n.id===d.id;
}
// Easy moving clears are not difficulty defects. Keep the measured rate for review.
function simpleRouteLimit(d){return 1;}
function precisionFlags(d,flags){
 // Region 1 ordinary stages may offer a safe corner after the player moves.
 // No-input death and fragile-input checks remain mandatory.
 return flags.filter(flag=>flag!=="NO_ESSENTIAL_ACTION"&&!(d.mapRegion===1&&d.tier!==3&&flag==="STATIC_POSITION_CLEAR"));
}
const precisionMemo=new Map();
function measuredPrecision(id,definition,state,options){
 const key=JSON.stringify([id,definition,state,options]);
 if(precisionMemo.has(key))return copy(precisionMemo.get(key));
 const result=precision.analyze(id,definition,state,options);
 precisionMemo.set(key,copy(result));
 if(precisionMemo.size>12)precisionMemo.delete(precisionMemo.keys().next().value);
 return result;
}
function draftCandidate(input={}){
 readRequiredRules();
 const mapSeed=input.progression?.mapSeed??42;
 if(input.displayId){const n=regionalStage(mapSeed,input.displayId);input={...input,id:n.id};}

 const d=legacyDraft(input); // schema, settings, phase scaffolding only; discard legacy encounters.
 if(typeof input.regionBoss==="boolean")d.tier=input.regionBoss?3:Math.min(2,d.tier);
 if(d.tier!==3&&input.packBurst!==false)d.packBurst=true;
 const tune=input.tuning??{},bounded=(x,a,b,f)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):f;
 d.tuning={density:bounded(tune.density,.85,1.4,1),spacing:Math.round(bounded(tune.spacing,8,28,16)),clearance:bounded(tune.clearance,22,38,22),entryClear:bounded(tune.entryClear,12,36,12),pressure:bounded(tune.pressure,.8,1.4,1),windup:bounded(tune.windup,.8,1.4,1),turretOffset:Math.round(bounded(tune.turretOffset,-2,2,0)),frontBias:Math.round(bounded(tune.frontBias,0,3,0)),arenaAt:bounded(tune.arenaAt,.48,.74,.58),cover:bounded(tune.cover,3,5,4),fireTempo:bounded(tune.fireTempo,.65,1.5,1),waveIntensity:bounded(tune.waveIntensity,.8,1.45,1),turretHp:bounded(tune.turretHp,1,3,1),turretDamage:bounded(tune.turretDamage,.8,1.8,1),sustained:bounded(tune.sustained,0,1,0),turretCadence:bounded(tune.turretCadence,2.5,5,3.5),turretProjectileSpeed:bounded(tune.turretProjectileSpeed,75,130,100),sustainedDamage:bounded(tune.sustainedDamage,16,32,24),fireLanes:bounded(tune.fireLanes,0,1,0)};
 const bg=C.background.forDraft({...d,background:input.background??{version:1,mode:"segments",variant:d.attempt}});d.background={version:bg.version,mode:bg.mode,variant:bg.variant};
 if(bg.mode==="auto"&&bg.variant===0){const candidates=Array.from({length:5},(_,i)=>terrainQuality(d.id,d.duration,{...bg,variant:(d.attempt*6+i)%1000000})).filter(q=>q.passed).sort((a,b)=>a.score-b.score||a.variant-b.variant);fail(candidates.length>0,"background quality");d.background.variant=candidates[0].variant;}
 d.waves=[];d.obstacles=[];d.turrets=[];d.combatProfile="hybrid-v2";d.experience=experience.policy(input.experience);
 d.progression=copy(input.progression??{mapSeed:42,shopSeed:42,purchases:[]});d.progression.policy=C.validateEconomy(d.progression.policy??C.economyPolicy);try{d.loadout=economy.resolve(d.id,d.progression).build;}catch(e){d.economyError=e.message;}
 const n=C.node(d.progression.mapSeed??42,...d.id.split("-").map(Number));const atlas=C.atlasRecord(d.progression.mapSeed??42,n)?.n;d.displayId=atlas?.displayId??d.id;d.mapRegion=atlas?.chapter??n.chapter;d.rewards=copy(input.rewards??{clearCoins:C.defaultStageCoins(n.depth,d.tier,n.checkpoint,d.progression.policy),reward:n.reward,discount:n.discount,killCoins:copy(d.progression.policy.stage.killCoins)});
 const count=Math.max(2,Math.min(8,Math.floor((d.duration-3)/6)));
 const rng2=rng(d.seed+Number(d.id.split("-")[0])*7919+Number(d.id.split("-")[1])*113),layout=rng(d.seed+Number(d.id.split("-")[0])*104729+Number(d.id.split("-")[1])*8191+d.attempt*65537);
 const flip=rng2()<.5,first=flip?285:129,second=flip?129:285;
 // This route is established before any combat placement and is invariant across retry attempts.
 d.route=[[0,207,460]];
 const style=input.routeStyle??["intercept","depth-shift","three-lane","diagonal"][d.attempt%4];
 fail(["intercept","depth-shift","three-lane","diagonal","custom"].includes(style),"route style");d.routeStyle=style;
 if(style==="custom"){fail(Array.isArray(input.authoredRoute)&&input.authoredRoute.length>=2&&input.authoredRoute.length<=20,"custom route required");d.route=copy(input.authoredRoute);fail(JSON.stringify(d.route[0])==="[0,207,460]"&&d.route.every((q,i)=>Array.isArray(q)&&q.length===3&&integer(q[0],0,d.duration*60-180)&&(!i||q[0]-d.route[i-1][0]>=30)&&finite(q[1],45,369)&&finite(q[2],100,650)||i===0&&JSON.stringify(q)==="[0,207,460]"),"custom route bounds");}
 else for(let i=0;i<count;i++){let x=i%2?second:first,y=d.pattern==="gauntlet"&&i%2?520:420;
 if(style==="depth-shift")y=[420,500,350,530][i%4];
 if(style==="three-lane")x=[first,207,second,207][i%4];
 if(style==="diagonal"){x=[first,second,first,second][i%4];y=[420,495,350,520][i%4];}
 d.route.push([30+Math.round(i*(d.duration*60-330)/Math.max(1,count-1)),x,y]);}
 d.answerPlan={version:1,method:"route-first",actions:d.route.slice(1).map(([tick,x,y],i)=>({tick,x,y,intent:i?"move to authored tactical target":"first authored tactical target"}))};
 const p=Number(input.targetExecution??50),target=Number(input.targetWin??50),tol=Number(input.targetTolerance??25);
 fail(integer(p,0,100)&&p%10===0&&finite(target,0,100)&&finite(tol,0,100),"probability target");
 d.criteria.targetEnabled=input.targetEnabled===true;d.criteria.targetExecution=p;d.criteria.targetWin=target;d.criteria.targetTolerance=tol;
 const group=Math.min(5,2+Math.floor(d.difficulty/3));
 function wave(t,type,x,y,n=1,step=0,spacing=30){spacing=spacing===16?d.tuning.spacing:spacing;n=Math.min(n,1+Math.floor((d.duration*60-t)/Math.max(1,spacing)));d.waves.push({tick:t,formation:"line",type,count:Math.max(1,n),spacing,side:y>=680?"rear":x<0?"left":x>414?"right":"front",motion:"chase",attack:"native",offset:0,anchorX:x,anchorY:y,stepX:step,stepY:0,intent:y>=680?"intercept-before-escape":"front-pressure"});}
 // A new pressure packet every ~3 seconds, with long stages using larger waves rather than exceeding 36 slots.
 const packetCount=Math.min(26,Math.max(6,Math.ceil(d.duration/3.6))),targetEnemies=Math.min(215,Math.ceil(d.duration*(d.tier===3?1.8+(d.difficulty-1)*.035:3.1+(d.difficulty-1)*.07)*d.tuning.density*d.tuning.waveIntensity));
 const packetSize=Math.min(13,Math.max(3,Math.ceil((targetEnemies-packetCount*.22)/packetCount)));
 const phaseOffset=Math.floor(layout()*4),sidePatterns={pincer:[1,3,1,0,3,2],corridor:[0,1,0,3,0,2],gauntlet:[0,2,1,3,0,2],ambush:[0,1,3,2,3,1],rear:[0,2,1,2,3,2],crossfire:[1,0,3,0,2,1]},sideOrder=sidePatterns[d.pattern]??[0,1,2,3],tankAt=Math.floor(packetCount*d.tuning.arenaAt),intro=Number(d.id.split("-")[0])<=3&&d.tier!==3;
 const rangedPacket=intro?-1:[4,5,3,6].find(i=>i<packetCount&&i!==tankAt);
 for(let i=0;i<packetCount;i++){
  const t=12+Math.round(i*(d.duration*60-210)/Math.max(1,packetCount-1)),side=d.tuning.frontBias>0&&i%5<d.tuning.frontBias?0:sideOrder[(i+phaseOffset)%sideOrder.length];
  const type=i===0?"walker":i===tankAt?"tank":!intro&&(i===rangedPacket||i%6===4)?"clown":i%4===2?"runner":i%7===5?"animal":"walker";
  if(type==="tank"){const boss=d.tier===3;wave(t,boss?"boss":"tank",207,84,1);Object.assign(d.waves.at(-1),{screenPattern:true,motion:intro&&Number(d.id.split("-")[0])===1?"stationary":boss?(d.attempt%2?"curve":"zigzag"):"zigzag",hpMultiplier:boss?10:5,amplitude:55,period:5,speedFactor:2,attack:"fan",heading:90,windup:boss?1.2:intro?1:.8,cooldown:(boss?2.8:intro?3.2:2.1)*d.tuning.fireTempo,bulletCount:boss?3:intro?2:4,bulletSpread:boss?62:intro?42:48,bulletSpeed:boss?85:intro?90:105,bulletRadius:boss?7:5,bulletLife:intro?3.5:5,damageFactor:boss?.42:intro?.45:.55,aimMode:"track",attackRange:650});wave(t+40,"walker",side%2?-16:430,260,packetSize,0,16);continue;}
  if(type==="clown"){wave(t,"clown",side%2?-16:430,160,1);wave(t+35,"walker",side%2?430:-16,470,packetSize,0,16);continue;}
  const phase=d.phases.find(p=>t/60>=p.start&&t/60<p.end)||d.phases.at(-1);const pulse=[.85,1,1.18,.78,1.18][d.phases.indexOf(phase)]??1;const n=Math.max(3,Math.min(14,Math.round(packetSize*pulse)+(i%4===3?1:0)));
  if(side===0)wave(t,type,side===0?70:130,-16,n,Math.min(40,Math.floor(270/Math.max(1,n-1))),16);
  else if(side===2)wave(t,type,330,680,n,-Math.min(35,Math.floor(270/Math.max(1,n-1))),16);
  else wave(t,type,side===1?-16:430,150+Math.round(layout()*370),n,0,16);
 }
 const street=d.terrain==="asphalt"||d.terrain==="stone";
 const obTypes=street?["concrete_barrier","road_barrier","generator","sandbags","barrel"]:d.terrain==="dirt"?["crate","rock","sandbags","barrel"]:["crate","barrel","rock","sandbags","road_barrier"];
 d.waves.sort((a,b)=>a.tick-b.tick);
 const scrollDef={duration:d.duration,spawns:d.waves.filter(w=>w.type==="boss").map(w=>[w.tick,"boss"])},arenaTick=C.arenaTick(scrollDef),distance=t=>C.stageDistance(scrollDef,t),arenaRow=Math.floor(distance(arenaTick)/82.8);
 if(input.turretEnabled!==false){
  const col=d.attempt%2?4:0,row=-8-arenaRow+d.tuning.turretOffset,angle=90;
  d.turrets.push({col,row,kind:"gun_turret",fire:"fan",angle,rotation:180,range:520,windup:.75,cooldown:1.8,count:5,speed:100,spread:55,damage:12+d.difficulty,hp:100,destructible:true,aimMode:"track",startTick:90,endTick:d.duration*60-60,radius:5,life:5});
  const depth=Number(d.id.split("-")[0]),lane=Number(d.id.split("-")[1]),count=Number(input.turretCount??5);if(intro)Object.assign(d.turrets[0],{fire:"aimed",count:1,spread:0,windup:1,cooldown:3.5,speed:90,damage:5,endTick:arenaTick-1});fail(integer(count,1,5),"turret count 1..5");d.turretCount=count;d.turretEnabled=true;
  for(let i=1;i<count;i++){const q=copy(d.turrets[0]);Object.assign(q,{col:i%2?4-col:col,row:-5-i-arenaRow,angle:90,fire:"fan",count:5,spread:55,speed:95,windup:.8,cooldown:1.8,startTick:180+i*90,endTick:d.duration*60-60});d.turrets.push(q);}
  // Attack objects use distinct actual engine-supported patterns, rather than cosmetic substitutions.
  const profiles=[
   {kind:"gun_turret",fire:"aimed",count:1,speed:90,radius:5,spread:0,windup:1,cooldown:3.5,damage:5},
   {kind:"dual_gun_turret",fire:"fan",count:2,speed:112,radius:3,spread:30,windup:.85,cooldown:2.8,damage:4},
   {kind:"fortified_gun_turret",fire:"aimed",count:1,speed:75,radius:8,spread:0,windup:1.3,cooldown:3.8,damage:10},
   {kind:"gun_turret",fire:"fan",count:3,speed:100,radius:4,spread:58,windup:1,cooldown:3.2,damage:5},
   {kind:"dual_gun_turret",fire:"cross",count:4,speed:82,radius:3,spread:0,windup:1.2,cooldown:4,damage:4}
  ];
  if(!(depth===1&&lane===1)){const offset=(depth*2+lane+d.attempt)%profiles.length;
   const selected=d.turrets.map((_,i)=>profiles[(offset+i*2)%profiles.length]);
   if(!intro&&!selected.some(p=>p.speed<=120&&p.count>=3&&p.radius>=4)){
    const gun=selected.findIndex(p=>p.kind==="gun_turret");
    selected[gun<0?selected.length-1:gun]=profiles[3];
   }
   d.turrets.forEach((q,i)=>{const profile=selected[i];Object.assign(q,profile,{startTick:i===0?90:Math.round(arenaTick*.48),endTick:i===0?Math.round(arenaTick*.53):arenaTick-1});});
  }
  // Align every firing window to an actually visible turret and a fair, dodgeable telegraph.
  for(const [i,q] of d.turrets.entries()){
   const start=Math.round((.09+.40*i/Math.max(1,d.turrets.length-1))*arenaTick),end=Math.round((i===d.turrets.length-1?.96:.52)*arenaTick);
   const targetY=100+(i%3)*82.8+d.tuning.turretOffset*24;
   q.row=-Math.max(1,Math.round((680+distance(start)+41.4-targetY)/82.8));while(d.turrets.slice(0,i).some(t=>t.col===q.col&&t.row===q.row))q.row--;
   q.startTick=Math.max(60,start);q.endTick=(d.duration+45)*60;
   const damage=q.kind==="fortified_gun_turret"?22:q.fire==="cross"?7:q.count===2?9:q.count===3?9:15;
   q.hp=Math.round((180+Math.max(0,d.tier-1)*30+Math.max(0,d.difficulty-3)*12)*(q.kind==='fortified_gun_turret'?1.4:1)*d.tuning.turretHp);
   q.damage=Math.max(q.count===1?11:8,Math.min(36,damage*d.tuning.pressure*d.tuning.turretDamage));
   q.cooldown=Math.max(1.9,q.cooldown*.77/d.tuning.pressure);
   q.windup=Math.max(.8,Math.min(5,q.windup*d.tuning.windup));
    if(intro){q.fire="aimed";q.count=1;q.spread=0;q.speed=100;q.radius=5;q.life=3.5;q.cooldown=3.2*d.tuning.fireTempo;q.windup=1;}else q.cooldown=Math.min(8,q.cooldown*d.tuning.fireTempo);
   if(d.tuning.sustained>=.5){q.range=650;q.life=5.5;q.hp=Math.max(q.hp,360);q.damage=d.tuning.sustainedDamage;q.cooldown=d.tuning.turretCadence;q.windup=1.2;q.speed=q.count>=3&&q.radius>=4?Math.min(120,d.tuning.turretProjectileSpeed):d.tuning.turretProjectileSpeed;}
  }
  d.criteria.requireProjectileContrast=!intro;
 }
 
 // Choose safe object cells along the whole scrolling route.
 // Preserve staggered, physically open projectile lanes. Cover is still allocated around them.
 const fireLanes=[];
 if(d.tuning.fireLanes>=.5)for(const turret of d.turrets){
  let times=[];for(let tick=turret.startTick+72;tick<=Math.min(d.duration*60,turret.startTick+600);tick+=72){
   const x=(turret.col+.5)*82.8,y=680+(turret.row+.5)*82.8+distance(tick);
   if(y<42||y>638||Math.hypot(x-207,y-460)>turret.range||Math.abs(y-460)<85)continue;
   times.push({tick,x,y});
  }
  if(times.length){const picks=[times[Math.floor(times.length*.25)],times[Math.floor(times.length*.7)]];for(const p of picks){const length=Math.hypot(207-p.x,460-p.y),travel=length/turret.speed*60;for(let k=1;k<10;k++){const f=k/10;fireLanes.push([p.tick+travel*f,p.x+(207-p.x)*f,p.y+(460-p.y)*f,6]);}}}
 }
 const occupied=new Set(d.turrets.map(t=>t.col+","+t.row)),maxRow=Math.floor((680+distance(arenaTick)-30)/82.8),targetObjects=Math.max(8,Math.ceil(arenaTick/60*.34)+5);
 const authored=[];let px=207,py=460,ri=0;for(let tick=0;tick<=d.duration*60;tick+=6){while(ri+1<d.route.length&&d.route[ri+1][0]<=tick)ri++;const dx=d.route[ri][1]-px,dy=d.route[ri][2]-py,m=Math.hypot(dx,dy);if(m){px+=dx/m*Math.min(18,m);py+=dy/m*Math.min(18,m);}authored.push([tick,px,py]);}
 const fits=(col,row)=>{if(occupied.has(col+","+row))return false;const x=col*82.8;if(d.waves.some(w=>{if(!w.screenPattern)return false;const amp=w.motion==="stationary"?0:w.amplitude??55,vertical=w.motion==="curve"?25:0;return x+82.8>w.anchorX-amp-30&&x<w.anchorX+amp+30&&680+row*82.8+distance(w.tick)<w.anchorY+vertical+30&&680+(row+1)*82.8+distance(arenaTick)>w.anchorY-vertical-30;}))return false;const overlap=(t,a,b,r)=>{const y=680+row*82.8+distance(t);return a+r>x&&a-r<x+82.8&&b+r>y&&b-r<y+82.8;};if(authored.some(([t,a,b])=>overlap(t,a,b,d.tuning.clearance)))return false;
  return true;};
 const place=(col,row)=>{if(!fits(col,row))return false;const filled=Array.from({length:5},(_,x)=>occupied.has(x+","+row)).filter(Boolean).length;if(filled>=3)return false;let kind=obTypes[Math.floor(layout()*obTypes.length)],left=col;
  if(street&&(col===0||col===4)&&filled<=1&&!d.obstacles.some(o=>o.kind==="wrecked_car"&&Math.abs(o.row-row)<5)&&Math.abs(row)%3===0){const start=col===0?0:3;if(fits(start,row)&&fits(start+1,row)){left=start;kind="wrecked_car";}}
  const width=OBSTACLES[kind];for(let x=left;x<left+width;x++)occupied.add(x+","+row);d.obstacles.push({col:left,row,kind});return true;};
 // Cover first: optimize the least-covered live screen samples, then assign each entrance around cover.
 const times=Array.from({length:Math.ceil(arenaTick/30)+1},(_,i)=>Math.min(arenaTick,i*30));
 for(const w of d.waves.filter(w=>w.screenPattern))for(let dt=0;dt<=600;dt+=30)times.push(w.tick+dt);
 const samples=[...new Set(times)].sort((a,b)=>a-b).map(t=>({t,dist:distance(t),need:d.tuning.cover,large:d.waves.some(w=>w.screenPattern&&t>=w.tick&&t<=w.tick+600),count:0}));
 const visibleAt=(row,s)=>680+row*82.8+s.dist<650&&680+(row+1)*82.8+s.dist>30;
 const candidates=[];for(let row=-maxRow;row<=-1;row++)for(let col=0;col<5;col++)if(fits(col,row)){const seen=samples.filter(s=>visibleAt(row,s));if(seen.length)candidates.push({row,col,seen,jitter:layout()*.35});}
 const rowFill=row=>Array.from({length:5},(_,x)=>occupied.has(x+","+row)).filter(Boolean).length;
 while(d.obstacles.length<Math.min(42,targetObjects+12)){
  const need=samples.some(s=>s.count<(s.large?Math.max(3,s.need):s.need));if(!need&&d.obstacles.length>=targetObjects)break;
  let best=null,bestScore=-Infinity;
  for(const q of candidates){if(occupied.has(q.col+","+q.row)||rowFill(q.row)>=2||(street||input.pinSafeCover===true)&&q.col===2)continue;
   const benefit=q.seen.reduce((v,s)=>v+Math.max(0,s.need-s.count)*(s.large?2:1),0);
   const oversupply=q.seen.filter(s=>s.count>=s.need+2).length;
   const adjacent=d.obstacles.filter(o=>o.col===q.col&&Math.abs(o.row-q.row)<=1).length;
   const occlusion=fireLanes.filter(([tick,x,y,r])=>{const top=680+q.row*82.8+distance(tick);return x+r>q.col*82.8&&x-r<(q.col+1)*82.8&&y+r>top&&y-r<top+82.8;}).length;
   const score=benefit-oversupply*.8-adjacent*4-occlusion*5+q.jitter+(street?((q.col===0||q.col===4)?4:(q.col===2?-8:-1)):((q.col===0||q.col===4)?-.35:.2));
   if(score>bestScore){bestScore=score;best=q;}
  }
  if(!best||bestScore<=0&&d.obstacles.length>=targetObjects)break;
  if(place(best.col,best.row))for(const s of best.seen)s.count++;else candidates.splice(candidates.indexOf(best),1);
 }
 // A packet is a timing group, not a column of identical spawn points.
  const previous=[],objects=[...d.turrets,...d.obstacles];
  for(const w of d.waves){if(w.type==="boss"||w.screenPattern)continue;
   const preferred=edgeNames.includes(w.side)?w.side:"front",others=edgeNames.filter(s=>s!==preferred),n=w.count,entries=[];let last=w.tick-1;
   for(let i=0;i<n;i++){
    const remaining=n-i-1,t=Math.max(last+1,Math.min(d.duration*60-remaining,w.tick+i*Math.max(12,w.spacing)+(i?Math.floor(layout()*9):0)));
    const sidePlan=i===0||i%3===1?preferred:others[(i+phaseOffset+d.attempt)%others.length],choices=[];
    for(const side of edgeNames)for(const [x,y] of edgeSlots[side]){
     if(previous.some(a=>Math.abs(t-a[0])<=60&&Math.hypot(x-a[1],y-a[2])<50))continue;
     const e=[t,x,y];if(blockedEntrance(w,e,d.tuning.entryClear,objects,distance))continue;
     const recent=previous.filter(a=>Math.abs(t-a[0])<=150&&entrySide(a[1],a[2])===side).length;
     choices.push({e,score:(side===sidePlan?0:2)+recent*.55+layout()});
    }
    choices.sort((a,b)=>a.score-b.score);fail(choices.length>0,"no dispersed entrance");const e=choices[0].e;entries.push(e);previous.push(e);last=t;
   }
   w.entries=entries;w.tick=entries[0][0];w.formation="stagger";w.intent="dispersed pursuit entrances";
  }
  d.notes="Hybrid v2: cover-first spatial allocation, independent dispersed entries, mixed large phases and actual pressure/crowd validation.";

 return d;
}
function compile(d){
 fail(d&&d.schema===2&&d.gridCols===5&&/^[1-9]\d*-[0-4]$/.test(d.id)&&+d.id.split("-")[0]<=1000,"draft schema/id");
 fail(integer(d.duration,20,90)&&integer(d.tier,1,3)&&integer(d.difficulty,1,10)&&PATTERNS.includes(d.pattern)&&THEMES.includes(d.terrain),"draft settings");
 fail(Array.isArray(d.obstacles)&&d.obstacles.length<=64&&Array.isArray(d.waves)&&d.waves.length>0&&d.waves.length<=36&&Array.isArray(d.turrets)&&d.turrets.length<=20,"draft limits");
 fail(d.criteria&&finite(d.criteria.minHp,1,100)&&finite(d.criteria.maxSimpleWinRate,0,1)&&typeof d.criteria.requireMovement==="boolean"&&typeof d.criteria.requireAlternative==="boolean","criteria");
 if(d.criteria.minEnemyRate!==undefined)fail(d.tier!==3&&finite(d.criteria.minEnemyRate,2,2.5),"nonboss enemy rate 2..2.5 per second");
 fail(d.loadout&&["pistol","shotgun","rifle"].includes(d.loadout.left)&&["pistol","shotgun","rifle"].includes(d.loadout.right)&&integer(d.loadout.leftLevel,1,20)&&integer(d.loadout.rightLevel,1,20)&&d.loadout.skills&&Object.entries(d.loadout.skills).every(([k,v])=>C.skills.some(s=>s.id===k)&&integer(v,0,5)),"loadout");
 fail(Array.isArray(d.route)&&d.route.length>0&&d.route.length<=400&&d.route.every((p,i)=>Array.isArray(p)&&p.length===3&&integer(p[0],0,(d.duration+45)*60)&&(i?p[0]>d.route[i-1][0]:p[0]===0)&&finite(p[1],12,402)&&finite(p[2],12,668)),"route");
 function validateSegments(items,key,validate){fail(Array.isArray(items)&&items.length>0&&items.length<=36,key+" count");let end=0;for(const p of items){fail(p&&finite(p.start,0,d.duration)&&finite(p.end,0,d.duration)&&p.start===end&&p.end>p.start&&validate(p),key+" must be ordered, contiguous, valid");end=p.end;}fail(end===d.duration,key+" must cover full duration");}
 validateSegments(d.phases,"phases",p=>typeof p.name==="string"&&p.name.length<=80&&typeof p.intent==="string"&&p.intent.length<=240&&integer(p.intensity,1,10));
 validateSegments(d.terrainSegments,"terrain",p=>THEMES.includes(p.kind));
 const background=C.background.forDraft(d);
 fail(integer(d.revision,1,9999)&&integer(d.seed,0,2147483647)&&integer(d.attempt,0,99),"revision/seed");
 fail(d.criteria.requireMovement===true,"무조작 실패 필수: 해제 불가");
 if(d.criteria.targetEnabled!==undefined)fail(typeof d.criteria.targetEnabled==="boolean"&&integer(d.criteria.targetExecution,0,100)&&d.criteria.targetExecution%10===0&&finite(d.criteria.targetWin,0,100)&&finite(d.criteria.targetTolerance,0,100),"probability target");
 if(d.environment)fail(finite(d.environment.radius,70,160)&&finite(d.environment.damage,20,160)&&finite(d.environment.selfDamage,0,50)&&finite(d.environment.turretMultiplier,.25,4),"environment settings");
 const unsupported=[],occupied=new Set(),obstacles=[];
 const hybrid=["hybrid-v1","hybrid-v2"].includes(d.combatProfile);fail(d.combatProfile===undefined||hybrid,"unknown combat profile");
 function reserve(col,row,w){fail(integer(col,0,4)&&integer(row,-Math.ceil((680+C.stageDistance({duration:d.duration,spawns:[]},d.duration*60))/82.8)-2,-1)&&col+w<=5,"grid bounds");for(let x=col;x<col+w;x++){let k=x+","+row;fail(!occupied.has(k),"overlapping object "+k);occupied.add(k);}fail(Array.from({length:5},(_,x)=>occupied.has(x+","+row)).filter(Boolean).length<=3,"corridor narrower than two cells");}
 for(const o of d.obstacles){fail(Object.hasOwn(OBSTACLES,o.kind),"unknown obstacle");let w=OBSTACLES[o.kind];reserve(o.col,o.row,w);obstacles.push([o.col,o.row,w,1,o.kind]);}
 for(const t of d.turrets){fail(TURRETS.includes(t.kind)&&FIRE.includes(t.fire)&&finite(t.angle,0,360)&&finite(t.rotation,0,360)&&finite(t.range,40,680)&&finite(t.windup,.1,5)&&finite(t.cooldown,.15,10)&&integer(t.count,1,24)&&finite(t.speed,30,500)&&finite(t.spread,0,360)&&finite(t.damage,1,100)&&finite(t.hp,1,5000)&&typeof t.destructible==="boolean","turret settings");reserve(t.col,t.row,1);obstacles.push([t.col,t.row,1,1,"turret_base"]);if(!C.turretModes[t.kind]?.includes(t.fire))unsupported.push("turret:"+t.kind+"/"+t.fire+(t.destructible?"/destructible":""));}

 const spawns=[],scrollDef={duration:d.duration,spawns:d.waves.filter(w=>w.type==="boss").map(w=>[w.tick,"boss"])};
 function blocked(t,type,x,y){const rr=["boss","tank"].includes(type)?24:12;return obstacles.some(([c,row,w,h])=>{const sy=680+row*82.8+C.stageDistance(scrollDef,t);return x+rr>c*82.8&&x-rr<(c+w)*82.8&&y+rr>sy&&y-rr<sy+h*82.8;});}
 for(const [wi,w] of d.waves.entries()){fail(integer(w.tick,1,d.duration*60)&&integer(w.count,1,24)&&integer(w.spacing,1,240)&&TYPES.includes(w.type)&&FORMATIONS.includes(w.formation)&&MOTIONS.includes(w.motion)&&["front","left","right","rear","both"].includes(w.side)&&finite(w.offset,-100,100)&&["native",...FIRE].includes(w.attack),"wave settings");if(hybrid){if(w.type==="boss"||w.type==="tank"){if(w.screenPattern!==true||!["stationary","zigzag","curve"].includes(w.motion)||!["aimed","fan","radial","cross"].includes(w.attack)||w.side!=="front")unsupported.push("hybrid: boss requires screen-relative ranged pattern");}else if(w.screenPattern||!["chase","dash"].includes(w.motion)||w.attack!=="native")unsupported.push("hybrid: ordinary zombies require chase/dash and native attack");}if(!C.motionModes.includes(w.motion))unsupported.push("motion:"+w.motion);if(!C.attackModes.includes(w.attack))unsupported.push("attack:"+w.attack);
 const makeEvent=(t,x,y,i)=>{const event=[t,w.type,x,y];if(w.motion!=="chase"||w.attack!=="native"){const b={motion:w.motion,attack:w.attack,group:"wave-"+wi,member:i,heading:w.heading??(w.side==="rear"?270:w.side==="left"?0:w.side==="right"?180:90),speedFactor:w.speedFactor??1,amplitude:w.amplitude??40,period:w.period??2,activeSeconds:w.activeSeconds??3,windup:w.windup??.6,cooldown:w.cooldown??2,count:w.bulletCount??3,spread:w.bulletSpread??35,bulletSpeed:w.bulletSpeed??170,radius:w.bulletRadius??2,life:w.bulletLife??3,damageFactor:w.damageFactor??1,aimMode:w.aimMode??"track",aimAngle:w.aimAngle??90,range:w.attackRange??260};if(w.screenPattern===true){b.screenPattern=true;b.hpMultiplier=w.hpMultiplier??(w.type==="boss"?10:5);fail(finite(b.hpMultiplier,w.type==="boss"?10:5,w.type==="boss"?15:7),"large enemy HP: tank 5..7x, boss 10..15x walker");}if(C.motionModes.includes(w.motion)&&C.attackModes.includes(w.attack))C.validateBehavior(b);event.push(b);}return event;};
 if(w.entries!==undefined){fail(w.type!=="tank"&&w.type!=="boss"&&Array.isArray(w.entries)&&w.entries.length===w.count&&w.entries.every((p,i)=>Array.isArray(p)&&p.length===3&&integer(p[0],w.tick,d.duration*60)&&(!i||p[0]>w.entries[i-1][0])&&finite(p[1],-16,430)&&finite(p[2],-16,696)&&!blocked(p[0],w.type,p[1],p[2])),"invalid dispersed spawn entries");for(const [i,[t,x,y]] of w.entries.entries())spawns.push(makeEvent(t,x,y,i));continue;}
 const fixed=w.anchorX!==undefined&&w.anchorX!==null&&w.anchorX!=="";
 if(fixed)fail(finite(w.anchorX,-16,430)&&finite(w.anchorY,-16,696)&&finite(w.stepX??0,-100,100)&&finite(w.stepY??0,-100,100),"fixed wave coordinates");
 for(let i=0;i<w.count;i++){if(fixed){const t=w.tick+i*w.spacing,x=w.anchorX+i*(w.stepX||0),y=w.anchorY+i*(w.stepY||0);fail(t<=d.duration*60&&finite(x,-30,444)&&finite(y,-30,710)&&!blocked(t,w.type,x,y),"fixed spawn out of range or blocked");spawns.push(makeEvent(t,x,y,i));continue;}let side=w.side,t=w.tick+i*w.spacing,x=207,y=-16;const n=w.count,frac=n===1?.5:i/(n-1);
 if(w.formation==="pincer"||side==="both")side=i%2?"left":"right";
 if(w.formation==="rear")side="rear";
 if(side==="front"||side==="rear"){x=w.formation==="line"?207:34+346*frac;y=side==="rear"?696:-16;}
 else{x=side==="left"?-16:430;y=110+430*frac;}
 if(w.formation==="vee")t+=Math.round(Math.abs(frac-.5)*60);
 if(w.formation==="zigzag"){if(side==="front"||side==="rear")x=i%2?330:84;else y=i%2?430:200;}
 if(w.formation==="row"||w.formation==="blockade")t=w.tick+Math.floor(i/6)*w.spacing;
 if(w.formation==="ring"){side=["front","right","rear","left"][i%4];x=side==="left"?-16:side==="right"?430:34+346*frac;y=side==="front"?-16:side==="rear"?696:110+430*frac;}
 if(w.formation==="escort"){x=34+346*frac;if(side==="left"||side==="right")x=side==="left"?-16:430;}
 if(w.formation==="split")unsupported.push("formation split movement");
 x=Math.max(-16,Math.min(430,Math.round(x+w.offset)));y=Math.round(y);
 fail(t<=d.duration*60,"wave extends beyond duration");
 if(blocked(t,w.type,x,y)){const rr=[41.4,124.2,207,289.8,372.6].sort((a,b)=>Math.abs(a-x)-Math.abs(b-x)).find(v=>!blocked(t,w.type,v,y));fail(rr!==undefined,"blocked spawn");x=rr;}
 spawns.push(makeEvent(t,x,y,i));}}
 fail(spawns.length<=240,"enemy limit");
 if(hybrid&&d.tier===3&&!spawns.some(e=>e[1]==="boss"))unsupported.push("hybrid: tier 3 requires boss");
 spawns.sort((a,b)=>a[0]-b[0]);if(d.finaleTank===true)fail(d.tier!==3&&spawns.filter(e=>e[1]==="tank").length===1&&spawns.at(-1)[1]==="tank"&&finite(d.finaleHp??3,1,8),"finale tank must be the sole last scheduled large monster");
 const turrets=d.turrets.map((t,i)=>({...t,destructible:true,id:"turret-"+i,aimMode:t.aimMode??"track",startTick:t.startTick??1,endTick:t.endTick??d.duration*60,radius:t.radius??2,life:t.life??3}));
 const reward=d.rewards??{clearCoins:C.node(42,...d.id.split("-").map(Number)).coins,reward:"coin",discount:0,killCoins:{walker:1,runner:1,tank:3,clown:1,animal:1,boss:20}};
 fail(integer(reward.clearCoins,0,100000)&&["coin","skill","weapon"].includes(reward.reward)&&finite(reward.discount,0,.9)&&(reward.reward!=="coin"||reward.discount===0)&&TYPES.every(k=>integer(reward.killCoins?.[k],0,10000)),"reward settings");
 const definition={gridCols:5,tier:d.tier,duration:d.duration,spawns,obstacles,turrets,...(d.combatProfile==="hybrid-v2"?(d.tier===3?{bossEncounter:true}:{survival:true}):{}),economy:copy(reward),route:copy(d.route),design:{pattern:d.pattern,terrain:d.terrain,revision:d.revision,...(d.packBurst===true&&d.combatProfile==="hybrid-v2"&&d.tier!==3?{packBurst:true}:{}),...(hybrid?{combatProfile:d.combatProfile,...(d.combatProfile==="hybrid-v2"?{balance:"horde-v1"}:{})}:{}),...(d.background?{background}:{}),...(d.finaleTank===true?{finaleTank:true,finaleHp:d.finaleHp??3}:{}),...(d.environment?{environment:copy(d.environment)}:{})}};
 return {id:d.id,definition,unsupported:[...new Set(unsupported)]};
}
const {engineRevision:proofRevision,localEngineRevision:localProofRevision}=require("./region-certification.cjs");
function fingerprintDraft(d){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");return C.fingerprint(b.definition);}
function audit(d,route=d.route){const result=replay(d,route),byId=new Map();for(const e of result.trace){if(e.event==="launch")byId.set(e.id,{...e,outcome:"active",endTick:null,minClearance:null});else if(byId.has(e.id)){const b=byId.get(e.id);b.outcome=e.event;b.endTick=e.tick;b.minClearance=e.minClearance;}}return {result:result.result,threats:result.threats,projectiles:[...byId.values()],warnings:result.trace.filter(e=>e.event==="warning"),firstHit:result.trace.find(e=>e.event==="hit")||null};}
function proven(d){const q=economy.resolve(d.id,d.progression??{});fail(economy.key(q.build)===economy.key(d.loadout),"requested loadout does not match coin proof");return q;}
function solverAudit(d,mode="minimum",level="deep"){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");fail(["minimum","primary"].includes(mode),"invalid solver build");const q=mode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save"):proven(d);const result=solver.portfolio(d.id,b.definition,q.state,{level});return {...result,mode,build:q.build,coins:q.coins,definitionFingerprint:C.fingerprint(b.definition),version:C.version};}
function investmentAudit(d,options={}){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");proven(d);const q=economy.resolve(d.id,{...(d.progression??{}),captureShop:true});return investment.analyze(d.id,b.definition,q.lastShop,options);}
function economyQuote(d){return economy.quote(d.id,d.progression??{});}
function growthCatalog(){return {weapons:C.weapons,skills:C.skills,skillCap:C.cap,policy:copy(C.economyPolicy)};}
function policyPreview(p){return economy.policyPreview(p);}
function endlessTest(p,runs){return economy.endlessTest(p,runs);}
function growthCompare(d){return regionalGrowthAudit(d);}
function curve(d,trials=100){const built=compile(d);fail(!built.unsupported.length,"engine unsupported");return probabilityCurve(C,d.id,built.definition,trials,proven(d).state);}
function refineDraft(d,budget=36){
 fail(integer(budget,8,64),"repair budget 8..64");
 const original=copy(d),route=JSON.stringify(d.route),plan=JSON.stringify(d.answerPlan),proof=proven(d),min=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state;
 const history=[],seen=new Set(),candidates=[];let examined=0;
 const check=(x,change)=>{if(examined>=budget)return null;const key=JSON.stringify([x.waves,x.obstacles,x.turrets]);if(seen.has(key))return null;seen.add(key);examined++;
  try{fail(JSON.stringify(x.route)===route&&JSON.stringify(x.answerPlan)===plan,"authored answer changed");const b=compile(x);fail(!b.unsupported.length,"unsupported combat");const good=precision.inspect(x.id,b.definition,proof.state),low=precision.inspect(x.id,b.definition,min),idle=precision.inspect(x.id,b.definition,proof.state,[[0,207,460]]);const margin=x.criteria.minClearance??0;
   const danger=Math.min(good.clearance??1000,low.clearance??1000),safe=(!x.criteria.minClearance||good.projectiles>0&&low.projectiles>0&&good.projectileHits===0&&low.projectileHits===0&&good.zoneHits===0&&low.zoneHits===0&&danger>=margin);
   const contrast=!x.criteria.requireProjectileContrast||idle.projectileHits>0;
   const score=[Number(good.won&&low.won),Number(!idle.won),Number(safe),Number(contrast),Math.min(good.minHpPercent,low.minHpPercent),-good.projectileHits-low.projectileHits,Math.min(80,danger)];
   const row={change,good:{won:good.won,hp:good.minHpPercent,hits:good.projectileHits,clearance:good.clearance,firstDamage:good.firstDamage,escape:good.escape},minimum:{won:low.won,hp:low.minHpPercent,hits:low.projectileHits,clearance:low.clearance},idle:{won:idle.won,hits:idle.projectileHits},safe,contrast,score};history.push(row);const result={draft:x,row,detail:good.detail};candidates.push(result);return result;
  }catch(err){history.push({change,error:err.message});return null;}
 };
 const before=check(original,"original");fail(before,"invalid initial draft");
 // Find the actual closest/hitting projectile source, not a random turret.
 const sorted=before.detail.projectiles.filter(z=>z.minClearance!==null).sort((a,b)=>a.minClearance-b.minClearance);
 const affected=[...new Set(sorted.map(z=>z.source).filter(z=>/^turret-\d+$/.test(z)).map(z=>Number(z.split("-")[1])))];
 for(let i=0;i<d.turrets.length;i++)if(!affected.includes(i))affected.push(i);
 const angle=x=>(x%360+360)%360;
 for(const idx of affected.slice(0,3)){
  const base=d.turrets[idx];if(!base)continue;
  const variants=[...[-30,-15,-5,5,15,30,60,-60].map(n=>({angle:angle(base.angle+n)})),...[-30,-15,15,30,60].map(n=>({startTick:Math.max(1,(base.startTick??1)+n)})),...[-.3,.3,.6].map(n=>({windup:Math.max(.1,Math.min(5,base.windup+n))})),...[-40,40].map(n=>({speed:Math.max(30,Math.min(500,base.speed+n))})),{spread:Math.max(0,base.spread-15)},{spread:Math.min(360,base.spread+15)},{cooldown:Math.min(10,base.cooldown+.4)},{col:Math.max(0,base.col-1)},{col:Math.min(5,base.col+1)}];
  for(const changes of variants){const x=copy(d);Object.assign(x.turrets[idx],changes);check(x,{turret:idx,changes});if(examined>=budget-6)break;}if(examined>=budget-6)break;
 }
 // If escape is the failure, repair only the wave whose timing is nearest that failure.
 const tick=before.row.good.escape?.tick??before.row.good.firstDamage?.tick??Math.round(d.duration*30);
 const waves=d.waves.map((w,i)=>({i,delta:Math.abs(w.tick-tick)})).sort((a,b)=>a.delta-b.delta).slice(0,3);
 for(const {i} of waves){const base=d.waves[i];for(const delta of [-30,30,-60,60]){const x=copy(d);x.waves[i].tick=Math.max(1,Math.min(d.duration*60-(base.count-1)*base.spacing,base.tick+delta));x.waves.sort((a,b)=>a.tick-b.tick);check(x,{wave:i,tick:x.waves.find(w=>w===x.waves[i])?.tick,delta});if(examined>=budget)break;}if(examined>=budget)break;}
 const cmp=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return b[i]-a[i];return 0;};
 candidates.sort((a,b)=>cmp(a.row.score,b.row.score));
 const finalists=[];for(const candidate of candidates.slice(0,Math.min(4,candidates.length))){const x=candidate.draft,b=compile(x);const audit=precision.analyze(x.id,b.definition,proof.state,{full:false});const low=precision.analyze(x.id,b.definition,min,{full:false});finalists.push({candidate,audit,low,flags:[...new Set([...audit.flags,...low.flags])]});}
 finalists.sort((a,b)=>a.flags.length-b.flags.length||cmp(a.candidate.row.score,b.candidate.row.score));const best=finalists[0],x=copy(best.candidate.draft);
 if(JSON.stringify([x.waves,x.obstacles,x.turrets])!==JSON.stringify([d.waves,d.obstacles,d.turrets]))x.revision=d.revision+1;
 // Never imply approval: this is a repair suggestion, full economy/quality verification remains required.
 return {before:before.row,best:{draft:x,change:best.candidate.row.change,screen:best.candidate.row,flags:best.flags,precision:best.audit,minimumPrecision:best.low},examined,history,routePreserved:JSON.stringify(x.route)===route&&JSON.stringify(x.answerPlan)===plan,status:"REPAIR_PREVIEW_ONLY"};
}
function growthPrecision(d,session=null,idleGrowth=null){
 const b=compile(d);fail(!b.unsupported.length,"unsupported combat");fail(d.route.length>=2&&d.route.length<=40,"precision route length");
 const growth=session??regionalGrowth(),pack=growth.buildStates(d,{mandatoryOnly:true}),cache=new Map(),rows=pack.errors.map(e=>({...e,complete:false}));const incomplete=pack.paths.missing.length>0;
 for(const {state,...proof} of pack.states){try{
  const k=economy.key(proof.build)+"|"+C.fingerprint(state.labEconomy??C.economyPolicy);
  if(!cache.has(k)){const selected=growth.answerFor(d,b.definition,state);const route=selected.route;const q=measuredPrecision(d.id,{...b.definition,route},state,{full:false,...(d.mapRegion===1&&d.tier!==3?{staticTests:[]}:{})});cache.set(k,{routeSource:selected.source,route,won:q.base.won,hp:q.base.minHpPercent,projectileHits:q.base.projectileHits,clearance:q.base.clearance,staticWins:q.staticTests.filter(x=>x.won).map(x=>[x.x,x.y]),essentialActions:q.essentialActions,combined:q.combined.map(x=>({trials:x.trials,wins:x.wins,minHpPercent:x.minHpPercent})),flags:precisionFlags(d,q.flags),replays:q.uniqueReplays});}
  rows.push({...proof,complete:!incomplete,missing:pack.paths.missing.length,...cache.get(k)});
 }catch(e){if(e.message==="yield combat slice")throw e;rows.push({mode:proof.mode,policy:proof.policy,error:e.message,complete:false});}}
 const policy=require("./regional-growth.cjs"),movementFlags=new Set(["STATIC_POSITION_CLEAR","NO_ESSENTIAL_ACTION"]);
 const idleExceptions=new Set((idleGrowth?.rows??[]).filter(x=>x.movementException).map(x=>economy.key(x.build)));
 const panel=rows.filter(x=>x.complete&&!x.error).map(x=>({...x,...policy.growthTier(x),buildKey:economy.key(x.build),movementException:idleExceptions.has(economy.key(x.build))||x.flags.some(f=>movementFlags.has(f))}));
 const balance=policy.movementBalance(panel);
 const flags=[...new Set([...(!rows.length||incomplete||!balance.ordinaryBuilds?["GROWTH_COVERAGE_INCOMPLETE"]:[]),...rows.flatMap(x=>x.error||!x.complete?["GROWTH_COVERAGE_INCOMPLETE",...(x.flags??[])]:x.flags.filter(f=>!movementFlags.has(f))),...(!balance.passed&&balance.ordinaryBuilds?["UPGRADED_IDLE_CLEAR"]:[])])];
 return {rows,balance,uniqueBuilds:cache.size,replays:[...cache.values()].reduce((n,x)=>n+x.replays,0),flags,scope:"connected saving paths, real coin purchases, fixed-tick precision checks; other weapon builds remain diagnostic"};
}
function spatialAudit(d,radius=48){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");const st=proven(d).state;return {atlas:spatial.atlas(d.id,b.definition,st),alternatives:spatial.audit(d.id,b.definition,st,{radius})};}
function corridorAudit(d,budget=96){const proof=proven(d),min=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");return design.corridor(d,compile,proof.state,min.state,budget);}
function similarities(d,others=[]){const b=compile(d).definition;const items=[...Object.entries(C.stageData).filter(([id])=>id!==d.id).map(([id,definition])=>({id,definition,source:"published"})),...others.filter(x=>x.id!==d.id).map(x=>({id:x.id,definition:compile(x).definition,source:"draft"}))];return items.map(x=>({id:x.id,source:x.source,...design.similarity(b,x.definition)})).sort((a,b)=>b.score-a.score);}
function rewardAudit(d,options={}){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");return design.reward(d.id,b.definition,proven(d).state,options);}
function reactionAudit(d){
 const b=compile(d);fail(!b.unsupported.length,"unsupported combat");const state=proven(d).state,def=b.definition,base=precision.inspect(d.id,def,state);
 const projectiles=base.detail.projectiles.map(shot=>{const w=base.detail.warnings.filter(q=>q.source===shot.source&&q.fireTick===shot.tick).at(-1);return {id:shot.id,source:shot.source,warningTick:w?.tick??null,launchTick:shot.tick,closestTick:shot.closestTick??null,warningSeconds:w?(shot.tick-w.tick)/60:null,warningToClosestSeconds:w&&shot.closestTick!=null?(shot.closestTick-w.tick)/60:null,clearance:shot.minClearance,outcome:shot.outcome};});
 const delays=[0,6,12,18,24,30].map(dt=>{const route=def.route.map(([t,x,y],i)=>[i?t+dt:t,x,y]);const q=precision.inspect(d.id,def,state,route);return {delayTicks:dt,seconds:dt/60,won:q.won,hp:q.minHpPercent,hits:q.projectileHits,clearance:q.clearance,firstDamage:q.firstDamage,escape:q.escape};});
 // Delayed observations are sampled causally; this controller still knows the authored waypoint schedule.
 const reactive=[];
 for(const delay of [0,9,18,30]){const g=C.verificationStart(copy(state),d.id,def),queue=[];let i=0,overlap=0;
  for(let j=0;j<(def.duration+45)*60&&!g.result;j++){
   queue.push({tick:g.tick,bullets:g.hostile.filter(q=>q.x>=0&&q.x<=414&&q.y>=0&&q.y<=680).map(q=>({x:q.x,y:q.y,vx:q.vx,vy:q.vy,r:q.radius??2,life:q.life})),enemies:g.enemies.filter(q=>q.x>=0&&q.x<=414&&q.y>=0&&q.y<=680).map(q=>({x:q.x,y:q.y,r:q.type==="boss"?24:12})),walls:g.obstacles.map(q=>C.obstacleRect(g,q))});if(queue.length>delay+1)queue.shift();
   while(i+1<def.route.length&&def.route[i+1][0]<=g.tick)i++;
   if(g.tick%6===0&&queue.length>=delay+1){const q=queue[0],[,tx,ty]=def.route[i];let best=null;
    for(const ox of [-42,0,42])for(const oy of [-42,0,42]){const x=Math.max(12,Math.min(402,tx+ox)),y=Math.max(12,Math.min(668,ty+oy));let score=-Math.hypot(x-tx,y-ty)*.35;
     if(q.walls.some(w=>x+12>w.x&&x-12<w.x+w.w&&y+12>w.y&&y-12<w.y+w.h))continue;
     for(const z of q.enemies)score-=Math.max(0,z.r+45-Math.hypot(x-z.x,y-z.y))*2;
     for(const z of q.bullets){const time=Math.min(z.life,delay/60+.35),c=C.segmentClearance(z.x-x,z.y-y,z.x+z.vx*time-x,z.y+(z.vy+32)*time-y,12+z.r);score-=Math.max(0,30-c)*6;}
     if(!best||score>best.score)best={x,y,score};}
    g.targetX=best?.x??tx;g.targetY=best?.y??ty;
   }C.step(g,C.TICK);if(C.blocked(g,g.x,g.y)||g.enemies.some(z=>C.blocked(g,z.x,z.y,z.type==="boss"?24:12)))overlap++;
  }reactive.push({delayTicks:delay,seconds:delay/60,won:g.result==="won"&&(def.bossEncounter?g.bossKilled:!g.escaped&&g.spawnIndex===def.spawns.length&&g.enemies.length===0)&&!overlap,hp:g.hp,hits:g.threats.hit,escaped:g.escaped});
 }
 return {projectiles,delays,reactive,unwarned:projectiles.filter(q=>q.warningTick===null).length,scope:"actual route-delay and causal delayed-observation controller; controller knows authored targets; not human reaction statistics"};
}
function precisionAudit(d,full=true){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");return precision.analyze(d.id,b.definition,proven(d).state,{full});}
function playtestPrepare(d,mode="primary"){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");fail(["primary","minimum"].includes(mode),"invalid playtest build");const q=mode==="primary"?proven(d):economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");return {id:d.id,definition:b.definition,state:copy(q.state),build:q.build,mode,version:C.version,fingerprint:C.fingerprint({definition:b.definition,state:q.state})};}
function playtestReview(d,mode,route,stopTick,claimed){
 const prep=playtestPrepare(d,mode),def=prep.definition,limit=Math.ceil((def.duration+45)/C.TICK);
 fail(integer(stopTick,1,limit)&&Array.isArray(route)&&route.length>=1&&route.length<=limit+1&&JSON.stringify(route[0])==="[0,207,460]"&&route.every((q,i)=>Array.isArray(q)&&q.length===3&&integer(q[0],0,stopTick-1)&&(!i||q[0]>route[i-1][0])&&finite(q[1],12,402)&&finite(q[2],12,668)),"invalid playtest input");
 const g=C.verificationStart(copy(prep.state),d.id,def);g.trace=[];let i=0,movement=0,minHp=g.hp,firstDamage=null,lastDamage=null,lastKill=null,overlap=0,events=[],lastHits=0,lastZones=0,oldKills=0,oldEscaped=0;
 while(g.tick<stopTick&&!g.result){while(i+1<route.length&&route[i+1][0]<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];const x=g.x,y=g.y,hp=g.hp;C.step(g,C.TICK);movement+=Math.hypot(g.x-x,g.y-y);minHp=Math.min(minHp,g.hp);
  if(g.hp<hp-1e-8){const ev={tick:g.tick,type:"damage",amount:hp-g.hp,position:[g.x,g.y],source:g.threats.hit>lastHits?"projectile":(g.threats.zoneHits??0)>lastZones?"zone":"contact_or_poison"};if(!firstDamage)firstDamage=ev;lastDamage=ev;}
  if(g.kills>oldKills){lastKill=g.tick;events.push({tick:g.tick,type:"kill",count:g.kills-oldKills,total:g.kills});}
  if(g.escaped>oldEscaped)events.push({tick:g.tick,type:"escape",count:g.escaped-oldEscaped,position:[g.x,g.y]});oldKills=g.kills;oldEscaped=g.escaped;lastHits=g.threats.hit;lastZones=g.threats.zoneHits??0;
  if(C.blocked(g,g.x,g.y)||g.enemies.some(z=>C.blocked(g,z.x,z.y,z.type==="boss"?24:12)))overlap++;
 }
 const result={tick:g.tick,result:g.result??"stopped",hp:g.hp,kills:g.kills,escaped:g.escaped,earned:g.earned,hits:g.threats.hit,zoneHits:g.threats.zoneHits??0};
 const match=!!claimed&&Object.keys(result).every(k=>typeof result[k]==="number"?Number.isFinite(claimed[k])&&Math.abs(result[k]-claimed[k])<1e-7:result[k]===claimed[k]);
 const rewards=def.economy,clear=g.result==="won"&&(def.bossEncounter?g.bossKilled:!g.escaped&&g.spawnIndex===def.spawns.length&&g.enemies.length===0)&&!overlap;
 return {version:prep.version,fingerprint:prep.fingerprint,id:d.id,mode,build:prep.build,match,result,clear,seconds:g.tick/60,minHpPercent:100*minHp/g.maxHp,movement,overlap,firstDamage,lastDamage,lastKillSeconds:lastKill===null?null:lastKill/60,events,projectileNearMisses:g.trace.filter(x=>x.event!=="hit"&&x.minClearance!==null&&x.minClearance!==undefined&&x.minClearance>=0&&x.minClearance<=20).map(x=>({id:x.id,source:x.source,tick:x.closestTick,clearance:x.minClearance})),draftCoins:clear?g.earned+rewards.clearCoins:Math.floor(g.earned*(prep.state.labEconomy??C.economyPolicy).stage.failedKillPercent/100),scope:"recorded inputs replayed from tick zero by the same core; ratings are supplied by human, no automatic publication or live coins"};
}
function pacingRepair(d){
 const source=copy(d),proof=proven(d),minimum=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state,policy=experience.policy(d.experience),fixed=JSON.stringify([d.route,d.answerPlan,d.progression,d.rewards]);
 const baseline=experienceAudit(d),history=[],candidates=[];
 const test=(x,change)=>{try{
  fail(JSON.stringify([x.route,x.answerPlan,x.progression,x.rewards])===fixed,"fixed plan changed");const b=compile(x);fail(!b.unsupported.length,"unsupported");const q=experience.audit(x.id,b.definition,proof.state,policy,minimum);
  const valid=q.skill.base.won&&!q.skill.idle.won&&q.minimumSkill.base.won&&!q.minimumSkill.idle.won&&q.skill.base.minHpPercent>=d.criteria.minHp&&q.minimumSkill.base.minHpPercent>=d.criteria.minHp&&q.skill.base.threats.hit<=baseline.skill.base.threats.hit&&(q.skill.base.threats.zoneHits??0)<=(baseline.skill.base.threats.zoneHits??0)&&q.minimumSkill.base.threats.hit<=baseline.minimumSkill.base.threats.hit&&(q.minimumSkill.base.threats.zoneHits??0)<=(baseline.minimumSkill.base.threats.zoneHits??0)&&q.skill.rows[2].winRate>=baseline.skill.rows[2].winRate&&q.minimumSkill.rows[2].winRate>=baseline.minimumSkill.rows[2].winRate;
  const row={change,valid,seconds:q.rhythm.seconds,quiet:q.rhythm.longestQuietSeconds,tail:q.rhythm.emptyTailSeconds,skilled:q.skill.rows[2].winRate,minimumSkilled:q.minimumSkill.rows[2].winRate,gap:q.skill.gap,flags:q.advisories};
  history.push(row);if(valid)candidates.push({draft:x,row});}catch(e){history.push({change,error:e.message});}};
 test(source,"original");
 // Trim empty end time only; do not remove threats or move the authored route.
 if(baseline.rhythm.emptyTailSeconds>policy.maxEmptyTailSeconds){
  const maxTrim=Math.min(8,Math.floor(baseline.rhythm.emptyTailSeconds));for(let n=1;n<=maxTrim;n++){const x=copy(d),end=d.duration-n;if(end<20||x.route.at(-1)[0]>=end*60||x.waves.some(w=>w.tick+(w.count-1)*w.spacing>end*60)||x.turrets.some(t=>(t.endTick??d.duration*60)>end*60))continue;
  x.duration=end;for(const key of ["phases","terrainSegments"]){x[key]=x[key].filter(q=>q.start<end).map(q=>({...q,end:Math.min(q.end,end)}));}test(x,{trimSeconds:n});}}
 // Preserve all enemy counts and positions; move only final existing wave earlier/later within safe bounds.
 const late=d.waves.map((w,i)=>({w,i})).sort((a,b)=>b.w.tick-a.w.tick).slice(0,2);for(const {w,i} of late){for(const dt of [30,60,90,120,-30,-60]){const x=copy(d);x.waves[i].tick+=dt;if(x.waves[i].tick<1||x.waves[i].tick+(w.count-1)*w.spacing>x.duration*60)continue;x.waves.sort((a,b)=>a.tick-b.tick);test(x,{wave:i,delta:dt});}}
 const cost=r=>Math.max(0,r.tail-policy.maxEmptyTailSeconds)*3+Math.max(0,r.quiet-policy.maxQuietSeconds)*2;
 candidates.sort((a,b)=>cost(a.row)-cost(b.row)||b.row.gap-a.row.gap||a.row.seconds-b.row.seconds);
 const best=candidates[0],before=history[0],improved=!!best&&cost(best.row)<cost(before);
 const chosen=improved?copy(best.draft):source;if(improved)chosen.revision=d.revision+1;
 return {status:improved?"PACING_PREVIEW":"NO_IMPROVEMENT",before,best:improved?best.row:before,draft:chosen,history,routePreserved:JSON.stringify([chosen.route,chosen.answerPlan,chosen.progression,chosen.rewards])===fixed,scope:"bounded pacing adjustment, no enemy count or economy changes; full quality and human review required"};
}
function experienceAudit(d){const b=compile(d);fail(!b.unsupported.length,"unsupported combat");const proof=proven(d);const minimum=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");return experience.audit(d.id,b.definition,proof.state,d.experience,minimum.state);}

function stuckMonitor(){
 const history=new Map();
 return g=>{
  if(g.tick%15!==0)return null;
  const alive=new Set();
  for(const e of g.enemies){
   if(e.hp<=0||e.behavior?.screenPattern)continue;
   const id=e.uid;alive.add(id);
   let p=history.get(id);if(!p){p={x:e.x,y:e.y,tick:g.tick,out:null};history.set(id,p);}
   const outside=e.x<0||e.x>414||e.y<0||e.y>680;
   p.out=outside?(p.out??g.tick):null;
   if(p.out!==null&&g.tick-p.out>=300)return {uid:id,type:e.type,tick:g.tick,x:e.x,y:e.y,reason:"OFFSCREEN_STUCK"};
   const needsMove=outside||Math.hypot(e.x-g.x,e.y-g.y)>(e.type==="clown"?150:35);
   if(!needsMove||Math.hypot(e.x-p.x,e.y-p.y)>=8){p.x=e.x;p.y=e.y;p.tick=g.tick;}
   else if(g.tick-p.tick>=180)return {uid:id,type:e.type,tick:g.tick,x:e.x,y:e.y,reason:"CHASE_STUCK"};
  }
  for(const id of history.keys())if(!alive.has(id))history.delete(id);
  return null;
 };
}
function collisionMasks(g,x,y,r){
 return g.obstacles.filter(o=>C.blocked({...g,obstacles:[o]},x,y,r)).map(({col,row,kind})=>({col,row,kind}));
}
function geometryWitness(g,e){
 const x=e.x,y=e.y,r=e.type==="boss"?24:12;
 const nearby=g.obstacles.map(o=>{const q=C.obstacleRect(g,o);return {col:o.col,row:o.row,kind:o.kind,distance:Math.hypot(Math.max(q.x-x,0,x-q.x-q.w),Math.max(q.y-y,0,y-q.y-q.h))};}).filter(o=>o.distance<=r+36).sort((a,b)=>a.distance-b.distance).slice(0,4);
 return {tick:g.tick,x,y,type:e.type??"player",bornTick:e.bornTick??null,nearby,player:{x:g.x,y:g.y},entryComplete:e.entryComplete??null,navRoute:e.navRoute??[],nearEnemies:g.enemies.filter(z=>z!==e&&z.hp>0&&Math.hypot(z.x-x,z.y-y)<45).map(z=>({type:z.type,bornTick:z.bornTick,x:z.x,y:z.y})).slice(0,8)};
}
// Only fixed ordinary spawn coordinates can be reconstructed before movement.
// Tank/boss spawn() may choose a different position; do not reinterpret them.
const ordinaryEntrance=e=>e&&!["boss","tank"].includes(e[1])&&!e[4]?.screenPattern;
function tracedWitness(g,e,definition,births){
 const w=geometryWitness(g,e),r=e.type==="boss"?24:12,match=/^enemy-(\d+)-/.exec(e.uid??"");
 const index=match?Number(match[1])-1:null,birth=births.find(b=>b.index===index&&b.tick===e.bornTick);
 return {...w,distance:g.distance,nominalDistance:C.stageDistance(definition,g.tick),actualBlockers:collisionMasks(g,e.x,e.y,r),nominalBlocked:C.blocked({...g,distance:C.stageDistance(definition,g.tick)},e.x,e.y,r),birth:birth??null};
}
// A failure scenario is replayable on its exact seed, build and input mode.
function* idleFrames(d,definition,state,seed,mode,diagnose=false,route=null,traceCamera=false){
 const sample=copy(state);sample.seed=seed;const g=C.verificationStart(sample,d.id,definition),limit=(d.duration+45)*60,monitor=stuckMonitor();let stuck=null,overlap=false,witness=null;
 const sources={},projectiles=new Map(),actors=new Map();let cursor=0,waypoint=0,damage=0,edgeSamples=0,peakCrowd=0;
 const camera=traceCamera?{distances:[g.distance],births:[],firstOverlap:null,terminalStuck:null,maxDrift:0}:null;
 g.labNoFX=true;
 if(diagnose)g.trace=[];
 const actor=(id,meta)=>{
  const source=sources[id]??={...meta,id,visible:0,launched:0,hits:0,wall:0,warnings:0,damage:0};
  // A warning may precede the first 30-tick actor sample.
  if(source.kind==="unknown"&&meta.kind!=="unknown")Object.assign(source,meta);
  return source;
 };
 while(!g.result&&g.tick<limit){
  if(route){
   while(route[waypoint+1]?.[0]<=g.tick)waypoint++;
   [,g.targetX,g.targetY]=route[waypoint];
  }else{
   g.targetX=mode==="real-no-input"?g.x:207;
   g.targetY=mode==="real-no-input"?g.y:460;
  }
  const hp=g.hp;
  if(diagnose&&g.tick%30===0){
   edgeSamples+=+(g.y>=620||g.y<60||g.x<40||g.x>374);
   peakCrowd=Math.max(peakCrowd,g.enemies.filter(e=>e.hp>0&&Math.hypot(e.x-g.x,e.y-g.y)<65).length);
   for(const t of g.turrets){const q=actor(t.id,{kind:"turret",col:t.col,row:t.row});const y=680+(t.row+.5)*C.TILE+g.distance;if(t.hp>0&&g.tick>=t.startTick&&g.tick<=t.endTick&&y>=C.TILE/2&&y<=680-C.TILE/2){q.visible++;q.last={tick:g.tick,x:g.x,y:g.y,turretY:y};}}
   for(const e of g.enemies)if(e.behavior?.screenPattern||e.type==="clown")actors.set(e.uid,{kind:e.type,large:!!e.behavior?.screenPattern,bornTick:e.bornTick});
  }
  // scrollPlayer runs before spawn(), and no scenery is destroyed until
  // after spawn(). Snapshot geometry only on possible birth ticks, then use
  // the actual post-step camera distance; live enemies may already have moved.
  const priorIndex=g.spawnIndex,willSpawn=camera&&definition.spawns[priorIndex]?.[0]<=g.tick+1;
  const spawnGeometry=willSpawn?{obstacles:g.obstacles.map(o=>({...o})),turrets:g.turrets.map(t=>({...t}))}:null;
  C.step(g,C.TICK);
  if(camera){
   const nominalDistance=C.stageDistance(definition,g.tick);camera.distances[g.tick]=g.distance;
   camera.maxDrift=Math.max(camera.maxDrift,nominalDistance-g.distance);
   if(spawnGeometry)for(let index=priorIndex;index<g.spawnIndex;index++){
    const event=definition.spawns[index];if(!ordinaryEntrance(event))continue;
    const [,type,x,y]=event,actual={...spawnGeometry,distance:g.distance};
    const actualBlockers=collisionMasks(actual,x,y,12),nominalBlocked=C.blocked({...actual,distance:nominalDistance},x,y,12);
    camera.births.push({index,scheduledTick:event[0],tick:g.tick,type,x,y,distance:g.distance,nominalDistance,actualBlocked:actualBlockers.length>0,nominalBlocked,actualBlockers});
   }
  }
  if(diagnose){damage+=Math.max(0,hp-g.hp);for(;cursor<g.trace.length;cursor++){const e=g.trace[cursor],q=actor(e.source,actors.get(e.source)??{kind:"unknown"});if(e.event==="warning")q.warnings++;if(e.event==="launch"){q.launched++;projectiles.set(e.id,e);}if(e.event==="hit"){q.hits++;q.damage+=projectiles.get(e.id)?.damage??0;}if(e.event==="wall"||e.event==="blocked")q.wall++;}}
  if(!overlap){const blocked=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));if(blocked){overlap=true;witness=geometryWitness(g,blocked);if(camera)camera.firstOverlap=tracedWitness(g,blocked,definition,camera.births);}}
  if(stuck=monitor(g)){const e=g.enemies.find(e=>e.uid===stuck.uid);if(e){witness={...geometryWitness(g,e),reason:stuck.reason};if(camera)camera.terminalStuck={...tracedWitness(g,e,definition,camera.births),reason:stuck.reason};}break;}
  if(g.tick%60===0)yield;
 }
 const result=stuck?"stuck":g.result??"timeout",passed=!stuck&&!overlap&&result==="lost"&&g.hp<=0&&g.escaped===0;
 return {seed,mode,passed,result,hp:g.hp,kills:g.kills,escaped:g.escaped,seconds:g.tick/60,stuck,overlap,witness,reason:passed?null:result==="won"?"IDLE_CLEAR":stuck?"MONSTER_STUCK":overlap?"MONSTER_OVERLAP":g.escaped?"IDLE_ESCAPE_NOT_DEATH":"IDLE_SURVIVED",...(camera?{camera}:{}),...(diagnose?{diagnosis:{player:{x:g.x,y:g.y},hp:g.hp,maxHp:g.maxHp,damage,edgeSamples,peakCrowd,remaining:g.enemies.filter(e=>e.hp>0).map(e=>({type:e.type,x:e.x,y:e.y,bornTick:e.bornTick})).slice(0,12),threats:{...g.threats},sources:Object.values(sources)}}:{})};
}
const idleMemo=require("../combat-memo.cjs")(48);
function idleEvidence(d,definition,state,seed,mode){
 const sample=idleMemo(C,d.id,definition,state);
 // A replay with separate input ignores the authored route and editor revision.
 const {route,design,...combat}=definition;
 const {revision,...rules}=design??{};
 return sample([seed,mode,d.duration],()=>require("../combat-slice.cjs").replay(
  ["idle",d.id,combat,rules,state,seed,mode],()=>idleFrames(d,definition,state,seed,mode)));
}
function previewStatic(d,witness){
 if(!Number.isFinite(witness?.x)||!Number.isFinite(witness?.y))throw Error("invalid static witness");
 return precision.inspectStatic(d.id,compile(d).definition,proven(d).state,witness.x,witness.y);
}
function previewIdle(d,scenario=null){
 const definition=compile(d).definition;
 const state=scenario?.minimum
  ? economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state
  : proven(d).state;
 const inputs=scenario?[[scenario.seed,scenario.mode]]:[[1,"real-no-input"],[state.seed,"real-no-input"],[state.seed,"fixed-origin"]];
 for(const [seed,mode] of inputs){
  const row=idleEvidence(d,definition,state,seed,mode);
  if(!row.passed)return row;
 }
 return {passed:true};
}
// Opt-in full runtime trace, independent of normal memoized idle evidence.
function previewCameraTrace(d,scenario){
 const definition=compile(d).definition;
 // Development screens can trace their exact hypothetical state even when
 // no certified predecessor exists. Omitted state keeps the legal-growth path.
 fail(!(scenario?.state&&scenario?.minimum),"camera trace state and minimum are exclusive");
 const state=scenario?.state?copy(scenario.state):scenario?.minimum?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;
 const {seed,mode,route=null}=scenario??{};
 fail(Number.isInteger(seed)&&(route||["real-no-input","fixed-origin"].includes(mode)),"camera trace requires an exact seed and input mode");
 return require("../combat-slice.cjs").replay(["camera-entry-trace-v1",d,definition,state,seed,mode,route],()=>idleFrames(d,definition,state,seed,mode,false,route,true));
}
// Conservative candidate-only corridor envelope at recorded birth distance.
// The camera may hold or advance at most the nominal scroll increment;
// sampling the path is a placement prior, not proof of enemy navigation.
function cameraEntranceClear(w,e,entryClear,objects,definition,birth){
 const distance=t=>C.stageDistance(definition,t);
 if(blockedEntrance(w,e,entryClear,objects,distance))return false;
 const at=birth.distance,nominalBirth=birth.nominalDistance;
 return !entranceSamples({...w,count:1,entries:[e]},entryClear).some(([t,x,y,r])=>{
  const upper=at+Math.max(0,distance(birth.tick+Math.max(0,t-e[0]))-nominalBirth);
  return objects.some(o=>{const top=680+o.row*C.TILE+at,bottom=680+(o.row+1)*C.TILE+upper;
   return x+r>o.col*C.TILE&&x-r<(o.col+(OBSTACLES[o.kind]??1))*C.TILE&&y+r>top&&y-r<bottom;});
 });
}
// A bounded experimental operator. Relocate only explicit ordinary entries
// witnessed colliding at birth, overlapping before entry completed, or stuck
// in incomplete entry. Later chase failures are not evidence of bad ingress.
// All positions are candidates until a NEW exact scenario and local proof run.
function cameraEntryProposals(d,scenario,rounds=4){
 fail(integer(rounds,1,5),"camera entry proposal limit 1..5");
 const before=previewCameraTrace(d,scenario),camera=before.camera,conflicts=[],proposals=[];
 if(before.passed||!(before.overlap||before.stuck))return {before,conflicts,proposals};
 const def=compile(d).definition,ids=new Map();
 const mark=(birth,reason)=>{if(!birth)return;const old=ids.get(birth.index);if(old)old.reasons.push(reason);else ids.set(birth.index,{birth,reasons:[reason]});};
 for(const b of camera.births)if(b.actualBlocked)mark(b,"spawn-mask");
 if(camera.firstOverlap?.entryComplete===false)mark(camera.firstOverlap.birth,"entry-overlap");
 if(camera.terminalStuck?.entryComplete===false)mark(camera.terminalStuck.birth,"incomplete-entry-stuck");
 for(const v of ids.values()){
  const b=v.birth,matched=[];
  for(const [wi,w] of d.waves.entries())if(w.type===b.type&&!w.screenPattern&&Array.isArray(w.entries))
   for(const [ei,e] of w.entries.entries())if(e[0]===b.scheduledTick&&e[1]===b.x&&e[2]===b.y)matched.push({wi,ei});
  // The compiled event and authored entry must have a unique exact identity.
  if(matched.length!==1||def.spawns.filter(e=>e[0]===b.scheduledTick&&e[1]===b.type&&e[2]===b.x&&e[3]===b.y).length!==1)continue;
  conflicts.push({...v,...matched[0]});
 }
 if(!conflicts.length)return {before,conflicts,proposals};
 conflicts.sort((a,b)=>a.birth.index-b.birth.index);
 const changedIndices=new Set(conflicts.map(c=>c.birth.index)),beforeQuality=spawnQuality(def),seen=new Set();
 for(let round=0;round<rounds;round++){
  const q=copy(d),objects=[...q.obstacles,...q.turrets],clear=q.tuning?.entryClear??12;
  // Reserve every unchanged entry, including those later than the witness.
  const reserved=def.spawns.filter((e,i)=>ordinaryEntrance(e)&&!changedIndices.has(i)).map(([t,,x,y])=>[t,x,y]);
  const changes=[];let invalid=false;
  for(const {birth,wi,ei,reasons} of conflicts){
   const w=q.waves[wi],e=w.entries[ei],[t,ox,oy]=e,side=entrySide(ox,oy),choices=[];
   for(const name of edgeNames)for(const [x,y] of edgeSlots[name]){
    if(x===ox&&y===oy||reserved.some(a=>Math.abs(t-a[0])<=60&&Math.hypot(x-a[1],y-a[2])<42))continue;
    if(!cameraEntranceClear(w,[t,x,y],clear,objects,def,birth))continue;
    choices.push({x,y,side:name,score:(name===side?0:1000)+Math.hypot(x-ox,y-oy)});
   }
   choices.sort((a,b)=>a.score-b.score);
   if(!choices.length){invalid=true;break;}
   const c=choices[round%choices.length];e[1]=c.x;e[2]=c.y;reserved.push(e);
   changes.push({eventIndex:birth.index,type:w.type,tick:t,from:[ox,oy],to:[c.x,c.y],reasons});
  }
  if(invalid)continue;
  q.revision=(q.revision??1)+1;
  try{
   const b=compile(q),after=spawnQuality(b.definition),key=C.fingerprint(b.definition);
   if(b.unsupported.length||!after.passed||beforeQuality.sides.some(s=>!after.sides.includes(s))||after.singleSideWindows>beforeQuality.singleSideWindows||!densityQuality(q,b.definition).passed||seen.has(key))continue;
   seen.add(key);proposals.push({kind:"camera-witness-entry",draft:q,changes});
  }catch{}
 }
 return {before,conflicts,proposals};
}
function idleDeathTest(d,definition,state,options={}){
 const seeds=[...new Set([state.seed,42,12345,289971689,314159265,987654321].filter(Number.isInteger))],rows=[];let clear=null;
 for(const seed of seeds)for(const mode of ["real-no-input","fixed-origin"]){const row=idleEvidence(d,definition,state,seed,mode);rows.push(row);if(!row.passed){
  if(options.allowCleanClear&&["IDLE_CLEAR","IDLE_SURVIVED"].includes(row.reason)&&!row.stuck&&!row.overlap&&!row.escaped){if(!clear||row.reason==="IDLE_CLEAR")clear=row;continue;}
  return {...row,rows};
 }}
 return clear?{...clear,rows}:{...rows[0],passed:true,rows,reason:null};
}
// Compare competing causal repairs against the exact failed scenario before
// spending the full multi-seed, route and diversity verification budget.
function measuredRepair(d,report,others=[],memory=[],turn=0,sharedStats={},seen=[]){
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));const flags=report.flags??[],isIdle=flags.some(f=>/IDLE_CLEAR|IDLE_SURVIVED|IDLE_NOT_DEAD|MONSTER_STUCK|MONSTER_OVERLAP|SIMPLE_ROUTE_WIN_RATE/.test(f));
 if(!isIdle)return null;
 const def=compile(d).definition,primary=proven(d).state;
 const p=report.basic?.primary,m=report.basic?.minimum;
 let failed=p?.passed===false?p:m?.passed===false?m:null,state=failed===m&&m?.passed===false?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:primary;
 // verifyStage's idle route is fixed at the origin, seed 1.
 if(!failed&&flags.includes("CENTER_IDLE_CLEAR"))failed={seed:1,mode:"fixed-origin"};
 const simple=flags.includes("SIMPLE_ROUTE_WIN_RATE")?report.baseline?.failedSimple:null;
 if(!failed&&simple)failed={seed:simple.seed,mode:simple.name,route:simple.route};
 if(!failed)return null;
 const {seed,mode,route=null}=failed;
 if(!Number.isInteger(seed)||(!route&&!["real-no-input","fixed-origin"].includes(mode)))return null;
 const replay=require("../combat-slice.cjs").replay;
 const before=replay(["diagnose-idle",d,def,state,seed,mode,route],()=>idleFrames(d,def,state,seed,mode,true,route));
 const diag=before.diagnosis;
 const family=before.stuck||before.overlap?"crowd-or-geometry":"idle-pressure",context=causal.contextOf(family,before),scenario=JSON.stringify([seed,mode,state,route]);
 const tried=new Set([...memory.filter(q=>q.scenario===scenario).flatMap(q=>q.tried??[]),...seen.filter(q=>q.scenario===scenario).map(q=>q.key)]),proposals=[],add=(kind,q)=>{if(!q)return;try{const b=compile(q);if(b.unsupported.length||!spawnQuality(b.definition).passed||!densityQuality(q,b.definition).passed)return;const key=C.fingerprint(b.definition);if(key===C.fingerprint(def)||tried.has(key)||proposals.some(x=>x.key===key))return;proposals.push({kind,draft:q,def:b.definition,key});}catch{}};
 if(family==="crowd-or-geometry"){
  const w=before.witness;
  if(w){
   for(let i=0;i<2;i++)add("open-witness-edge-corridor",repairBlockerCorridor(d,w,turn+i));
   for(let i=0;i<2;i++)add("relocate-measured-blocker",repairCombatCandidate(d,[before.reason],turn+i,w));
   if(w.nearEnemies?.length&&!w.nearby?.length){
    let q=copy(d);
    for(const [i,e] of [w,...w.nearEnemies.slice(0,3)].entries()){
     const next=repairCombatCandidate(q,["MONSTER_STUCK"],turn+i,{...e,nearby:[]});
     if(next)q=next;
    }
    add("redistribute-observed-crowd",q);
    // Disperse the whole observed timing group, not just the first jammed actor.
    const spread=copy(d),births=new Set([w,...w.nearEnemies].map(e=>e.bornTick));
    for(const wave of spread.waves){if(wave.screenPattern||!wave.entries?.length)continue;const hit=wave.entries.some(e=>births.has(e[0]));if(!hit)continue;
     const last=wave.entries.at(-1)[0],limit=spread.duration*60;for(let i=0;i<wave.entries.length;i++){const e=wave.entries[i];e[0]=Math.min(limit-wave.entries.length+1+i,e[0]+i*(8+turn%3*4));if(i)e[0]=Math.max(e[0],wave.entries[i-1][0]+1);}
     if(wave.entries.at(-1)[0]>limit||last>limit)continue;}
    spread.revision=(spread.revision??1)+1;add("spread-observed-packet-timing",spread);
   }
  }
 }else{
  for(const q of require("./pressure-reach.cjs").repair(d,diag))add(q.kind,q.draft);
  const live=diag.sources.filter(t=>t.kind==="turret").sort((a,b)=>(b.visible-b.hits*5)-(a.visible-a.hits*5));
  const target=live[(turn%Math.max(1,Math.min(2,live.length)))]??null;
  const index=target?d.turrets.findIndex(t=>t.col===target.col&&t.row===target.row):turn%Math.max(1,d.turrets.length);
  const source=d.turrets[index];
  // A turret that never lands a hit needs a different firing position,
  // not more damage on projectiles that never reach the player.
  if(source){
   const player=target?.last??diag.player,at=Math.max(90,Math.min(d.duration*60-240,target?.last?.tick??source.startTick+180));
   for(let i=0;i<3;i++){
    const q=copy(d),t=q.turrets[index],cols=[0,4,1,3].sort((a,b)=>Math.abs((a+.5)*C.TILE-player.x)-Math.abs((b+.5)*C.TILE-player.x));
    const col=cols[(turn+i)%cols.length],desiredY=clamp(player.y-(150+i*60),100,530),row=-Math.max(1,Math.round((680+C.stageDistance(def,at)+C.TILE/2-desiredY)/C.TILE));
    const occupied=[...q.obstacles,...q.turrets.filter(x=>x!==t)].some(o=>o.row===row&&col>=o.col&&col<o.col+(OBSTACLES[o.kind]??1));
    if(occupied)continue;
    Object.assign(t,{col,row,aimMode:"track",startTick:Math.min(t.startTick,Math.max(60,at-180)),endTick:(q.duration+45)*60});q.revision=(q.revision??1)+1;
    add("relocate-zero-hit-turret",q);
   }
   if((target?.hits??0)>0){const q=copy(d),t=q.turrets[index];t.damage=clamp(t.damage*1.22,1,36);t.cooldown=clamp(t.cooldown*.84,1.9,8);q.revision=(q.revision??1)+1;add("increase-measured-hit-pressure",q);}
   // Actual launches with no hits: try changing the attack coverage while
   // preserving telegraph, object count, speed limits and all route gates.
   if((target?.launched??0)>0&&(target?.hits??0)===0){
    const q=copy(d),t=q.turrets[index];if(C.turretModes[t.kind]?.includes("fan")){Object.assign(t,{fire:"fan",count:3,spread:45,aimMode:"track",damage:clamp(t.damage*.8,1,36)});q.revision=(q.revision??1)+1;add("cover-missed-aim-line",q);}
   }
   const hit=diag.sources.filter(t=>t.kind==="turret"&&t.hits>0).sort((a,b)=>b.hits-a.hits)[0];
   if(hit){const q=copy(d),t=q.turrets.find(t=>t.col===hit.col&&t.row===hit.row);if(t){t.cooldown=clamp(t.cooldown*.82,1.9,8);t.damage=clamp(t.damage*1.15,1,36);q.revision=(q.revision??1)+1;add("reinforce-proven-hit-source",q);}}
  }
  const pattern=d.waves.find(w=>w.screenPattern);
  if(pattern){const q=copy(d),w=q.waves.find(w=>w.screenPattern);w.aimMode="track";w.cooldown=clamp((w.cooldown??3)*.78,1.5,8);w.damageFactor=clamp((w.damageFactor??.55)*1.15,.1,1.25);q.revision=(q.revision??1)+1;add("vary-large-enemy-attack",q);}
 }
 const start=causal.score(before,family),rows=[],improved=[];
 // Reserve a trial for a physically unreachable attack before tuning damage.
 const reach=proposals.find(q=>q.kind==="reachable-fan"||q.kind==="tracked-cadence");
 const candidates=reach?[reach,...causal.choose(proposals.filter(q=>q!==reach),sharedStats,family,context,turn,4)]:causal.choose(proposals,sharedStats,family,context,turn,5);
 for(const q of candidates){
  const result=replay(["measure-repair",q.draft,q.def,state,seed,mode,route],
   ()=>idleFrames(q.draft,q.def,state,seed,mode,true,route));
  const value=causal.score(result,family);
  const row={kind:q.kind,key:q.key,score:value,gain:value-start,result:result.result,hp:result.hp,seconds:result.seconds,scenarioPassed:result.passed===true};rows.push(row);
  if(value>start+.01)improved.push({...q,score:value,row});
 }
 improved.sort((a,b)=>b.score-a.score);
 const learning={revision:causal.REVISION,family,context,scenario,seed,mode,before:{result:before.result,hp:before.hp,seconds:before.seconds,score:start,diagnosis:diag,witness:before.witness},tried:rows.map(x=>x.key),rows,selected:null};
 // The first best single-seed repair may break another gate. Test up to
 // two measured candidates on the full verifier; prefer a complete pass.
 // Reject critical regressions instead of replacing a promising parent.
 let best=null;
 for(const q of improved.slice(0,2)){
  let full=screenCandidate(q.draft,others);
  // Separate a corrected idle failure from an obsolete authored route.
  if(q.kind==="tracked-cadence"&&!full.passed&&full.basic?.primary?.passed&&full.basic?.minimum?.passed){
   const route=repairLocalRoute(q.draft,others,full);
   if(route.repaired){q.draft=route.draft;full=route.report;q.row.route=route.source;}
  }
  q.row.fullPassed=full.passed;q.row.fullFlags=full.flags;
  // Clearing the exact observed failure can legitimately expose a later gate
  // that never ran before. Keep that progress as a repair seed, never certify it.
  q.row.regressed=causal.repairRegressed(flags,full,q.row.scenarioPassed);
  if(q.row.regressed)continue;
  if(!best||full.passed)best={...q,full};if(full.passed)break;
 }
 if(!best)return {learning,improved:false};
 learning.selected=best.kind;learning.fullFlags=best.full.flags;learning.fullPassed=best.full.passed;
 return {learning,improved:true,draft:best.draft,report:best.full};
}

function regionalGrowth(extraDrafts=[]){
 const readDrafts=()=>{
  const base=JSON.parse(fs.readFileSync(path.join(__dirname,"growth-catalog.json"),"utf8"));fail(base.schema===1&&Array.isArray(base.drafts),"growth catalog");
  const names=base.drafts.filter(x=>typeof x==="string"&&/^examples\/[a-z0-9-]+\.json$/.test(x)),dir=path.join(__dirname,"drafts");
  if(fs.existsSync(dir))names.push(...fs.readdirSync(dir).filter(x=>/^[1-9][0-9]*-[0-4]-r[1-9][0-9]*\.json$/.test(x)).sort((a,b)=>Number(a.match(/-r(\d+)/)[1])-Number(b.match(/-r(\d+)/)[1])).map(x=>"drafts/"+x));
  const batches=path.join(__dirname,"region-batches"),certified=[],check=require("./region-certification.cjs").certified;if(fs.existsSync(batches))for(const name of fs.readdirSync(batches).filter(x=>/^region-[1-9][0-9]*-seed-[0-9]+\.json$/.test(x))){const q=JSON.parse(fs.readFileSync(path.join(batches,name),"utf8"));if(check({regionPlan,fingerprintDraft,proofRevision,localProofRevision},q))certified.push(...q.stages.map(s=>s.draft));}return [...names.map(x=>JSON.parse(fs.readFileSync(path.join(__dirname,x),"utf8"))),...certified,...extraDrafts];
 };
 const snapshot=readDrafts();return require("./regional-growth.cjs").factory(C,economy,compile,idleDeathTest,combatRhythm,()=>snapshot);
}
function weaponRouteProbe(d,state,limit=4){const b=compile(d);return require("./weapon-route-probe.cjs").factory(C,require("./route-probability.cjs").simulate).probe(d.id,b.definition,state,{limit});}
function candidateGrowth(drafts){return require("./regional-growth.cjs").factory(C,economy,compile,idleDeathTest,combatRhythm,()=>drafts);}
function regionalGrowthAudit(d){readRequiredRules();const b=compile(d);fail(!b.unsupported.length,"unsupported combat");return regionalGrowth().audit(d,b.definition);}
const basicMemo=new Map();
function basicGate(d,built=compile(d),primary=proven(d)){
 const key=JSON.stringify([d,built,primary]);if(basicMemo.has(key))return copy(basicMemo.get(key));const v=basicGateUncached(d,built,primary);basicMemo.set(key,copy(v));if(basicMemo.size>64)basicMemo.delete(basicMemo.keys().next().value);return v;
}
function basicGateUncached(d,built,primary){
 readRequiredRules();fail(!built.unsupported.length,"unsupported combat");
 const minimum=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");
 const same=JSON.stringify(primary.build)===JSON.stringify(minimum.build);
 const a=idleDeathTest(d,built.definition,primary.state),b=same?a:idleDeathTest(d,built.definition,minimum.state);
 const flags=[...new Set([a.reason,b.reason].filter(Boolean))];
 if(flags.length)return {passed:false,primary:a,minimum:b,flags};
 const rhythm=combatRhythm(d,built.definition,primary.state),low=same?rhythm:combatRhythm(d,built.definition,minimum.state);
 const placement=spawnQuality(built.definition);const flags2=[...new Set([...placement.flags,...rhythm.flags,...low.flags])];return {passed:!flags2.length,primary:a,minimum:b,rhythm,minimumRhythm:low,placement,flags:flags2};
}
function mandatoryGate(d,built=compile(d),primary=proven(d),session=null){const base=basicGate(d,built,primary);if(!base.passed)return base;const growth=(session??regionalGrowth()).audit(d,built.definition,{fast:!!session});return {...base,passed:growth.passed,growth,flags:growth.flags};}
function newDraft(input={}){
 const d=draftCandidate(input),q=mandatoryGate(d);fail(q.passed,"필수 검증 탈락: "+q.flags.join(", "));return d;
}
function combatRhythm(d,definition,state,options={}){
 return require("../combat-slice.cjs").replay(["rhythm",d,definition,state,options],()=>simulateRhythm(d,definition,state,options));
}
function* simulateRhythm(d,definition,state,options){
 const payoff={firstKillTick:null,groups:0,largest:0};
 const g=C.verificationStart(copy(state),d.id,definition),stop=C.arenaTick(definition),last=definition.spawns.at(-1)[0],intro=Number(d.id.split("-")[0])<=3&&d.tier!==3;
 g.trace=[];const feel=funAnalysis.hooks({});feel.start(g);const emitters=new Map(),projectiles=new Map(),damageBySource={},unattributed={amount:0,count:0};let traceCursor=0,witness=null;
 let i=0,minHp=g.hp,geometryOverlap=false,peakBullets=0,peakEnemies=0,early=0,late=0,earlyN=0,lateN=0,launchesBefore=0,launchesAfter=0,previousLaunches=0,quiet=0,longestQuiet=0,stuck=null;const monitor=stuckMonitor();
  let crowdSamples=0,overlapSamples=0,chainSamples=0,overlapRun=0,chainRun=0,maxOverlapRun=0,maxChainRun=0,peakOverlap=0,peakChain=0;const crowdFailures=[];
 let activeSamples=0,dualSamples=0,largeSamples=0,largeMixed=0,largeCoverMissing=0,nearPursuit=0,nearRanged=0,pressureRows=[],bucket={n:0,pressure:0,dirs:0,dual:0},emptyTail=0;
 for(let j=0;j<(d.duration+45)*60&&!g.result;j++){while(i+1<d.route.length&&d.route[i+1][0]<=g.tick)i++;g.targetX=d.route[i][1];g.targetY=d.route[i][2];const beforeHp=g.hp;for(const e of g.enemies)emitters.set(e.uid,{kind:e.type,large:!!e.behavior?.screenPattern,bornTick:e.bornTick});for(const t of g.turrets)emitters.set(t.id,{kind:"turret",col:t.col,row:t.row});feel.before(g);const priorKills=g.kills;C.step(g,C.TICK);feel.after(g);
  const group=g.kills-priorKills;
  if(group>0)payoff.firstKillTick??=g.tick;
  if(group>=2)payoff.groups++;
  payoff.largest=Math.max(payoff.largest,group);
  const hits=[];for(;traceCursor<g.trace.length;traceCursor++){const e=g.trace[traceCursor];if(e.event==="launch")projectiles.set(e.id,e);if(e.event==="hit"){const l=projectiles.get(e.id);if(l)hits.push({...l,hitTick:e.tick});}}
  const loss=Math.max(0,beforeHp-g.hp),total=hits.reduce((n,e)=>n+Math.max(0,e.damage??0),0);if(loss>0&&total>0){for(const e of hits){const actor=emitters.get(e.source),category=actor?.large?"large":actor?.kind==="turret"?"turret":actor?.kind??"unknown",key=category+"|"+e.source,v=damageBySource[key]??={category,source:e.source,...actor,amount:0,count:0,peak:0,tick:e.hitTick};const amount=loss*(e.damage??0)/total;v.amount+=amount;v.count++;if(amount>v.peak){v.peak=amount;v.tick=e.hitTick;}}}else if(loss>0){unattributed.amount+=loss;unattributed.count++;}
  minHp=Math.min(minHp,g.hp);
  if(options.growth){const blocked=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));if(blocked){geometryOverlap=true;witness=geometryWitness(g,blocked);break;}}
  peakBullets=Math.max(peakBullets,g.hostile.length);if(stuck=monitor(g)){const e=g.enemies.find(x=>x.uid===stuck.uid);if(e)witness={...geometryWitness(g,e),reason:stuck.reason};break;}
  const visible=g.enemies.filter(e=>e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680).length;peakEnemies=Math.max(peakEnemies,visible);
  if(g.tick%15===0){const ordinary=g.enemies.filter(e=>e.hp>0&&!e.behavior?.screenPattern&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680),large=g.enemies.some(e=>e.hp>0&&e.behavior?.screenPattern),near=ordinary.filter(e=>Math.hypot(e.x-g.x,e.y-g.y)<180),ranged=g.hostile.filter(e=>Math.hypot(e.x-g.x,e.y-g.y)<180),sectors=new Set(near.map(e=>Math.floor((Math.atan2(e.y-g.y,e.x-g.x)+Math.PI)/(Math.PI/2))%4));const cover=g.obstacles.filter(o=>{const r=C.obstacleRect(g,o);return o.kind!=="turret_base"&&r.y<650&&r.y+r.h>30;}).length;const dual=ordinary.length>0&&(large||g.hostile.length>0);activeSamples+=+(ordinary.length>0||large||g.hostile.length>0);dualSamples+=+dual;largeSamples+=+large;largeMixed+=+(large&&ordinary.length>0);largeCoverMissing+=+(large&&cover<3);nearPursuit+=near.length;nearRanged+=ranged.length;bucket.n++;bucket.pressure+=Math.min(10,near.length*1.2+ranged.length*.8+(large?1:0));bucket.dirs+=sectors.size;bucket.dual+=+dual;if(g.tick%120===0){pressureRows.push({tick:g.tick,pressure:bucket.pressure/bucket.n,directions:bucket.dirs/bucket.n,mixed:bucket.dual/bucket.n});bucket={n:0,pressure:0,dirs:0,dual:0};}const q=crowdFrame(g.enemies);if(q.n>=4){crowdSamples++;const badOverlap=q.overlap>=3&&q.overlapRatio>=.25,badChain=q.chain>=5;overlapSamples+=+badOverlap;chainSamples+=+badChain;overlapRun=badOverlap?overlapRun+1:0;chainRun=badChain?chainRun+1:0;maxOverlapRun=Math.max(maxOverlapRun,overlapRun);maxChainRun=Math.max(maxChainRun,chainRun);peakOverlap=Math.max(peakOverlap,q.overlapRatio);peakChain=Math.max(peakChain,q.chain);if((badOverlap||badChain)&&crowdFailures.length<12)crowdFailures.push({tick:g.tick,...q});}else{overlapRun=0;chainRun=0;}}
   const delta=g.threats.launched-previousLaunches;previousLaunches=g.threats.launched;if(g.tick<stop)launchesBefore+=delta;else launchesAfter+=delta;
  if(g.tick<=last){if(g.tick<stop){early+=visible;earlyN++;}else{late+=visible;lateN++;}quiet=visible?0:quiet+1;longestQuiet=Math.max(longestQuiet,quiet);}
  if(g.tick%60===0)yield;
 }
 const before=early/Math.max(1,earlyN),after=late/Math.max(1,lateN),flags=[];
 if(definition.design?.packBurst&&!options.growth&&g.result==="won"){
  if(payoff.firstKillTick>240)flags.push("SLOW_FIRST_KILL");
  if(payoff.groups<Math.ceil(d.duration/8))flags.push("SPARSE_MULTI_KILLS");
 }
 const crowdPolicy=require("./crowd-policy.cjs").classify({samples:crowdSamples,overlapSamples,chainSamples,maxOverlapRun,maxChainRun});flags.push(...crowdPolicy.flags);
  if(stuck)flags.push("MONSTER_STUCK");if(geometryOverlap)flags.push("MONSTER_OVERLAP");if(g.result!=="won"||(definition.bossEncounter?!g.bossKilled:g.escaped||g.kills!==definition.spawns.length))flags.push("ALL_KILLS_PLAYTEST_FAILED");
 // Keep the forgiving tutorial baseline, but acquired weapon builds use the documented 25% active-clear floor.
 if(minHp<g.maxHp*((intro&&!options.growth) ? .4 : .25))flags.push("PLAYTEST_HP_MARGIN");
 if(bucket.n)pressureRows.push({tick:g.tick,pressure:bucket.pressure/bucket.n,directions:bucket.dirs/bucket.n,mixed:bucket.dual/bucket.n});
 const mixedFraction=largeMixed/Math.max(1,largeSamples),coverFraction=largeCoverMissing/Math.max(1,largeSamples),rangedShare=nearRanged/Math.max(1,nearPursuit+nearRanged),pressureRange=pressureRows.length?Math.max(...pressureRows.map(p=>p.pressure))-Math.min(...pressureRows.map(p=>p.pressure)):0;
 if(!options.growth&&largeSamples>=4&&mixedFraction<.45)flags.push("LIVE_LARGE_SOLO_PHASE");if(!options.growth&&largeCoverMissing>=3&&coverFraction>.15)flags.push("LIVE_LARGE_COVER_GAP");if(!options.growth&&activeSamples>=24&&pressureRange<1.2)flags.push("FLAT_PRESSURE_RHYTHM");
 if(!options.growth&&intro&&(before<2.5||after>before*1.6+1||peakBullets>8||peakEnemies>45||longestQuiet>240))flags.push("INTRO_RHYTHM_FAILED");
 if(!options.growth&&intro&&d.turrets.length&&g.threats.launched<1)flags.push("INTRO_BOSS_DID_NOT_FIRE");if(!options.growth&&d.tier===3&&(launchesAfter<1||peakBullets>12||longestQuiet>300||after>before*1.8+3))flags.push("BOSS_RHYTHM_FAILED");
 feel.finish(g);
 const m=g.labFunMetrics;
 const experience={ticks:m.ticks,bursts:m.bursts.length,peakRollingKills:m.peakRollingKills,relief:m.reliefCount,
  dry:m.episodes.filter(e=>e.kind==="no-kill").length,emptyTicks:m.emptyTicks,nearBulletTicks:m.nearBulletTicks,
  warnings:m.warningEvents,launches:m.launchEvents,pressureTicks:m.pressureTicks};
 // The independently measured growth replay also proves settlement eligibility.
 // Keep this terminal snapshot separate from tactical search/probe evidence.
 const settlement=options.growth&&!flags.length&&g.result==="won"?{mode:g.mode,node:copy(g.node),earned:g.earned,kills:g.kills,time:g.time,settled:false,result:g.result,bossKilled:!!g.bossKilled,escaped:g.escaped,spawnIndex:g.spawnIndex,enemiesRemaining:g.enemies.length,tick:g.tick}:null;
 return {passed:!flags.length,flags,...(settlement?{settlement}:{}),payoff,experience,stuck,witness,damageEvidence:{sources:Object.values(damageBySource).sort((a,b)=>b.amount-a.amount),unattributed},remaining:g.enemies.filter(e=>e.hp>0).map(e=>({type:e.type,x:e.x,y:e.y,hp:e.hp,bornTick:e.bornTick,screenPattern:!!e.behavior?.screenPattern})).slice(0,12),result:stuck?"stuck":geometryOverlap?"overlap":g.result??"timeout",kills:g.kills,hp:g.hp,minHp,seconds:g.tick/60,earlyMeanEnemies:before,lateMeanEnemies:after,peakBullets,peakEnemies,launchesBefore,launchesAfter,longestQuietSeconds:longestQuiet/60,crowd:{samples:crowdSamples,overlapSamples,chainSamples,peakOverlap,peakChain,maxOverlapSeconds:maxOverlapRun*.25,maxChainSeconds:maxChainRun*.25,chainRatio:crowdPolicy.chainRatio,advisories:crowdPolicy.advisories,failures:crowdFailures},composition:{largeSamples,mixedFraction,coverFraction,rangedShare,dualFraction:dualSamples/Math.max(1,activeSamples),pressureRange,pressureRows}};
}
function requiredComposition(d,def){
 const flags=[],boss=d.tier===3,depth=Number(d.id.split("-")[0]);
 if(!def.spawns.some(e=>e[1]===(boss?"boss":"tank")))flags.push("LARGE_ZOMBIE_REQUIRED");
 if(boss&&!def.spawns.some(e=>e[1]==="boss"&&["stationary","zigzag","curve"].includes(e[4]?.motion)&&e[4]?.screenPattern)){
  flags.push("FIXED_BOSS_REQUIRED");
 }
 if(depth>3||boss){
  const ranged=def.spawns.some(e=>e[1]==="clown");
  const chasers=def.spawns.some(e=>["walker","runner","tank","animal"].includes(e[1]));
  const spread=(def.turrets??[]).some(t=>t.speed<=120&&t.count>=3&&t.radius>=4);
  if(!ranged||!chasers||!spread)flags.push("MIXED_PRESSURE_REQUIRED");
 }
 return flags;
}
function assess(d,session=null){
 readRequiredRules();const built=compile(d);if(d.combatProfile!=="hybrid-v2")return {id:d.id,passed:false,qualityPassed:false,status:"LEGACY_COMBAT_PROFILE",strictWarnings:["Regenerate with hybrid-v2; legacy drafts remain replayable."]};if(built.unsupported.length)return {id:d.id,passed:false,qualityPassed:false,status:"ENGINE_UNSUPPORTED",unsupported:built.unsupported};
 let proof;try{proof=proven(d);}catch(e){return {id:d.id,passed:false,qualityPassed:false,status:"ECONOMY_UNPROVEN",strictWarnings:[e.message]};}
 const terrain=terrainQuality(d.id,d.duration,C.background.forDraft(d)),density=densityQuality(d,built.definition);if(!terrain.passed||!density.passed)return {id:d.id,passed:false,qualityPassed:false,status:"LAYOUT_QUALITY_FAILED",strictWarnings:[...terrain.flags,...density.flags],terrain,density};
 const composition=requiredComposition(d,built.definition);
 if(session&&composition.length)return {id:d.id,passed:false,qualityPassed:false,status:"COMPOSITION_FAILED",strictWarnings:composition};
 const easyStatic=d.mapRegion===1&&d.tier!==3;
 const staticCheck=session&&!easyStatic?precision.scanStatic(d.id,built.definition,proof.state,{stopOnClear:true}):null;
 if(staticCheck&&!staticCheck.passed&&!(d.mapRegion===1&&d.tier!==3)){
  return {id:d.id,passed:false,qualityPassed:false,status:"STATIC_POSITION_CLEAR",
   strictWarnings:["STATIC_POSITION_CLEAR"],staticWitness:staticCheck.witness};
 }
 const required=mandatoryGate(d,built,proof,session);if(!required.passed)return {id:d.id,passed:false,qualityPassed:false,status:"MANDATORY_GATE_FAILED",required,idleClear:required.flags.includes("IDLE_CLEAR"),strictWarnings:required.flags};
 const rhythm=required.rhythm;
 const v=verifyStage(C,d.id,built.definition,proof.state);
 const answerMatches=d.answerPlan?.method==="route-first"&&JSON.stringify(d.answerPlan.actions.map(a=>[a.tick,a.x,a.y]))===JSON.stringify(d.route.slice(1))&&d.route[0][0]===0&&d.route[0][1]===207&&d.route[0][2]===460;
 const simple=v.candidateSummary.filter(x=>x.name==="idle"||x.name.startsWith("hold-")||x.name.startsWith("sweep-"));
 const rate=simple.filter(x=>x.won).length/simple.length;
 if(session&&(!v.passed||rate>simpleRouteLimit(d)))return {...v,qualityPassed:false,status:"ROUTE_SCREEN_FAILED",required,terrain,density,simpleWinRate:rate,strictWarnings:[...v.warnings,...(rate>simpleRouteLimit(d)?["SIMPLE_ROUTE_WIN_RATE"]:[])]};
 const warnings=[...v.warnings,...requiredComposition(d,built.definition)];if(d.criteria.requireMovement&&v.idleClear)warnings.push("IDLE_CLEAR");if(rate>simpleRouteLimit(d))warnings.push("SIMPLE_ROUTE_WIN_RATE");if(v.solution&&v.solution.minHpPercent<d.criteria.minHp)warnings.push("CUSTOM_HP_MARGIN");if(d.criteria.requireAlternative&&!v.alternatives.length)warnings.push("NO_ALTERNATIVE");
 if(!answerMatches)warnings.push("MISSING_OR_CHANGED_PREAUTHORED_PLAN");
 let probability=null;if(v.passed&&answerMatches&&d.criteria.targetEnabled){probability=curve(d);const at=probability.points.find(p=>p.executionPercent===d.criteria.targetExecution);if(at.winPercent<d.criteria.targetWin-d.criteria.targetTolerance)warnings.push("PROBABILITY_TARGET_MISS");}
 if(v.solution?.threats?.zoneHits)warnings.push("ZONE_DAMAGE_ON_ANSWER");
 const idle=v.candidateSummary.find(c=>c.name==="idle");
 if(d.criteria.minClearance!==undefined){fail(finite(d.criteria.minClearance,0,100),"clearance criterion");if(!v.solution?.threats?.launched||v.solution.threats.hit||v.solution.threats.zoneHits||v.solution.threats.minClearance<d.criteria.minClearance)warnings.push("PROJECTILE_CLEARANCE_FAIL");}
 if(d.criteria.requireProjectileContrast){const bad=replay(d,[[0,207,460]]);if(!bad.threats.hit)warnings.push("NO_PROJECTILE_CONTRAST");}
 const boss=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");const minimum=verifyStage(C,d.id,built.definition,boss.state);if(!minimum.passed)warnings.push("MINIMUM_BOSS_ROUTE_FAIL");
 const growth=required.growth;if(!growth.passed)warnings.push(...growth.flags);if(growth.paths.missing.length)warnings.push("GROWTH_COVERAGE_INCOMPLETE");
 let precise=null;if(v.passed){if(d.route.length>40)warnings.push("PRECISION_ROUTE_TOO_LONG");else{precise=measuredPrecision(d.id,built.definition,proof.state,{full:false,staticTests:easyStatic?[]:staticCheck?.rows});precise.flags=precisionFlags(d,precise.flags);warnings.push(...precise.flags);}}
 let growthDetail=null;if(v.passed&&d.route.length<=40){growthDetail=growthPrecision(d,session,growth);if(growthDetail.flags.length)warnings.push("GROWTH_PRECISION_FAIL");}
 let experienceResult=null;if(v.passed&&d.route.length<=40){experienceResult=experience.audit(d.id,built.definition,proof.state,d.experience,boss.state);warnings.push(...experienceResult.blocking);if(experienceResult.blocking.length)warnings.push("EXPERIENCE_GATE_FAIL");}
 const qualityPassed=v.passed&&!warnings.some(x=>["LARGE_ZOMBIE_REQUIRED","FIXED_BOSS_REQUIRED","MIXED_PRESSURE_REQUIRED","EXPERIENCE_GATE_FAIL","ZONE_DAMAGE_ON_ANSWER","GROWTH_PRECISION_FAIL","PRECISION_ROUTE_TOO_LONG","PRECISION_ANSWER_FAILED","NO_ESSENTIAL_ACTION","STATIC_POSITION_CLEAR","LOCAL_INPUT_FRAGILE","COMBINED_INPUT_FRAGILE","MINIMUM_BOSS_ROUTE_FAIL","UPGRADED_IDLE_CLEAR","GROWTH_COVERAGE_INCOMPLETE","GROWTH_ANSWER_FAIL","PROJECTILE_CLEARANCE_FAIL","NO_PROJECTILE_CONTRAST","IDLE_CLEAR","SIMPLE_ROUTE_WIN_RATE","CUSTOM_HP_MARGIN","NO_ALTERNATIVE","MISSING_OR_CHANGED_PREAUTHORED_PLAN","PROBABILITY_TARGET_MISS"].includes(x));
 return {...v,qualityPassed,required,rhythm,terrain,density,probability,precision:precise,staticAdvisory:d.mapRegion===1&&d.tier!==3&&!staticCheck?.passed?staticCheck?.witness:null,growthPrecision:growthDetail,experience:experienceResult,economy:{primary:{build:proof.build,coins:proof.coins,ledger:proof.ledger},minimum,growth},strictWarnings:[...new Set(warnings)],simpleWinRate:rate,easeAdvisory:rate>d.criteria.maxSimpleWinRate,status:qualityPassed?"CANDIDATE_QUALIFIED":v.passed?"CLEAR_ONLY":"FAILED"};
}
function signature(d){const {definition}=compile(d);const normal=definition.obstacles.map(([c,r,w,h])=>[c,r,w,h]).sort();const mirror=normal.map(([c,r,w,h])=>[5-c-w,r,w,h]).sort();const s=definition.spawns.map(([t,k,x,y])=>[Math.round(t/30),k,Math.round(x/35),Math.round(y/35)]).sort();const ms=definition.spawns.map(([t,k,x,y])=>[Math.round(t/30),k,Math.round((414-x)/35),Math.round(y/35)]).sort();return [JSON.stringify([normal,s]),JSON.stringify([mirror,ms])].sort()[0];}
function replay(d,route,mode="primary"){
 const built=compile(d);fail(!built.unsupported.length,"engine unsupported: "+built.unsupported.join(","));
 const rr=route||d.route;fail(rr.length>0&&rr.length<=2000&&rr.every((p,i)=>Array.isArray(p)&&p.length===3&&integer(p[0],0,(d.duration+45)*60)&&(i?p[0]>rr[i-1][0]:p[0]===0)&&finite(p[1],12,402)&&finite(p[2],12,668)),"invalid replay route");
 fail(["primary","minimum"].includes(mode),"invalid replay build");const state=mode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;const g=C.verificationStart(state,d.id,built.definition),frames=[{t:0,hp:g.hp,player:[g.x,g.y],enemies:[],shots:[],hostile:[],turrets:g.turrets.map(t=>({...C.turretCenter(g,t),kind:t.kind,hp:t.hp,maxHp:t.maxHp,angle:t.heading,locked:t.locked,warning:t.warning})),obstacles:g.obstacles.map(o=>({...C.obstacleRect(g,o),kind:o.kind})),kills:0,escaped:0}];let i=0;g.trace=[];
 for(let j=0;j<(d.duration+45)*60&&!g.result;j++){while(i+1<rr.length&&rr[i+1][0]<=g.tick)i++;g.targetX=rr[i][1];g.targetY=rr[i][2];C.step(g,C.TICK);if(g.tick%6===0||g.result)frames.push({t:g.tick,hp:g.hp,player:[g.x,g.y],enemies:g.enemies.map(e=>[e.x,e.y,e.type,e.hp]),shots:g.shots.map(b=>[b.x,b.y]),hostile:g.hostile.map(b=>[b.x,b.y,b.radius??2,b.id]),turrets:g.turrets.map(t=>({...C.turretCenter(g,t),kind:t.kind,hp:t.hp,maxHp:t.maxHp,angle:t.heading,locked:t.locked,warning:t.warning,range:t.range,fireTick:t.fireTick})),obstacles:g.obstacles.map(o=>({...C.obstacleRect(g,o),kind:o.kind})),kills:g.kills,escaped:g.escaped});}
 return {result:g.result||"timeout",frames,trace:g.trace,threats:{...g.threats,minClearance:Number.isFinite(g.threats.minClearance)?g.threats.minClearance:null}};
}
function regionPlan(region,mapSeed=42){
 readRequiredRules();fail(integer(region,1,100)&&integer(mapSeed,0,2147483647),"region/map seed");
 const a=C.atlasGrow(mapSeed,0,0,region),z=a.regions[region-1],allowed=new Set(z.records.map(p=>p.n.id)),visited=new Set(),queue=[z.start.n.id],ordered=[];
 if(region>1){const gates=z.gates.filter(p=>p.links.some(id=>a.byId.get(id)?.n.chapter<region));queue.unshift(...gates.map(p=>p.n.id));}
 for(let i=0;i<queue.length;i++){const id=queue[i];if(visited.has(id)||!allowed.has(id))continue;visited.add(id);const p=a.byId.get(id);ordered.push(p);queue.push(...p.links.filter(q=>allowed.has(q)&&!visited.has(q)));}
 fail(ordered.length===z.records.length,"disconnected region");
 const normal=ordered.filter(p=>!p.n.checkpoint),boss=ordered.filter(p=>p.n.checkpoint),curve=require("./region-curve.cjs");
 return [...normal,...boss].map((p,i)=>({id:p.n.id,displayId:p.n.displayId,tier:p.n.tier,boss:p.n.checkpoint,links:p.links.filter(q=>allowed.has(q)),duration:Math.max(24,Math.min(60,p.n.duration)),difficulty:p.n.checkpoint?Math.min(10,3+region):Math.min(10,Math.max(1,region+Math.floor(i/6)+(p.n.tier>=2?2:0))),reward:p.n.reward,coins:p.n.coins,curveTarget:curve.target(region,p.n.displayId,z.records.length),curveBand:curve.band(region)}));
}
function regionCurveAudit(current,previous,older,session,region=current[0]?.mapRegion){
 readRequiredRules();
 const curve=require("./region-curve.cjs").factory(C,economy,compile);
 if(region===1&&!previous.length)return curve.initial(current,session);
 const entry=current.find(d=>d.displayId?.endsWith("-1"));
 fail(entry,"missing region entry");
 return curve.audit(current,previous,older,session.buildStates(entry,{priorOnly:true}));
}
const exactScreenMemo=new Map();
function screenCandidate(d,others=[]){
 const key=JSON.stringify([d,others]);if(exactScreenMemo.has(key))return copy(exactScreenMemo.get(key));
 const v=screenCandidateUncached(d,others);exactScreenMemo.set(key,copy(v));if(exactScreenMemo.size>48)exactScreenMemo.delete(exactScreenMemo.keys().next().value);return v;
}
function screenCandidateUncached(d,others=[]){
 const b=compile(d);if(b.unsupported.length)return {passed:false,flags:b.unsupported};
 const terrain=terrainQuality(d.id,d.duration,C.background.forDraft(d)),density=densityQuality(d,b.definition);
 if(!terrain.passed||!density.passed)return {passed:false,flags:[...terrain.flags,...density.flags],terrain,density};
 const primary=proven(d),basic=basicGate(d,b,primary);if(!basic.passed)return {passed:false,flags:basic.flags,basic};
 const similar=similarities(d,others).filter(q=>q.score>=.85);if(similar.length)return {passed:false,flags:["DUPLICATE"],similar};
 const v=verifyStage(C,d.id,b.definition,primary.state,{fastReject:true,maxSimpleWinRate:simpleRouteLimit(d),deferExploratory:!d.criteria.requireAlternative,requireAlternative:!!d.criteria.requireAlternative});
 if(v.partial)return {passed:false,flags:v.warnings,basic,terrain,density,baseline:{passed:false,candidates:v.candidateCount,fingerprint:v.fingerprint,warnings:v.warnings,failedInput:v.failedInput,failedSimple:v.failedSimple,partial:true}};
 // The omitted portfolio is not a measured rate. Keep local pass and full
 // certification distinct; the strict assessment still invokes full verifyStage.
 if(v.portfolioDeferred===true&&v.localPassed===true)return {passed:true,flags:[],basic,terrain,density,simpleWinRate:null,easeAdvisory:null,portfolioDeferred:true,
  baseline:{passed:true,scope:v.scope,portfolioDeferred:true,successful:null,candidates:v.candidateCount,fingerprint:v.fingerprint,seedAudit:v.seedAudit,robustness:v.robustness,warnings:v.warnings}};
 const simple=v.candidateSummary.filter(x=>x.name==="idle"||x.name.startsWith("hold-")||x.name.startsWith("sweep-")),rate=simple.filter(x=>x.won).length/simple.length;
 const flags=[...(!v.passed?v.warnings.length?v.warnings:["PREAUTHORED_ANSWER_FAILED"]:[]),...(rate>simpleRouteLimit(d)?["SIMPLE_ROUTE_WIN_RATE"]:[])];
 const movementSweeps=allowsRepeatedMovement(d)?simple.filter(x=>x.name.startsWith("sweep-"))
  .map(({name,won,hp,minHpPercent,ticks})=>({name,won,hp,minHpPercent,ticks})):undefined;
 return {passed:!flags.length,flags,basic,terrain,density,simpleWinRate:rate,easeAdvisory:rate>d.criteria.maxSimpleWinRate,movementSweeps,baseline:{passed:v.passed,successful:v.successfulCandidates,candidates:v.candidateCount,fingerprint:v.fingerprint,seedAudit:v.seedAudit,robustness:v.robustness,warnings:v.warnings}};
}
// Reuse a playable layout when only its authored combat path fails. All original gates rerun.
function repairLocalRoute(d,others=[],initial=null){
 const report=initial??screenCandidate(d,others);
 if(report.passed||!report.flags.some(f=>["ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN","PREAUTHORED_ANSWER_FAILED","INPUT_SENSITIVE","INTRO_RHYTHM_FAILED","LIVE_LARGE_COVER_GAP","CROWD_SINGLE_FILE","CROWD_OVERLAP","MONSTER_STUCK"].includes(f)))return {draft:d,report,repaired:false};
 const b=compile(d),primary=proven(d),minimum=economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");
 // Never search a winning route to hide an idle or placement failure.
 if(report.basic?.primary?.passed===false||report.basic?.minimum?.passed===false||(!report.basic?.primary?.passed&&!idleDeathTest(d,b.definition,primary.state).passed)||(!report.basic?.minimum?.passed&&!idleDeathTest(d,b.definition,minimum.state).passed))return {draft:d,report,repaired:false};
 if(report.flags.includes("INPUT_SENSITIVE")&&report.baseline?.failedInput){
  const retimed=require("./route-window.cjs").repair(d,report.baseline.failedInput,q=>screenCandidate(q,others));
  if(retimed)return retimed;
 }
 const p=require("./weapon-route-probe.cjs").factory(C,require("./route-probability.cjs").simulate).probe(d.id,b.definition,primary.state,{limit:d.duration>=35?6:4,force:true});
 for(const row of p.rows.filter(x=>x.name!=="authored"&&x.proof.won&&x.proof.minHpPercent>=40&&x.route.length>=2&&x.route.length<=40).sort((a,b)=>b.proof.minHpPercent-a.proof.minHpPercent)){
  const q=copy(d);q.route=copy(row.route);q.routeStyle="custom";q.revision=(q.revision??1)+1;q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"visible-state tactical route"}))};
  const next=screenCandidate(q,others);if(next.passed)return {draft:q,report:next,repaired:true,source:row.name};
 }
 return {draft:d,report,repaired:false};
}
// Open an observed edge corridor rather than repeatedly relocating one spawn.
// Move only the measured blocker (rock, cover or turret base), preserve object
// population and turret behavior; the actual replay must prove the repair.
function moveBlockerCorridor(d,witness,round=0){
 if(!witness?.nearby?.length)return null;
 const q=copy(d),objects=[...(q.obstacles??[]),...(q.turrets??[])];
 const source=witness.nearby.find(n=>objects.some(o=>o.col===n.col&&o.row===n.row));
 const o=source&&objects.find(x=>x.col===source.col&&x.row===source.row);if(!o)return null;
 const width=OBSTACLES[o.kind]??1,side=o.col===0?1:o.col+width===5?-1:0;
 const occupied=(col,row)=>objects.some(x=>x!==o&&x.row===row&&col<x.col+(OBSTACLES[x.kind]??1)&&col+width>x.col);
 const candidates=[];for(const direction of side?[side]:[-1,1])for(const offset of [1,2])for(const rowOffset of [0,-1,1,-2,2]){
  const col=o.col+direction*offset,row=o.row+rowOffset;
  if(col<(side?1:0)||col+width>(side?4:5)||row>-1||occupied(col,row))continue;
  candidates.push([col,row]);
 }
 if(!candidates.length)return null;
 [o.col,o.row]=candidates[Math.abs(round)%candidates.length];q.revision=(q.revision??1)+1;
 return q;
}
function repairBlockerCorridor(d,witness,round=0){
 const q=moveBlockerCorridor(d,witness,round);if(!q)return null;
 try{const b=compile(q);if(b.unsupported.length||!spawnQuality(b.definition).passed||!densityQuality(q,b.definition).passed)return null;}catch{return null;}
 return q;
}
// A moved blocker can make a different entry unsafe. Reserve all unaffected
// entries, then relocate only the predicted conflicts, never their timing or
// enemy types. This operator is a measured candidate, not an extra pass rule.
function repairBlockerEntrances(d,witness,round=0){
 const q=moveBlockerCorridor(d,witness,round);if(!q)return null;
 const scrollDef={duration:q.duration,spawns:q.waves.filter(w=>w.type==="boss").map(w=>[w.tick,"boss"])},distance=t=>C.stageDistance(scrollDef,t);
 const objects=[...q.turrets,...q.obstacles],safe=[],conflicts=[],entryClear=q.tuning?.entryClear??12;
 for(const w of q.waves){
  if(w.screenPattern||["boss","tank"].includes(w.type))continue;
  // Never regenerate or reinterpret non-dispersed legacy formations.
  if(!Array.isArray(w.entries))return null;
  for(const e of w.entries)(blockedEntrance(w,e,entryClear,objects,distance)?conflicts:safe).push({w,e});
 }
 if(!conflicts.length)return null;
 // Reserve safe future entries as well as already processed entries, so a
 // conflict cannot be repaired by shifting an unaffected entry out of place.
 for(const {w,e} of conflicts.sort((a,b)=>a.e[0]-b.e[0])){
  const [t,ox,oy]=e,side=entrySide(ox,oy),choices=[];
  for(const name of edgeNames)for(const [x,y] of edgeSlots[name]){
   if(safe.some(({e:a})=>Math.abs(t-a[0])<=60&&Math.hypot(x-a[1],y-a[2])<42))continue;
   if(blockedEntrance(w,[t,x,y],entryClear,objects,distance))continue;
   choices.push({x,y,score:(name===side?0:1000)+Math.hypot(x-ox,y-oy)});
  }
  choices.sort((a,b)=>a.score-b.score);
  if(!choices.length)return null;
  [e[1],e[2]]=[choices[0].x,choices[0].y];safe.push({w,e});
 }
 try{
  const before=spawnQuality(compile(d).definition),b=compile(q),after=spawnQuality(b.definition);
  if(b.unsupported.length||!after.passed||before.sides.some(s=>!after.sides.includes(s))||after.singleSideWindows>before.singleSideWindows||!densityQuality(q,b.definition).passed)return null;
 }catch{return null;}
 return q;
}
// Target actual failure causes without throwing away otherwise usable geometry.
function repairCombatCandidate(d,flags,round,witness=null,evidence=null){
 const q=copy(d),has=(...names)=>names.some(x=>flags.includes(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 if(!q.waves?.length||!q.turrets?.length)return null;
 const idle=has("IDLE_CLEAR","CENTER_IDLE_CLEAR","IDLE_SURVIVED","UPGRADED_IDLE_CLEAR","GROWTH_IDLE_NOT_DEAD","SIMPLE_ROUTE_WIN_RATE");
 const hard=has("ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN","GROWTH_ANSWER_FAIL","PREAUTHORED_ANSWER_FAILED","INPUT_SENSITIVE","LOCAL_INPUT_FRAGILE","COMBINED_INPUT_FRAGILE","PRECISION_ANSWER_FAILED","MINIMUM_BOSS_ROUTE_FAIL");
 if(has("MONSTER_STUCK","MONSTER_OVERLAP","GROWTH_MONSTER_STUCK")&&witness){
   const source=witness.nearby?.find(n=>q.obstacles.some(o=>o.col===n.col&&o.row===n.row));
   if(!source){
    // Offscreen entry jam near a fixed turret: retain turret and relocate only the affected spawn.
    if(!Number.isInteger(witness.bornTick)||witness.type==="player")return null;
    let event=null;for(const w of q.waves)if(w.type===witness.type&&!w.screenPattern&&Array.isArray(w.entries))for(const e of w.entries)if(Math.abs(e[0]-witness.bornTick)<=1&&(!event||Math.abs(e[0]-witness.bornTick)<Math.abs(event[0]-witness.bornTick)))event=e;
    if(!event)return null;
    const def=compile(q).definition,others=def.spawns.filter(e=>Math.abs(e[0]-event[0])<=60&&!(e[0]===event[0]&&e[2]===event[1]&&e[3]===event[2])),slots=[...Array.from({length:8},(_,i)=>[35+i*49,-16]),...Array.from({length:8},(_,i)=>[35+i*49,680]),...Array.from({length:9},(_,i)=>[-16,70+i*65]),...Array.from({length:9},(_,i)=>[430,70+i*65])];
    const safe=([x,y])=>{if(others.some(e=>Math.hypot(x-e[2],y-e[3])<42))return false;const tx=x<0?70:x>414?344:x,ty=y<0?80:y>=680?596:y,speed=witness.type==="runner"?82:witness.type==="animal"?90:witness.type==="clown"?37:57;for(let i=0;i<=12;i++){const t=i/12,px=x+(tx-x)*t,py=y+(ty-y)*t,dist=C.stageDistance(def,event[0]+t*Math.hypot(tx-x,ty-y)/speed*60);if(def.obstacles.some(([c,row,w,h])=>px+18>c*82.8&&px-18<(c+w)*82.8&&py+18>680+row*82.8+dist&&py-18<680+(row+h)*82.8+dist))return false;}return true;};
    const choices=slots.filter(s=>Math.hypot(s[0]-event[1],s[1]-event[2])>=42&&safe(s)&&!(witness.y>=620&&s[1]>=680)).sort((a,b)=>{const score=v=>Math.hypot(v[0]-event[1],v[1]-event[2])+(v[1]>=680?150:0);return score(a)-score(b);});
    if(!choices.length)return null;[event[1],event[2]]=choices[round%choices.length];q.revision=(q.revision??1)+1;try{compile(q);}catch{return null;}return q;
   }
   const o=q.obstacles.find(o=>o.col===source.col&&o.row===source.row),width=OBSTACLES[o.kind]??1;
   const occupied=(col,row)=>[...q.obstacles.filter(x=>x!==o),...q.turrets].some(x=>x.row===row&&col<x.col+(OBSTACLES[x.kind]??1)&&col+width>x.col);
   const offsets=[-2,2,-3,3,-4,4,-1,1],maxRow=-Math.ceil((680+C.stageDistance({duration:q.duration,spawns:[]},q.duration*60))/82.8)-2;
   const choices=offsets.map(n=>o.row+n).filter(row=>row<=-1&&row>=maxRow&&!occupied(o.col,row));
   if(!choices.length)return null;
   o.row=choices[round%choices.length];q.revision=(q.revision??1)+1;try{compile(q);}catch{return null;}return q;
 }
 if(!idle&&!hard)return null;
 const pattern=q.waves.find(w=>w.screenPattern),turrets=q.turrets;
 if(idle){
   // Real aimed projectiles, not artificial HP drains. Alternate between pressure timing and durability.
   if(round%3===0&&pattern){pattern.cooldown=clamp((pattern.cooldown??3)*.85,1.5,8);pattern.aimMode="track";pattern.damageFactor=clamp((pattern.damageFactor??.55)*1.15,.1,1.25);}
   else{const t=turrets[round%turrets.length];t.hp=clamp(t.hp*1.35,1,750);t.range=650;t.life=5.5;t.cooldown=clamp(t.cooldown*.85,2,8);t.damage=clamp(t.damage*1.10,1,36);t.endTick=Math.max(t.endTick??1,(q.duration+25)*60);}
 }else{
   // Give a larger dodge window, preserve horde population, terrain and boss minimum HP.
   const source=evidence?.sources?.[0],unattributed=evidence?.unattributed?.amount??0;
   if(source&&source.amount>=unattributed&&source.category==="large"&&pattern){
    // Repair the measured large enemy attack, not random turret parameters.
    if(round%3===0)pattern.cooldown=clamp((pattern.cooldown??3)*1.25,1.5,8);
    else if(round%3===1)pattern.bulletSpeed=clamp((pattern.bulletSpeed??95)*.82,75,150);
    else pattern.damageFactor=clamp((pattern.damageFactor??.55)*.78,.1,1.25);
   }else if(source&&source.amount>=unattributed&&source.category==="turret"){
    const t=turrets.find(t=>t.col===source.col&&t.row===source.row);if(!t)return null;
    if(round%3===0)t.cooldown=clamp(t.cooldown*1.25,1.9,8);
    else if(round%3===1)t.windup=clamp(t.windup+.25,.8,5);
    else t.damage=clamp(t.damage*.8,1,36);
   }else if(source&&source.amount>=unattributed&&source.category==="clown"){
    const w=q.waves.filter(w=>w.type==="clown"&&!w.screenPattern&&w.entries?.length>1).sort((a,b)=>Math.abs(a.entries[0][0]-(source.bornTick??0))-Math.abs(b.entries[0][0]-(source.bornTick??0)))[0];if(!w)return null;
    w.entries=w.entries.map((e,i)=>[e[0]+i*6,...e.slice(1)]);
   }else if(evidence){return null;}else {
    const t=turrets[round%turrets.length];t.cooldown=clamp(t.cooldown*1.18,1.9,8);t.speed=clamp(t.speed*.90,75,150);t.windup=clamp(t.windup+.15,.8,5);
    if(round%2===1&&pattern){pattern.cooldown=clamp((pattern.cooldown??3)*1.12,1.5,8);pattern.bulletSpeed=clamp((pattern.bulletSpeed??95)*.92,75,150);}
   }
 }
 q.revision=(q.revision??1)+1;return q;
}
function search(input,attempts=3){
 fail(integer(attempts,1,100),"attempts 1..100");let best=null,history=[],difficulty=Number(input.difficulty??3),reason="initial",tuning={...input.tuning};const session=regionalGrowth();
 const compare=v=>[Number(!!v.qualityPassed),Number(!!v.passed),-(v.simpleWinRate??1),v.solution?.minHp??0];
 const better=(a,b)=>{const aa=compare(a),bb=compare(b);for(let i=0;i<aa.length;i++)if(aa[i]!==bb[i])return aa[i]>bb[i];return false;};
 for(let i=0;i<attempts;i++){try{
  const variant=Number(input.attempt||0)+i;const d=draftCandidate({...input,difficulty,tuning,seed:(Number(input.seed??271828)+Math.floor(variant/100)*65537)%2147483648,attempt:variant%100});const v=assess(d,session);
  history.push({attempt:d.attempt,difficulty,tuning:{...d.tuning},reason,status:v.status,rate:v.simpleWinRate??null,warnings:v.strictWarnings||v.unsupported});
  if(v.qualityPassed&&(!best||better(v,best.report)))best={draft:d,report:v};
  if(v.qualityPassed)break;
  const warnings=v.strictWarnings??[];
  if(warnings.some(w=>/OBJECT_GAP|OBJECT_LAYOUT|TOO_FEW_OBJECTS|COVER_GAP/.test(w))){tuning.cover=Math.min(5,(tuning.cover??4)+.5);reason="increase visible cover, then reallocate entrances";}
  else if(warnings.some(w=>/ENTRY_|CROWD_|MONSTER_STUCK/.test(w))){tuning.spacing=Math.min(28,(tuning.spacing??16)+3);tuning.waveIntensity=Math.max(.8,(tuning.waveIntensity??1)-.08);reason="spread timing, regenerate route geometry";}
  else if(warnings.includes("LIVE_LARGE_SOLO_PHASE")){tuning.arenaAt=Math.max(.48,(tuning.arenaAt??.58)-.04);reason="overlap large enemy with pursuit waves";}
  else if(warnings.includes("PREAUTHORED_ANSWER_FAILED")||warnings.includes("INPUT_SENSITIVE")||warnings.includes("ALL_KILLS_PLAYTEST_FAILED")){reason="regenerate with a different preauthored route and protect the approach to the large enemy";tuning.arenaAt=Math.max(.48,(tuning.arenaAt??.58)-.02);}
  else if(warnings.includes("INTRO_RHYTHM_FAILED")){tuning.fireTempo=Math.min(1.5,(tuning.fireTempo??1)+.12);reason="reduce introductory bullet pressure before changing population";}
  else if(v.status==="MANDATORY_GATE_FAILED"&&v.strictWarnings.some(w=>["IDLE_CLEAR","IDLE_SURVIVED","IDLE_ESCAPE_NOT_DEATH"].includes(w))){difficulty=Math.min(10,difficulty+1);tuning.waveIntensity=Math.min(1.45,(tuning.waveIntensity??1)+.10);reason="무조작 사망 조건: 추격 압박 조정";}
  else if(!v.passed){if(v.idleClear){difficulty=Math.min(10,difficulty+1);reason="idle clear: increase pressure and change layout";}else{reason="preserve answer; change layout before reducing pressure";if(i%2===1)difficulty=Math.max(1,difficulty-1);}}
  else if(v.strictWarnings.includes("PROBABILITY_TARGET_MISS")){const actual=v.probability.points.find(p=>p.executionPercent===d.criteria.targetExecution).winPercent;difficulty=Math.max(1,Math.min(10,difficulty+(actual>d.criteria.targetWin?1:-1)));reason="adjust threat pressure toward probability target; preserve answer";}
  else{difficulty=Math.min(10,difficulty+1);reason="too many simple clears: raise pressure and change layout; preserve answer";}
 }catch(e){history.push({attempt:i,difficulty,reason,status:"INVALID",error:e.message});reason="invalid geometry: new layout";}}
 return {best,history,cache:session.stats()};
}
const research=require("./research-v3.cjs").factory(C),experimental=require("./research-experiments.cjs").factory(C),movement=require("./research-movement.cjs"),formation=require("./research-formation.cjs"),bossDesign=require("./research-boss.cjs"),barrage=require("./research-barrage.cjs"),timeline=require("./research-timeline.cjs"),objectDesign=require("./research-objects.cjs"),weaponDesign=require("./research-weapons.cjs"),feelDesign=require("./research-feel.cjs"),funAnalysis=require("./research-fun.cjs"),stageDiversity=require("./research-stage-diversity.cjs");
function researchAudit(d,opts={}){
 fail(opts&&typeof opts==="object"&&!Array.isArray(opts),"invalid research options");
 const exclusive=["funAnalysis","feelDesign","weaponDesign","objectDesign","timeline","barrage","bossDesign","formation","movement","experimental","safety","patches","compareMode"];
 fail(exclusive.filter(k=>opts[k]!==undefined).length<=1,"연구 실행 종류는 하나만 지정; 여러 기능은 통합 타임라인에서 조합");
 fail(Object.keys(opts).every(k=>["mode","policy",...exclusive].includes(k)),"unknown research option");
 const built=compile(d);fail(!built.unsupported.length,"engine unsupported: "+built.unsupported.join(","));
 const mode=opts.mode??"primary",policy=opts.policy??"authored";
 fail(["primary","minimum"].includes(mode),"invalid research build");
 const state=mode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;
 const route=research.makeRoute(d,policy);
 if(opts.funAnalysis!==undefined){fail(!opts.feelDesign&&!opts.weaponDesign&&!opts.objectDesign&&!opts.timeline&&!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&!opts.barrage&&opts.compareMode===undefined,"재미 분석은 독립 실험");const o=opts.funAnalysis;fail(o&&typeof o==="object"&&Object.keys(o).every(k=>["profile","comparison","timeline"].includes(k)),"invalid fun analysis options");const profile=funAnalysis.validate(o.profile??{}),comparison=o.comparison??"growth";fail(["growth","idle","orbit","cutback","horizontal","timeline"].includes(comparison),"invalid fun comparison");fail(comparison==="timeline"||o.timeline===undefined,"timeline only in timeline comparison");const baseline=research.run(d.id,JSON.parse(JSON.stringify(built.definition)),state,route,policy,funAnalysis.hooks(profile));let variant,variantRoute=route,variantMode=mode,normalizedTimeline=null;
 if(comparison==="timeline"){fail(o.timeline,"timeline config required");const exp=timeline.prepare(built.definition,o.timeline),TC=timeline.engine(),TR=require("./research-v3.cjs").factory(TC);normalizedTimeline=exp.normalized;variant=TR.run(d.id,exp.definition,state,route,policy,funAnalysis.hooks(profile,timeline.hooks(exp)));}
 else if(comparison==="growth"){variantMode=mode==="primary"?"minimum":"primary";const alt=variantMode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;variant=research.run(d.id,JSON.parse(JSON.stringify(built.definition)),alt,route,policy,funAnalysis.hooks(profile));}
 else{variantRoute=research.makeRoute(d,comparison);variant=research.run(d.id,JSON.parse(JSON.stringify(built.definition)),state,variantRoute,comparison,funAnalysis.hooks(profile));}
 return {baseline,variant,delta:research.compare(baseline,variant),funAnalysis:{profile,comparison,variantMode,variantRoute,timeline:normalizedTimeline},experimentalOnly:true,mode,route};}
 if(opts.feelDesign!==undefined){fail(!opts.weaponDesign&&!opts.objectDesign&&!opts.timeline&&!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&!opts.barrage&&opts.compareMode===undefined,"타격감 연구는 단독 A/B 실행");const exp=feelDesign.prepare(built.definition,opts.feelDesign),FC=feelDesign.engine(),FR=require("./research-v3.cjs").factory(FC),neutral=feelDesign.prepare(built.definition,{});const baseline=FR.run(d.id,neutral.definition,state,route,policy,feelDesign.hooks(neutral)),variant=FR.run(d.id,exp.definition,state,route,policy,feelDesign.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),feelDesign:exp.profile,experimentalOnly:true,mode,route};}
 if(opts.weaponDesign!==undefined){fail(!opts.objectDesign&&!opts.timeline&&!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&!opts.barrage&&opts.compareMode===undefined,"무기 연구는 단독 A/B 실행");const exp=weaponDesign.prepare(built.definition,opts.weaponDesign),WC=weaponDesign.engine(),WR=require("./research-v3.cjs").factory(WC),neutral=weaponDesign.prepare(built.definition,{});const baseline=WR.run(d.id,neutral.definition,state,route,policy,weaponDesign.hooks(neutral)),variant=WR.run(d.id,exp.definition,state,route,policy,weaponDesign.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),weaponDesign:exp.profile,experimentalOnly:true,mode,route};}
 if(opts.objectDesign!==undefined){fail(!opts.timeline&&!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&!opts.barrage&&opts.compareMode===undefined,"오브제 연구는 단독 A/B 실행");const exp=objectDesign.prepare(built.definition,opts.objectDesign),OC=objectDesign.engine(),OR=require("./research-v3.cjs").factory(OC);const baseline=research.run(d.id,built.definition,state,route,policy),variant=OR.run(d.id,exp.definition,state,route,policy,objectDesign.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),objectDesign:exp.profile,experimentalOnly:true,mode,route};}
 if(opts.timeline!==undefined){fail(!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&!opts.barrage&&opts.compareMode===undefined,"통합 타임라인은 독립 A/B 실행");const exp=timeline.prepare(built.definition,opts.timeline),TC=timeline.engine(),TR=require("./research-v3.cjs").factory(TC);const profile=funAnalysis.validate(exp.normalized.analysis??{}),baseline=research.run(d.id,JSON.parse(JSON.stringify(built.definition)),state,route,policy,funAnalysis.hooks(profile)),variant=TR.run(d.id,exp.definition,state,route,policy,funAnalysis.hooks(profile,timeline.hooks(exp)));return {baseline,variant,delta:research.compare(baseline,variant),timeline:exp.normalized,funAnalysis:{profile,comparison:"timeline",variantMode:mode,variantRoute:route,timeline:exp.normalized},experimentalOnly:true,mode,route};}
 if(opts.barrage!==undefined){fail(!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&!opts.bossDesign&&opts.compareMode===undefined,"탄막 연구는 단독 A/B 실행");const exp=barrage.prepare(built.definition,opts.barrage),PC=barrage.engine(),PR=require("./research-v3.cjs").factory(PC);const baseline=research.run(d.id,built.definition,state,route,policy),variant=PR.run(d.id,exp.definition,state,route,policy,barrage.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),barrage:exp.profile,experimentalOnly:true,mode,route};}
 if(opts.bossDesign!==undefined){fail(!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&!opts.formation&&opts.compareMode===undefined,"보스 연구는 단독 A/B 실행");const exp=bossDesign.prepare(built.definition,opts.bossDesign),BC=bossDesign.engine(),BR=require("./research-v3.cjs").factory(BC);const baseline=research.run(d.id,built.definition,state,route,policy),variant=BR.run(d.id,exp.definition,state,route,policy,bossDesign.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),bossDesign:exp.profile,experimentalOnly:true,mode,route};}
 if(opts.formation!==undefined){fail(!opts.patches&&!opts.experimental&&!opts.safety&&!opts.movement&&opts.compareMode===undefined,"편대 연구는 단독 A/B 실행");const exp=formation.prepare(built.definition,opts.formation),FC=formation.engine(),FR=require("./research-v3.cjs").factory(FC);const baseline=research.run(d.id,built.definition,state,route,policy),variant=FR.run(d.id,exp.definition,state,route,policy,formation.hooks(exp));return {baseline,variant,delta:research.compare(baseline,variant),formation:exp.profile,formationGroups:exp.groups,experimentalOnly:true,mode,route};}
 if(opts.movement!==undefined){fail(!opts.patches&&!opts.experimental&&!opts.safety&&opts.compareMode===undefined,"이동 연구는 단독 A/B 실행");const profile=movement.validate(opts.movement),MC=movement.engine(),MR=require("./research-v3.cjs").factory(MC);const baseline=research.run(d.id,built.definition,state,route,policy),variant=MR.run(d.id,built.definition,state,route,policy,movement.hooks(profile));return {baseline,variant,delta:research.compare(baseline,variant),movement:profile,experimentalOnly:true,mode,route};}
 fail(!opts.safety||(!opts.experimental&&!opts.patches&&opts.compareMode===undefined),"회피 시험은 기존 규칙 단독 실행");const baseline=research.run(d.id,built.definition,state,route,policy,null,opts.safety??null);
 if(opts.experimental!==undefined){fail(!opts.patches&&opts.compareMode===undefined,"실험 모드에는 일반 초안 수정/장비 비교를 동시에 적용하지 않음");const exp=experimental.prepare(built.definition,opts.experimental),variant=research.run(d.id,exp.definition,state,route,policy,exp.hooks);return {baseline,variant,delta:research.compare(baseline,variant),experimental:exp.config,experimentalOnly:true,mode,route};}
 if(opts.compareMode!==undefined){fail(["primary","minimum"].includes(opts.compareMode),"invalid comparison build");fail(!opts.patches,"choose one comparison type");const s=opts.compareMode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;const variant=research.run(d.id,built.definition,s,route,policy);return {baseline,variant,delta:research.compare(baseline,variant),mode,compareMode:opts.compareMode,route};}
 if(opts.patches){const edit=research.changes(d,opts.patches),b=compile(edit.draft);fail(!b.unsupported.length,"variant unsupported: "+b.unsupported.join(","));const variant=research.run(d.id,b.definition,state,route,policy);return {baseline,variant,delta:research.compare(baseline,variant),diff:edit.diff,variantDraft:edit.draft,mode,route};}
 return {baseline,mode,route};
}
function researchTimelinePlan(d){const b=compile(d);fail(!b.unsupported.length,"engine unsupported");return timeline.plan(b.definition);}
function researchCatalog(){return {...research.catalog(),experimentalPresets:experimental.catalog(),movement:movement.catalog(),formation:formation.catalog(),bossDesign:bossDesign.catalog(),barrage:barrage.catalog(),objectDesign:objectDesign.catalog(),weaponDesign:weaponDesign.catalog(),feelDesign:feelDesign.catalog(),funAnalysis:funAnalysis.catalog(),stageDiversity:{fields:stageDiversity.fields,policies:stageDiversity.policies}};}
function researchStageDiversity(entries,opts={}){
 const o=stageDiversity.validate(opts);fail(Array.isArray(entries)&&entries.length>=1&&entries.length<=32,"1..32 stages per comparison");const rows=[],compiled=[];
 for(const [i,e] of entries.entries()){const d=e.draft,row={key:"stage"+i,id:e.id??d?.id??null,displayId:e.displayId??d?.displayId??d?.id??null,source:e.source??"draft",status:e.status??"unverified",seed:d?.seed??null,difficulty:d?.difficulty??null,playbacks:[]};rows.push(row);if(!d){row.error="no candidate available";continue;}try{const b=compile(d);fail(!b.unsupported.length,"engine unsupported: "+b.unsupported.join(","));row.features={normal:stageDiversity.vector(b.definition),mirror:stageDiversity.vector(b.definition,true)};row.signature=signature(d);row.placementPassed=spawnQuality(b.definition).passed===true;row.counts={enemies:b.definition.spawns.length,objects:b.definition.obstacles.length,turrets:b.definition.turrets.length,duration:b.definition.duration};compiled.push({d,b,row});}catch(e){row.error=e.message;}}
 const selected=stageDiversity.selectIndices(compiled.length,o.replayCount);
 for(const j of selected){const {d,b,row}=compiled[j];try{const state=o.mode==="minimum"?economy.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:proven(d).state;for(const policy of o.policies){const hook=funAnalysis.hooks({windowTicks:120});hook.captureFrames=false;const run=research.run(d.id,JSON.parse(JSON.stringify(b.definition)),state,research.makeRoute(d,policy),policy,hook);row.playbacks.push(stageDiversity.playback(run));}row.build={mode:o.mode,hands:row.playbacks.length?state.hands.map(h=>({equipped:h.equipped,level:h.owned[h.equipped]})):[],skills:state.skills};}catch(e){row.replayError=e.message;}}
 return {...stageDiversity.report(rows,o),options:o,sampleKeys:selected.map(j=>compiled[j].row.key)};
}
function researchDiversity(d,opts={}){
 const count=opts.count??12,replayCount=opts.replayCount??3;fail(integer(count,1,100)&&integer(replayCount,0,Math.min(8,count)),"diversity sample bounds");compile(d);
 const A=require("./research-audits.cjs").factory(C),rows=[];let replayed=0;
 for(let i=0;i<count;i++){const row={seed:(d.seed+i)%2147483648,attempt:(d.attempt+i)%100,compiled:false,placementPassed:false};rows.push(row);
  try{const q=draftCandidate({...d,seed:row.seed,attempt:row.attempt,authoredRoute:d.route});const b=compile(q);if(b.unsupported.length)throw Error(b.unsupported.join(","));row.compiled=true;row.features=A.features(b.definition);row.signature=signature(q);const sp=spawnQuality(b.definition);row.placementPassed=sp.passed===true;if(!row.placementPassed){row.error="spawn quality";continue;}if(replayed<replayCount){replayed++;const z=researchAudit(q,{mode:"primary",policy:"authored"}).baseline;row.replay={result:z.result,hp:z.hp,kills:z.kills,peakAlive:z.peakAlive,peakBullets:z.peakBullets,travel:z.travel};}}
  catch(e){row.error=e.message;}
 }
 return {summary:A.summarize(rows),rows};
}
function previewRoute(d,variant){
 const def=compile(d).definition,state=proven(d).state;
 const simulate=require("./route-probability.cjs").simulate;
 const probe=require("./weapon-route-probe.cjs").factory(C,simulate);
 const result=probe.probe(d.id,def,state,{force:true,start:variant,limit:1,tacticalOnly:true});
 const row=result.rows.filter(x=>x.name!=="authored"&&x.route.length>1&&x.route.length<=40)
  .sort((a,b)=>Number(b.proof.won)-Number(a.proof.won)||b.proof.minHpPercent-a.proof.minHpPercent)[0];
 if(!row)return null;
 const q=copy(d);
 q.route=row.route;q.routeStyle="custom";q.revision=(q.revision??1)+1;
 q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"tactical reposition"}))};
 return q;
}
function refineWindow(d,variant){
 const shifts=[[0,-6,6],[0,6,-6],[-6,0,0],[6,0,0],[0,0,10],[0,0,-10],[-12,6,0],[12,-6,0],[0,12,0],[0,-12,0],[6,6,6],[-6,-6,-6],[0,3,0],[0,-3,0],[0,0,3],[0,0,-3],[3,0,0],[-3,0,0],[0,8,8],[0,-8,-8],[0,10,-10],[-9,0,6],[9,0,-6],[0,-10,10]];
 let best=null;
 for(let i=variant;i<shifts.length;i+=3){
  if(i>=12&&best?.margin>=25)break;
  const [dt,dx,dy]=shifts[i],q=copy(d);
  q.route=q.route.map(([t,x,y],j)=>j?[Math.max(1,t+dt),Math.max(18,Math.min(396,x+dx)),Math.max(18,Math.min(662,y+dy))]:[t,x,y]);
  q.routeStyle="custom";q.revision=(q.revision??1)+1;
  q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"widen input window"}))};
  const margin=previewMargin(q);
  if(!best||margin>best.margin)best={q,margin};
  if(margin>=45)break;
 }
 return best.q;
}
function previewMargin(d,geometry=false,observed=null){
 const def=compile(d).definition,state=proven(d).state;
 const simulate=require("./route-probability.cjs").simulate;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));let worst=100;
 const idle=idleEvidence(d,def,state,1,"real-no-input");
 if(!idle.passed){if(observed)observed.flags=[idle.reason];return -200;}
 if(geometry){
  for(const mode of ["real-no-input","fixed-origin"]){
   const row=idleEvidence(d,def,state,state.seed,mode);
   if(!row.passed){if(observed)observed.flags=[row.reason];return -200;}
  }
  const rhythm=combatRhythm(d,def,state);
  if(observed)Object.assign(observed,rhythm.experience,{
   rangedShare:rhythm.composition.rangedShare,mixedFraction:rhythm.composition.mixedFraction,
   coverMissing:rhythm.composition.coverFraction,pressureRange:rhythm.composition.pressureRange,
   flags:rhythm.flags,dominant:rhythm.damageEvidence.sources[0]?.category});
  if(!rhythm.passed)return -150;
 }
 for(const dir of [0,-1,1]){
  const route=d.route.map(([t,x,y],i)=>[i?Math.max(1,t+dir*6):0,clamp(x+dir*6,12,402),clamp(y-dir*6,12,668)]);
  for(let i=1;i<route.length;i++)route[i][0]=Math.max(route[i][0],route[i-1][0]+1);
  const r=simulate(C,d.id,def,route,{...state,seed:1});
  if(!r.won)return -100+dir*dir*50;
  worst=Math.min(worst,r.minHpPercent);
 }
 return worst;
}
return {proofRevision,localProofRevision,fingerprintDraft,previewCameraTrace,cameraEntryProposals,repairBlockerEntrances,repairBlockerCorridor,refineWindow,previewRoute,previewMargin,allowsRepeatedMovement,simpleRouteLimit,previewIdle,previewStatic,requiredComposition,measuredRepair,researchAudit,researchCatalog,researchTimelinePlan,researchDiversity,researchStageDiversity,repairCombatCandidate,repairLocalRoute,weaponRouteProbe,candidateGrowth,spawnQuality,crowdFrame,regionCurveAudit,regionPlan,screenCandidate,regionalGrowth,basicGate,regionalGrowthAudit,draftCandidate,regionalStage,readRequiredRules,stuckMonitor,idleDeathTest,mandatoryGate,combatRhythm,terrainQuality,densityQuality,TYPES,FORMATIONS,MOTIONS,TURRETS,FIRE,THEMES,PATTERNS,OBSTACLES,LIMITS,newDraft,compile,assess,signature,replay,search,curve,audit,economyQuote,growthCompare,growthCatalog,policyPreview,endlessTest,precisionAudit,refineDraft,spatialAudit,growthPrecision,reactionAudit,corridorAudit,similarities,rewardAudit,experienceAudit,playtestPrepare,playtestReview,pacingRepair,investmentAudit,solverAudit};
}
module.exports=labFactory(loadCore(),verifyStage);
