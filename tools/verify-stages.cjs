"use strict";
const fs=require("node:fs");
const {loadCore}=require("./stage-core.cjs");
// Cache only exact deterministic inputs, scoped to the current engine instance.
// A partial rejection is never used as a full verification report.
const verifyMemo=new WeakMap();
const alternativeMemo=require("./combat-memo.cjs")(24);
function verifyStage(C,id,d,state=null,options={}){
 let memo=verifyMemo.get(C);if(!memo){memo=new Map();verifyMemo.set(C,memo);}
 const key=JSON.stringify([id,d,state]),fast=!!options.fastReject;
 const defer=fast&&options.deferExploratory===true&&options.maxSimpleWinRate===1&&options.requireAlternative!==true;
 const rejectKey="reject:"+JSON.stringify([options.maxSimpleWinRate??null,defer])+":"+key;
 // A successful loose screen is not evidence for a tighter simple-route cap.
 const screenKey="screen:"+JSON.stringify([options.maxSimpleWinRate??null,defer])+":"+key;
 const hit=fast?(memo.get(screenKey)??memo.get(rejectKey)):memo.get(key);
 if(hit)return JSON.parse(JSON.stringify(hit));
 const result=verifyUncached(C,id,d,state,options);
 memo.set(result.partial?rejectKey:fast?screenKey:key,JSON.parse(JSON.stringify(result)));
 if(memo.size>64)memo.delete(memo.keys().next().value);
 return result;
}
function verifyUncached(C,id,d,state=null,options={}){
  const fast=!!options.fastReject;
  const check=(v,m)=>{if(!v)throw Error(id+": "+m)};
  check(/^[1-9]\d*-[0-4]$/.test(id),"invalid id");
  check(Number.isInteger(d.tier)&&d.tier>=1&&d.tier<=3&&Number.isFinite(d.duration)&&d.duration>=5&&d.duration<=120,"tier/duration");
  check(Array.isArray(d.spawns)&&d.spawns.length>0&&d.spawns.length<=500&&Array.isArray(d.obstacles),"missing data");
  const cells=new Set(),kinds=["crate","rock","barrel","barrier","spiked_barricade","concrete_barrier","medical_cart","road_barrier","sandbags","generator","wrecked_car","broken_wall","concrete_barrier_wide","barrel_group","crate_wide","sandbags_wide","turret_base"];
  for(const o of d.obstacles){check(Array.isArray(o)&&o.length===5,"obstacle format");const [x,y,w,h,k]=o;check([x,y,w,h].every(Number.isInteger)&&x>=0&&x+w<=C.GRID_COLS&&y<0&&[[1,1],[2,1],[1,2],[2,2]].some(p=>p[0]===w&&p[1]===h)&&kinds.includes(k),"obstacle grid/type");for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const key=xx+","+yy;check(!cells.has(key),"overlapping obstacles");cells.add(key);}}
  for(const key of cells){const row=key.split(",")[1];check(Array.from({length:C.GRID_COLS},(_,x)=>!cells.has(x+","+row)).some(Boolean),"fully blocked row");}
  const turretKinds=["gun_turret","dual_gun_turret","fortified_gun_turret"],turretFire=["aimed","fan","radial","cross","spiral","sweep"];
  const ids=new Set();for(const t of d.turrets||[]){const num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;check(C.turretModes[t.kind]?.includes(t.fire)&&typeof t.id==="string"&&!ids.has(t.id)&&["fixed","track"].includes(t.aimMode)&&Number.isInteger(t.startTick)&&Number.isInteger(t.endTick)&&t.startTick>=1&&t.endTick<=Math.round((d.duration+45)/C.TICK)&&t.endTick>t.startTick&&num(t.angle,0,360)&&num(t.rotation,1,360)&&num(t.range,40,680)&&num(t.windup,.1,5)&&num(t.cooldown,.15,10)&&Number.isInteger(t.count)&&num(t.count,1,24)&&num(t.speed,30,500)&&num(t.spread,0,360)&&num(t.damage,1,100)&&num(t.radius,1,8)&&num(t.life,.1,6)&&t.destructible===true&&num(t.hp,1,5000),"unsupported or invalid turret");ids.add(t.id);check(d.obstacles.some(o=>o[0]===t.col&&o[1]===t.row&&o[2]===1&&o[3]===1&&o[4]==="turret_base"),"missing turret collision base");}
  for(const [i,e] of d.spawns.entries()){check(Array.isArray(e)&&(e.length===4||e.length===5),"spawn format");const [t,k,x,y]=e;check(Number.isInteger(t)&&t>0&&t<=Math.round(d.duration/C.TICK)&&Object.hasOwn(C.enemies,k)&&Number.isFinite(x)&&Number.isFinite(y)&&x>=-30&&x<=444&&y>=-30&&y<=710&&(!i||t>=d.spawns[i-1][0]),"spawn data");if(e.length===5)C.validateBehavior(e[4]);const radius=k==="boss"||k==="tank"?24:12;check(k==="boss"||k==="tank"||!d.obstacles.some(([col,row,w,h])=>{let sy=680+row*C.TILE+C.stageDistance(d,t);return x+radius>col*C.TILE&&x-radius<(col+w)*C.TILE&&y+radius>sy&&y-radius<sy+h*C.TILE;}),"spawn inside obstacle at tick "+t);}
  const limit=Math.ceil((d.duration+45)/C.TICK);
  function run(route,policy=null,seed=1,proof="full"){
    return require("./combat-slice.cjs").replay(["route",id,d,state,route,seed,policy?candidates.length:null,proof],
      ()=>simulateRoute(route,policy,seed,proof));
  }
  // Local authored replays use early rejection; a completed route is exactly
  // the same telemetry as the full strict simulation. Share its durable
  // occurrence-indexed record, but any early rejection must still run to
  // completion for strict reports. Repeated seeds keep distinct occurrences.
  function authoredTerminal(route,seed=1){
    const measured=run(route,null,seed,"authored");
    return ["collision","hp-margin"].includes(measured.result)?run(route,null,seed,"full"):measured;
  }
  function* simulateRoute(route,policy,seed,proof){
    check(route.length&&route.every((p,i)=>Array.isArray(p)&&p.length===3&&Number.isInteger(p[0])&&(i?p[0]>route[i-1][0]:p[0]===0)&&Number.isFinite(p[1])&&Number.isFinite(p[2])&&p[1]>=12&&p[1]<=402&&p[2]>=12&&p[2]<=668),"invalid route");
    const st=state?JSON.parse(JSON.stringify(state)):C.blank();st.seed=seed;const g=C.verificationStart(st,id,d);let i=0,minHp=g.hp,damage=0,movement=0,playerOverlap=0,enemyOverlap=0,peak=0;const record=route.map(p=>p.slice());
    g.labNoFX=true;
    let rejected=null;
    for(let j=0;j<limit&&!g.result;j++){
      if(policy&&g.tick%30===0){const p=policy(g),last=record.at(-1);if(last[1]!==p[0]||last[2]!==p[1]){if(last[0]===g.tick)record.pop();record.push([g.tick,...p]);}}
      while(i+1<record.length&&record[i+1][0]<=g.tick)i++;
      g.targetX=record[i][1];g.targetY=record[i][2];const hp=g.hp,x=g.x,y=g.y;C.step(g,C.TICK);
      minHp=Math.min(minHp,g.hp);damage+=Math.max(0,hp-g.hp);movement+=Math.hypot(x-g.x,y-g.y);if(C.blocked(g,g.x,g.y))playerOverlap++;
      for(const e of g.enemies)if(C.blocked(g,e.x,e.y,e.type==="boss"?24:12))enemyOverlap++;
      peak=Math.max(peak,g.enemies.length);
      // These failures are cumulative. Later ticks cannot make the same
      // replay eligible. Keep full per-route telemetry on certification.
      if(proof!=="full"&&(playerOverlap||enemyOverlap)){
        rejected="collision";break;
      }
      if(proof==="authored"&&Math.round(100000*minHp/g.maxHp)<25000){
        rejected="hp-margin";break;
      }
      if(g.tick%60===0)yield;
    }
    const round=v=>Math.round(v*1000)/1000;
    return {won:!rejected&&g.result==="won"&&(d.bossEncounter?g.bossKilled:!g.escaped&&g.spawnIndex===d.spawns.length&&g.enemies.length===0)&&!playerOverlap&&!enemyOverlap,result:rejected??g.result??"timeout",kills:g.kills,escaped:g.escaped,hp:round(g.hp),maxHp:g.maxHp,minHp:round(minHp),minHpPercent:round(100*minHp/g.maxHp),damage:round(damage),movement:round(movement),playerOverlap,enemyOverlap,peak,ticks:g.tick,threats:{...g.threats,minClearance:Number.isFinite(g.threats.minClearance)?g.threats.minClearance:null},route:record};
  }
  const center=[[0,207,460]],candidates=[];
  const alternative=alternativeMemo(C,id,d,state);
  function add(name,route,policy=null){
    // Always replay the authored solution, its determinism check and jitter.
    const mode=fast&&name!=="idle"?(name==="authored"?"authored":"alternative"):"full";
    const proof=name==="authored"?(fast?run(route,policy,1,mode):authoredTerminal(route)):alternative([name,route,1,mode],()=>run(route,policy,1,mode));
    candidates.push({name,...proof});
  }
  add("idle",center);
  const reject=warning=>({id,fingerprint:C.fingerprint(d),passed:false,qualityPassed:false,partial:true,warnings:[warning],candidateCount:candidates.length,successfulCandidates:candidates.filter(c=>c.won).length,idleClear:candidates[0].won,seedAudit:[],robustness:[],candidateSummary:candidates,alternatives:[]});
  if(fast&&candidates[0].won)return reject("CENTER_IDLE_CLEAR");
  if(d.route&&d.route.length>1&&JSON.stringify(d.route[0])===JSON.stringify(center[0]))add("authored",d.route);
  const authored=candidates.find(c=>c.name==="authored");
  if(fast&&(!authored?.won||authored.minHpPercent<25))return reject("PREAUTHORED_ANSWER_FAILED");
  // A candidate with a proven failed seed/jitter cannot pass the original
  // verifier. Run these decisive tests before the 36 alternative routes.
  // Reuse the successful preflight replays in the full proof.
  let preflight=null;
  if(fast){
    const seeds=[1,78,123456],replays=[authored];
    for(const seed of seeds.slice(1)){
      const row=run(authored.route,null,seed,"authored");
      if(!row.won||row.minHpPercent<25)return reject("PREAUTHORED_ANSWER_FAILED");
      replays.push(row);
    }
    const deterministic=JSON.stringify(run(authored.route,null,1,"authored"))===JSON.stringify(Object.fromEntries(Object.entries(authored).filter(([k])=>k!=="name")));
    if(!deterministic)return reject("PREAUTHORED_ANSWER_FAILED");
    const variants=[];for(const seed of seeds)for(const dir of [-1,1]){
      const q={...run(jitter(authored.route,dir),null,seed,"authored"),seed,dir};variants.push(q);
      if(!q.won||q.minHpPercent<25)return {...reject("INPUT_SENSITIVE"),failedInput:{seed,dir,minHpPercent:q.minHpPercent,result:q.result}};
    }
    preflight={replays:replays.map(({name,...q})=>q),variants,deterministic};
  }
  // Only the advisory alternative portfolio can move to strict. A local-only
  // success carries a distinct result field and cannot satisfy a full proof.
  if(fast&&options.deferExploratory===true&&options.maxSimpleWinRate===1&&options.requireAlternative!==true){
    const {replays,variants}=preflight,seeds=[1,78,123456];
    const seedAudit=replays.map((v,i)=>({seed:seeds[i],won:v.won,hp:v.minHpPercent,kills:v.kills,ticks:v.ticks,enemyOverlap:v.enemyOverlap,playerOverlap:v.playerOverlap}));
    const solution={name:"authored",...replays.reduce((a,b)=>a.minHpPercent<=b.minHpPercent?a:b)};
    return {id,fingerprint:C.fingerprint(d),scope:"LOCAL_AUTHORED",portfolioDeferred:true,localPassed:true,passed:null,qualityPassed:null,
      candidateCount:candidates.length,successfulCandidates:null,idleClear:false,warnings:[],seedAudit,solution,
      robustness:variants.map(({route,...v})=>v),alternatives:null,
      candidateSummary:candidates.map(({name,won,result,kills,escaped,minHp,damage,movement,playerOverlap,enemyOverlap,peak,ticks})=>({name,won,result,kills,escaped,minHp,damage,movement,playerOverlap,enemyOverlap,peak,ticks}))};
  }
  const simpleRoutes=[];
  for(const x of [80,138,276,334])for(const y of [350,500,600])simpleRoutes.push(["hold-"+x+"-"+y,[[0,x,y]]]);
  for(const y of [380,480,590])for(const period of [120,240,360])for(const reverse of [false,true]){let route=[[0,reverse?330:84,y]];for(let t=period;t<limit;t+=period)route.push([t,((t/period)%2===1)!==reverse?330:84,y]);simpleRoutes.push(["sweep-"+y+"-"+period+"-"+reverse,route]);}
  // Once the wins already exceed the final denominator's cap, no remaining
  // losses can rescue a screening candidate. Full certification runs every route.
  const totalSimple=simpleRoutes.length+1;
  let simpleWins=Number(candidates[0].won);
  for(const [name,route] of simpleRoutes){
    add(name,route);
    simpleWins+=Number(candidates.at(-1).won);
    if(fast&&Number.isFinite(options.maxSimpleWinRate)&&simpleWins/totalSimple>options.maxSimpleWinRate){
      const winner=candidates.at(-1);
      return {...reject("SIMPLE_ROUTE_WIN_RATE"),simpleWins,totalSimple,
        failedSimple:{name:winner.name,route:winner.route,hp:winner.minHpPercent,seed:1}};
    }
  }
  for(const y of [340,460,570])for(const bias of [0,1])add("avoid-"+y+"-"+bias,center,g=>{let best=null;for(const x of [55,115,175,235,295,355]){if(C.blocked(g,x,y,18))continue;let score=-Math.hypot(g.x-x,g.y-y)*.1+bias*x*.001;for(const e of g.enemies){let dist=Math.hypot(e.x-x,e.y-y);score+=Math.min(dist,180)*.06;if(dist<85)score-=(85-dist)*2;}for(const b of g.hostile){const dist=Math.hypot(b.x+b.vx*.22-x,b.y+b.vy*.22-y);if(dist<70)score-=(70-dist)*3;}if(!best||score>best.score)best={score,p:[x,y]};}return best?best.p:[207,y];});
  const wins=candidates.filter(v=>v.won).sort((a,b)=>b.minHp-a.minHp||a.damage-b.damage||a.ticks-b.ticks||a.movement-b.movement);
  function jitter(route,dir){return route.map(([t,x,y],i)=>[i?Math.max(1,t+dir*6):0,Math.max(12,Math.min(402,x+dir*6)),Math.max(12,Math.min(668,y-dir*6))]).map((p,i,a)=>{if(i&&p[0]<=a[i-1][0])p[0]=a[i-1][0]+1;return p;});}
  let solution=null,robustness=[],seedAudit=[];
  for(const w of wins.filter(w=>w.name==="authored")){const seeds=[1,78,123456],replays=preflight?.replays??seeds.map(seed=>authoredTerminal(w.route,seed));seedAudit=replays.map((v,i)=>({seed:seeds[i],won:v.won,hp:v.minHpPercent,kills:v.kills,ticks:v.ticks,enemyOverlap:v.enemyOverlap,playerOverlap:v.playerOverlap}));const deterministic=preflight?.deterministic??(JSON.stringify(authoredTerminal(w.route,1))===JSON.stringify(replays[0]));if(!deterministic||!replays.every(v=>v.won&&v.minHpPercent>=25))continue;const variants=preflight?.variants??seeds.flatMap(seed=>[-1,1].map(dir=>({...authoredTerminal(jitter(w.route,dir),seed),seed,dir})));if(!solution||variants.filter(v=>v.won&&v.minHpPercent>=25).length>robustness.filter(v=>v.won&&v.minHpPercent>=25).length){solution={name:w.name,...replays.reduce((a,b)=>a.minHpPercent<=b.minHpPercent?a:b)};robustness=variants;}if(variants.every(v=>v.won&&v.minHpPercent>=25))break;}
  const warnings=[];if(candidates[0].won)warnings.push("CENTER_IDLE_CLEAR");if(solution&&solution.minHpPercent<25)warnings.push("LOW_HP_MARGIN");if(solution&&robustness.some(v=>!v.won))warnings.push("INPUT_SENSITIVE");if(wins.length<2)warnings.push("FEW_FOUND_ROUTES");if(!solution)warnings.push("PREAUTHORED_ANSWER_FAILED");
  const passed=!!solution&&solution.minHpPercent>=25&&robustness.every(v=>v.won&&v.minHpPercent>=25)&&!candidates[0].won;
  return {id,fingerprint:C.fingerprint(d),passed,qualityPassed:passed&&!warnings.includes("CENTER_IDLE_CLEAR"),baseline:state?{hands:state.hands,skills:state.skills}:"dual Lv1 pistols, no skills",candidateCount:candidates.length,successfulCandidates:wins.length,idleClear:candidates[0].won,warnings,seedAudit,solution,robustness:robustness.map(({route,...v})=>v),alternatives:wins.filter(w=>solution&&JSON.stringify(w.route)!==JSON.stringify(solution.route)).slice(0,3).map(({name,minHp,kills,ticks,route})=>({name,minHp,kills,ticks,route})),candidateSummary:candidates.map(({name,won,result,kills,escaped,minHp,damage,movement,playerOverlap,enemyOverlap,peak,ticks})=>({name,won,result,kills,escaped,minHp,damage,movement,playerOverlap,enemyOverlap,peak,ticks})),failureSummary:candidates.slice(0,3).map(({name,result,playerOverlap,enemyOverlap,kills})=>({name,result,playerOverlap,enemyOverlap,kills}))};
}
function regression(C){
  const ok=(v,m)=>{if(!v)throw Error("regression: "+m)};
  const g=C.start(C.blank(),"endless");g.spawn=100;for(const hand of g.hands)hand.fire=1;g.obstacles=[{col:2,row:-6,w:1,h:1,kind:"crate"}];const q=C.obstacleRect(g,g.obstacles[0]);// Check the transparent top margin and the actual solid silhouette separately.
  ok(C.wallHit(g,q.x-20,q.y+10,q.x+q.w+20,q.y+10)===Infinity,"transparent crate margin");
  ok(C.wallHit(g,q.x-20,q.y+40,q.x+q.w+20,q.y+40)!==Infinity,"blocked ray");ok(C.wallHit(g,q.x-20,q.y-10,q.x+q.w+20,q.y-10)===Infinity,"clear ray");g.shots=[{x:q.x+7,y:q.y+40,vx:450,vy:0,life:1,damage:10}];g.hostile=[{x:q.x+8,y:q.y+40,vx:170,vy:0,life:1,damage:10}];C.step(g,C.TICK);ok(!g.shots.length&&!g.hostile.length,"projectiles blocked");const d=C.stageData["1-1"];let rejected=false;try{verifyStage(C,"1-1",{...d,obstacles:[[0,-10,2,1,"barrier"],[1,-10,1,1,"crate"]]});}catch{rejected=true;}ok(rejected,"overlap rejected");rejected=false;try{verifyStage(C,"1-1",{...d,obstacles:[[5,-15,1,1,"rock"]],spawns:[[540,"walker",345,-16]]});}catch{rejected=true;}ok(rejected,"spawn collision rejected");const b=C.verificationStart(C.blank(),"1-1",d);b.enemies.push({type:"walker",x:207,y:761,hp:20,speed:0,damage:0,attack:1});C.step(b,C.TICK);ok(b.result==="lost","escape fails");return ["both projectiles blocked","overlap rejected","spawn collision rejected","escaped enemy fails"];
}
module.exports={verifyStage,regression};
if(require.main===module){try{const args=process.argv.slice(2),C=loadCore();let results;if(args[0]==="--draft"){const d=JSON.parse(fs.readFileSync(args[1],"utf8"));results=[verifyStage(C,d.id,d.definition)];}else results=Object.entries(C.stageData).map(([id,d])=>verifyStage(C,id,d));const report={version:C.version,tickHz:60,regression:regression(C),stages:results};console.log(JSON.stringify(report,null,2));if(results.some(r=>!r.passed)||(args.includes("--strict")&&results.some(r=>!r.qualityPassed)))process.exitCode=1;}catch(e){console.error(e.stack);process.exitCode=1;}}
