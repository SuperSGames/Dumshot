"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function experienceFactory(C,simulate){
 const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),round=x=>Math.round(x*100)/100;
 const defaults={schema:1,profiles:[{id:"learning",keep:.65,delay:24,jitter:24},{id:"regular",keep:.85,delay:12,jitter:12},{id:"skilled",keep:.97,delay:6,jitter:6}],samples:24,skilledMinWin:.75,minimumSkillGap:.15,maxQuietSeconds:5,maxEmptyTailSeconds:3,maxSustainedPressureSeconds:10,minimumWarningSeconds:.3,unlock:{gun_turret:1,dual_gun_turret:1,fortified_gun_turret:1,rocket_turret:4,electric_coil:4,toxic_turret:6,flame_turret:6,saw_turret:6,flail_turret:6},enforceRhythm:false,enforceSkill:false};
 function policy(input){const p={...copy(defaults),...copy(input??{}),unlock:{...defaults.unlock,...(input?.unlock??{})}};const num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;const int=(x,a,b)=>Number.isInteger(x)&&num(x,a,b);
  if(p.schema!==1||!int(p.samples,12,48)||!Array.isArray(p.profiles)||p.profiles.length!==3||!p.profiles.every((x,i)=>x.id===defaults.profiles[i].id&&num(x.keep,0,1)&&int(x.delay,0,60)&&int(x.jitter,0,80))||p.profiles.some((x,i)=>i&&(x.keep<p.profiles[i-1].keep||x.delay>p.profiles[i-1].delay||x.jitter>p.profiles[i-1].jitter))||!num(p.skilledMinWin,0,1)||!num(p.minimumSkillGap,0,1)||!num(p.maxQuietSeconds,1,30)||!num(p.maxEmptyTailSeconds,0,30)||!num(p.maxSustainedPressureSeconds,1,60)||!num(p.minimumWarningSeconds,0,3)||!Object.keys(defaults.unlock).every(k=>int(p.unlock[k],1,100))||typeof p.enforceRhythm!=="boolean"||typeof p.enforceSkill!=="boolean")throw Error("invalid experience policy");return p;}
 function rhythm(id,d,state,p){
  const g=C.verificationStart(copy(state),id,d);g.trace=[];let i=0,rows=[],r=null,sparse=0,visibleEnemies=0,visibleObjects=0,lastKill=0,lastShots=0,lastZone=0,quiet=0,longestQuiet=0,quietStart=null,quietRanges=[],high=0,longestHigh=0,lastAction=0,lastThreat=0,peakPressure=0,closeTicks=0,warningLead=[],firstThreat=null,finalKill=null;
  const limit=Math.ceil((d.duration+45)/C.TICK);
  for(let j=0;j<limit&&!g.result;j++){while(i+1<d.route.length&&d.route[i+1][0]<=g.tick)i++;g.targetX=d.route[i][1];g.targetY=d.route[i][2];const x=g.x,y=g.y,hp=g.hp;C.step(g,C.TICK);
   if(!r)r={startTick:g.tick,endTick:g.tick,ticks:0,activeTicks:0,pressureSum:0,maxPressure:0,kills:0,launched:0,zoneAttacks:0,netHpLoss:0,movement:0,closeTicks:0};
   const near=g.enemies.filter(z=>z.hp>0&&Math.hypot(z.x-g.x,z.y-g.y)<145).length,close=g.hostile.filter(z=>Math.hypot(z.x-g.x,z.y-g.y)<85).length;
   const shownEnemies=g.enemies.filter(z=>z.hp>0&&z.x>=0&&z.x<=414&&z.y>=0&&z.y<=680).length,shownObjects=g.obstacles.filter(o=>{const q=C.obstacleRect(g,o);return q.y<650&&q.y+q.h>30;}).length;visibleEnemies+=shownEnemies;visibleObjects+=shownObjects;sparse+=+(shownEnemies+shownObjects<4);
   const rear=g.enemies.filter(z=>z.hp>0&&z.y>640).length,warning=g.turrets.filter(t=>t.warning).length+g.enemies.filter(z=>z.locked!==null&&z.locked!==undefined||z.dashUntil>g.tick).length;
   const zone=(g.threats.zoneAttacks||0)-lastZone,shots=g.threats.launched-lastShots,kills=g.kills-lastKill;
   const active=g.enemies.some(z=>z.hp>0&&z.x>=-16&&z.x<=430&&z.y>=-16&&z.y<=710)||g.hostile.length>0||warning>0||zone>0||g.poison.length>0||kills>0;
   // Heuristic intensity: observable nearby threats, interception urgency, warned attacks, not a measured emotion.
   const pressure=clamp(near*1.5+close*.7+rear*2+warning*1.2+zone*2,0,10);
   r.endTick=g.tick;r.ticks++;r.activeTicks+=+active;r.pressureSum+=pressure;r.maxPressure=Math.max(r.maxPressure,pressure);r.kills+=kills;r.launched+=shots;r.zoneAttacks+=zone;r.netHpLoss+=Math.max(0,hp-g.hp);r.movement+=Math.hypot(x-g.x,y-g.y);r.closeTicks+=+(close>0);closeTicks+=+(close>0);
   if(active){lastThreat=g.tick;if(firstThreat===null)firstThreat=g.tick;if(quietStart!==null){quietRanges.push({startTick:quietStart,endTick:g.tick-1,seconds:quiet/60});quietStart=null;}quiet=0;}else{if(!quiet)quietStart=g.tick;quiet++;longestQuiet=Math.max(longestQuiet,quiet);}
   high=pressure>=6?high+1:0;longestHigh=Math.max(high,longestHigh,high);peakPressure=Math.max(peakPressure,pressure);if(kills)finalKill=g.tick;if(Math.hypot(x-g.x,y-g.y)>1||kills||shots||zone)lastAction=g.tick;
   lastKill=g.kills;lastShots=g.threats.launched;lastZone=g.threats.zoneAttacks||0;
   if(g.tick%60===0||g.result){rows.push({...r,meanPressure:round(r.pressureSum/r.ticks),activePercent:round(r.activeTicks/r.ticks*100),netHpLoss:round(r.netHpLoss),movement:round(r.movement)});r=null;}
  }
  if(r)rows.push({...r,meanPressure:round(r.pressureSum/r.ticks),activePercent:round(r.activeTicks/r.ticks*100),netHpLoss:round(r.netHpLoss),movement:round(r.movement)});
  if(quietStart!==null)quietRanges.push({startTick:quietStart,endTick:g.tick,seconds:quiet/60});
  const warnings=new Map();for(const ev of g.trace){if(ev.event==="warning"||ev.event==="dash-warning")warnings.set(ev.source+":"+ev.fireTick,ev);if(ev.event==="launch"||ev.event==="zone"){const w=warnings.get(ev.source+":"+ev.tick);if(w)warningLead.push((ev.tick-w.tick)/60);}}
  const activePercent=100*rows.reduce((n,x)=>n+x.activeTicks,0)/Math.max(1,g.tick),tail=(g.tick-lastThreat)/60;
  const flags=[];if(sparse/Math.max(1,g.tick)>.25)flags.push("SPARSE_SCREEN");if(longestQuiet/60>p.maxQuietSeconds)flags.push("LONG_QUIET_INTERVAL");if(tail>p.maxEmptyTailSeconds)flags.push("EMPTY_CLEAR_TAIL");if(longestHigh/60>p.maxSustainedPressureSeconds)flags.push("SUSTAINED_PRESSURE");if(warningLead.some(x=>x<p.minimumWarningSeconds))flags.push("SHORT_ATTACK_WARNING");
  return {result:g.result??"timeout",seconds:g.tick/60,activePercent:round(activePercent),meanVisibleEnemies:round(visibleEnemies/Math.max(1,g.tick)),meanVisibleObjects:round(visibleObjects/Math.max(1,g.tick)),sparseScreenPercent:round(100*sparse/Math.max(1,g.tick)),firstThreatSeconds:firstThreat===null?null:firstThreat/60,finalKillSeconds:finalKill===null?null:finalKill/60,emptyTailSeconds:round(tail),longestQuietSeconds:round(longestQuiet/60),longestHighSeconds:round(longestHigh/60),peakPressure:round(peakPressure),nearProjectileSeconds:round(closeTicks/60),warningMinSeconds:warningLead.length?Math.min(...warningLead):null,rows,quietRanges:quietRanges.filter(x=>x.seconds>=1),flags};
 }
 function skill(id,d,state,p){
  if(d.route.length<2||d.route.length>40)throw Error("experience requires 1..39 decisions");let seed=101927;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const draws=Array.from({length:p.samples},()=>d.route.slice(1).map(()=>[rnd(),rnd(),rnd(),rnd()])),cache=new Map();
  const run=route=>{const k=JSON.stringify(route);if(!cache.has(k))cache.set(k,simulate(C,id,d,route,state));return cache.get(k);};
  const base=run(d.route),idle=run([[0,207,460]]),rows=[];
  for(const profile of p.profiles){const outcomes=[];for(const draw of draws){const route=[d.route[0]];for(let i=1;i<d.route.length;i++){const [keep,late,xx,yy]=draw[i-1];if(keep>profile.keep)continue;const [t,x,y]=d.route[i],hi=i+1<d.route.length?d.route[i+1][0]-1:Math.max(t,Math.round(d.duration*60));const tick=clamp(t+Math.round(late*profile.delay),route.at(-1)[0]+1,hi);if(tick<=route.at(-1)[0])continue;route.push([tick,clamp(x+Math.round((xx*2-1)*profile.jitter),12,402),clamp(y+Math.round((yy*2-1)*profile.jitter),12,668)]);}
   outcomes.push(run(route));}
   const wins=outcomes.filter(x=>x.won),missed=outcomes.filter(x=>!x.won&&x.escaped>0).length;rows.push({...profile,trials:outcomes.length,wins:wins.length,winRate:wins.length/outcomes.length,meanHp:round(outcomes.reduce((n,x)=>n+x.minHpPercent,0)/outcomes.length),escapedFailures:missed,otherFailures:outcomes.length-wins.length-missed,noHitWins:wins.filter(x=>!x.threats.hit&&!x.threats.zoneHits).length});}
  const gap=rows[2].winRate-rows[0].winRate,flags=[];if(rows[2].winRate<p.skilledMinWin)flags.push("SKILLED_SAMPLE_TOO_HARD");if(gap<p.minimumSkillGap)flags.push("LOW_SKILL_DIFFERENTIATION");if(rows.some((x,i)=>i&&x.winRate<rows[i-1].winRate))flags.push("NONMONOTONIC_SKILL_SAMPLES");if(idle.won)flags.push("IDLE_CLEAR");
  return {base,idle,rows,gap,uniqueReplays:cache.size,flags,scope:"paired deterministic route-informed input error samples; not human win rates or measured fun"};
 }
 function curriculum(id,d,p){const region=Math.ceil(Number(id.split("-")[0])/10),issues=[];for(const t of d.turrets??[]){const earliest=p.unlock[t.kind];if(earliest&&region<earliest)issues.push({kind:t.kind,region,earliest});}return {region,issues,flags:issues.length?["MECHANIC_TOO_EARLY"]:[],scope:"region-based provisional unlocks; stages inside a region can be played in any order"};}
 function audit(id,d,state,input,minimumState){const p=policy(input),r=rhythm(id,d,state,p),s=skill(id,d,state,p),c=curriculum(id,d,p);const minimum=minimumState?skill(id,d,minimumState,p):null;const blocking=[...c.flags,...r.flags.filter(x=>["SPARSE_SCREEN","LONG_QUIET_INTERVAL","EMPTY_CLEAR_TAIL"].includes(x)),...(p.enforceRhythm?r.flags:[]),...(p.enforceSkill?[...s.flags,...(minimum?.flags??[])]:[])];return {policy:p,rhythm:r,skill:s,minimumSkill:minimum,curriculum:c,blocking:[...new Set(blocking)],advisories:[...new Set([...r.flags,...s.flags,...(minimum?.flags??[])])],scope:"mechanical indicators for designer review; actual human enjoyment and learning require playtests"};}
 function rhythmPreview(id,d,state,input){const p=policy(input);return {mode:"rhythm-preview",rhythm:rhythm(id,d,state,p),curriculum:curriculum(id,d,p),skillMeasured:false,skillRequiredForFullAudit:p.enforceSkill,replays:{rhythm:1,skill:0},scope:"정답 입력의 전투 리듬만 확인한 미리보기입니다. 실력 표본·최저 성장 장비·승인 조건은 검증하지 않았습니다."};}
 return {policy,audit,curriculum,rhythmPreview};
}
module.exports=experienceFactory(loadCore(),simulate);
