"use strict";
function adaptiveFactory(){
 const clone=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),round=x=>Math.round(x*1000)/1000;
 function diagnose(e,minWins=2){
  const reasons=[],best=e.best??{},idle=e.idle??{};
  if(!e.winCount)reasons.push("NO_CLEAR");
  else if(e.winCount<minWins||best.hp/Math.max(1,best.maxHp)<.25)reasons.push("FRAGILE_CLEAR");
  if(idle.result!=="lost"||idle.hp!==0)reasons.push(idle.result==="timeout"?"IDLE_TIMEOUT":"IDLE_SURVIVES");
  if(e.easiest!=null&&e.easiest>.85)reasons.push("TOO_EASY");
  if(!e.featureOK)reasons.push("WEAK_SIGNATURE");
  if(e.diversityWarnings)reasons.push("SIMILAR");
  return reasons;
 }
 function knobs(d){
  const p=d.timeline.profiles??{},w=d.draft.waves??[],ts=d.draft.turrets??[],large=w.filter(x=>x.screenPattern),m=p.movement,form=p.formation,bar=p.barrage,boss=p.bossDesign,obj=p.objectDesign;
  const a=[],add=(name,group,get,set,low,high,integer=false)=>a.push({name,group,get,set,low,high,integer});
  if(m)add("추격 속도","chase",()=>m.speedFactor??1,v=>m.speedFactor=v,.65,2.2);
  else if(!boss)add("일반 추격 속도","chase",()=>1,v=>p.movement={type:"all",speedFactor:v},.65,2);
  if(ts.length){const mean=k=>ts.reduce((n,t)=>n+t[k],0)/ts.length,scale=(k,v,lo,hi)=>{const avg=mean(k);ts.forEach(t=>t[k]=round(clamp(t[k]*v/Math.max(.001,avg),lo,hi)));};
   add("포탑 피해","turret",()=>mean("damage"),v=>scale("damage",v,2,45),2,45);
   add("포탑 내구","turretHP",()=>mean("hp"),v=>scale("hp",v,80,900),80,900);
  }
  if(bar){
   add("탄막 피해","barrage",()=>bar.layers.reduce((n,t)=>n+(t.damage??.55),0)/bar.layers.length,v=>{const mean=bar.layers.reduce((n,t)=>n+(t.damage??.55),0)/bar.layers.length;bar.layers.forEach(t=>t.damage=round(clamp((t.damage??.55)*v/mean,.1,2)));},.1,2);
   add("탄막 휴식","barrageInverse",()=>bar.rest??90,v=>bar.rest=v,50,420,true);
   add("탄막 발수","signature",()=>bar.layers[0].count??5,v=>bar.layers[0].count=v,2,9,true);
  }
  if(form){
   add("편대 적탄 피해","formation",()=>form.bulletDamageFactor??.5,v=>form.bulletDamageFactor=v,.15,2);
   add("편대 하강 깊이","formationMotion",()=>form.maxDiveY??430,v=>form.maxDiveY=v,330,590,true);
   add("편대 하강 속도","formationMotion",()=>form.diveSpeed??200,v=>form.diveSpeed=v,130,350,true);
  }
  if(large.length){
   const mean=()=>large.reduce((n,t)=>n+(t.damageFactor??1),0)/large.length;
   add("대형 공격 피해","large",mean,v=>{const x=mean();large.forEach(t=>t.damageFactor=round(clamp((t.damageFactor??1)*v/x,.25,1.8)));},.25,1.8);
  }
  if(boss?.phases?.length){const attacks=boss.phases.flatMap(q=>q.attacks??[]),mean=()=>attacks.reduce((n,q)=>n+(q.damage??.55),0)/Math.max(1,attacks.length);
   if(attacks.length)add("보스 패턴 피해","large",mean,v=>{const x=mean();attacks.forEach(t=>t.damage=round(clamp((t.damage??.55)*v/x,.1,2)));},.1,2);
  }
  if(obj){add("폭발 피해","blast",()=>obj.damage??95,v=>obj.damage=v,60,260,true);add("폭발 범위","blast",()=>obj.radius??120,v=>obj.radius=v,85,205,true);}
  return a;
 }
 function propose(parent,reasons,iteration){
  const q=parent.evaluation,b=parent.design.timeline.profiles??{},move=q.runs.filter(x=>x.policy!=="idle"),failures=move.filter(x=>x.result!=="won"),lost=failures.filter(x=>x.hp===0),killRatio=Math.max(0,...move.map(x=>x.kills/Math.max(1,x.scheduled))),hard=reasons.includes("NO_CLEAR")||reasons.includes("FRAGILE_CLEAR"),easy=reasons.includes("TOO_EASY"),idle=reasons.includes("IDLE_SURVIVES")||reasons.includes("IDLE_TIMEOUT"),weak=reasons.includes("WEAK_SIGNATURE");
  const hits={};for(const r of (lost.length?lost:move))for(const [k,v] of Object.entries(r.hitSources??{}))hits[k]=(hits[k]??0)+v;
  const primary=Object.entries(hits).sort((a,b)=>b[1]-a[1])[0]?.[0];
  const prefer=primary==="turret"?["barrage","turret","barrageInverse","chase","large","formation"]:primary==="large"?["large","barrage","formation","chase","turret","barrageInverse"]:["chase","formation","large","turret","barrage","barrageInverse"];
  const evidence=measuredCause(q,reasons),out=[],push=(reason,action,mutate)=>{const d=clone(parent.design),changes=[];mutate(d,changes);if(changes.length)out.push({design:d,reason,action,changes});};
  function scale(reason,groups,factor,all=false){push(reason,"scale:"+groups.join("+"),(d,changes)=>{const opts=knobs(d).filter(k=>groups.includes(k.group));for(const k of (all?opts:opts.slice(0,1))){const prev=k.get(),f=k.group==="barrageInverse"?1/factor:k.group==="blast"?1/factor:factor;let v=clamp(prev*f,k.low,k.high);v=k.integer?Math.round(v):round(v);if(v===round(prev))continue;k.set(v);changes.push({field:k.name,from:round(prev),to:v});}});}
  if(hard){
   if(evidence.category==="formation-contact"&&b.formation)push("실제 편대 돌진 접촉 피해 과다 / 공격수·하강 간격 분산","fix-formation-contact",(d,c)=>{const p=d.timeline.profiles.formation,old=clone(p);p.maxAttackers=Math.max(1,(p.maxAttackers??2)-1);p.attackIntervalTicks=Math.min(120,Math.max(40,Math.round((p.attackIntervalTicks??24)*1.5)));p.diveSpeed=Math.max(130,Math.round((p.diveSpeed??230)*.8));p.maxDiveY=Math.max(330,Math.round((p.maxDiveY??475)*.9));if(JSON.stringify(old)!==JSON.stringify(p))c.push({field:"formation.contact",from:old,to:p});});
   if(evidence.category==="formation-projectile"&&b.formation)push("실측 편대 탄막 피해 집중 / 발사 간격과 피해량 조정","fix-formation-shot",(d,c)=>{const p=d.timeline.profiles.formation,old=clone(p);p.bulletDamageFactor=round(Math.max(.15,(p.bulletDamageFactor??.9)*.72));p.attackIntervalTicks=Math.min(120,Math.max(32,Math.round((p.attackIntervalTicks??24)*1.3)));if(JSON.stringify(old)!==JSON.stringify(p))c.push({field:"formation.shot",from:old,to:p});});
   if(evidence.category==="formation-projectile"&&b.formation){
    const shotEdits=[
     ["formation-shot-damage","탄막 피해량만 완화",p=>{p.bulletDamageFactor=round(Math.max(.1,(p.bulletDamageFactor??.9)*.55));}],
     ["formation-shot-density","탄막 겹침 분리",p=>{p.bulletCount=Math.max(1,(p.bulletCount??3)-1);p.maxAttackers=Math.max(1,(p.maxAttackers??2)-1);}],
     ["formation-shot-tempo","편대 공격 간격 확보",p=>{p.attackIntervalTicks=Math.min(120,Math.max(40,Math.round((p.attackIntervalTicks??24)*1.6)));p.warningTicks=Math.min(120,Math.max(45,Math.round((p.warningTicks??40)*1.4)));}],
     ["formation-shot-speed","탄막 회피 시간 확보",p=>{p.bulletSpeed=Math.max(40,Math.round((p.bulletSpeed??115)*.75));}],
     ["formation-shot-overlap","편대 탄막의 동시 공격과 피해 복합 보정",p=>{p.maxAttackers=1;p.bulletCount=Math.max(1,(p.bulletCount??3)-1);p.bulletDamageFactor=round(Math.max(.1,(p.bulletDamageFactor??.9)*.7));p.attackIntervalTicks=Math.min(120,Math.max(40,Math.round((p.attackIntervalTicks??24)*1.5)));}]
    ];for(const [action,reason,edit] of shotEdits)push(reason,action,(d,c)=>{const f=d.timeline.profiles.formation,old=clone(f);edit(f);if(JSON.stringify(old)!==JSON.stringify(f))c.push({field:"formation.projectile",from:old,to:f});});
   }
   if(evidence.category?.startsWith("contact-"))push("실측 "+evidence.category+" 접촉 피해 / 해당 적의 추격 속도·출현 밀도 분산","fix-contact-wave",(d,c)=>{const type=evidence.category.slice(8),peak=evidence.tick??0,ws=(d.draft.waves??[]).filter(w=>!w.screenPattern&&w.type===type&&Array.isArray(w.entries)&&w.entries.length>1).sort((x,y)=>Math.abs(x.tick-peak)-Math.abs(y.tick-peak)).slice(0,2);for(const w of ws){const before=w.entries.map(e=>e[0]),after=before.map((t,i)=>Math.min(d.draft.duration*60,t+i*10));if(after.some((t,i)=>i&&t<=after[i-1]))continue;w.entries=w.entries.map((e,i)=>[after[i],...e.slice(1)]);if(JSON.stringify(before)!==JSON.stringify(after))c.push({field:"wave."+w.tick+".spacing",from:before,to:after});}});
   if(evidence.block&&evidence.block.count>=30)push("실제 통로 정체 "+evidence.block.kind+" / 해당 장애물 위치 개선","fix-obstacle-stall",(d,c)=>{const o=d.draft.obstacles.find(x=>x.col===evidence.block.col&&x.row===evidence.block.row&&x.kind===evidence.block.kind);if(!o)return;const width=k=>["wrecked_car","broken_wall","concrete_barrier_wide","barrel_group","crate_wide","sandbags_wide"].includes(k)?2:1;const w=width(o.kind),others=[...d.draft.obstacles.filter(x=>x!==o),...d.draft.turrets];const candidates=[o.col-1,o.col+1,0,5-w].filter(x=>x>=0&&x+w<=5&&x!==o.col&&!others.some(z=>z.row===o.row&&x<z.col+width(z.kind)&&x+w>z.col));if(candidates.length){const from=o.col;o.col=candidates[0];c.push({field:"obstacle."+o.row+".col",from,to:o.col});}});
   const factor=!q.winCount&&killRatio<.55?.62:.84;
   // A near-clear is a local repair problem, not a fresh layout search.
   if(b.barrage&&q.winCount>=2&&q.idle.result==="lost"&&q.idle.hp===0&&q.best.hp/q.best.maxHp<.25){
    const peak=(q.best.damageWindows??[])[0],deficit=.25*q.best.maxHp-q.best.hp;
    for(const strength of [.65,.48,.82])push("기존 성공 경로 보존 / 부족 체력 "+round(deficit)+"의 집중 피격 보정","repair-fragile-"+strength,(d,c)=>{
     const p=d.timeline.profiles,bar=p.barrage,ts=d.draft.turrets??[];
     const record=(o,k,v,label)=>{if(o[k]!==v){c.push({field:label,from:o[k],to:v});o[k]=v;}};
     // Keep all emitters, projectile counts, enemy waves and layouts intact.
     for(const [i,t] of ts.entries()){
      const near=peak&&Math.abs((t.startTick??0)-peak.tick)<=240;
      record(t,"damage",round(Math.max(2,t.damage*(near?strength*.85:strength))),"turret."+i+".damage");
     }
     for(const [i,l] of bar.layers.entries())record(l,"damage",round(Math.max(.1,(l.damage??.55)*strength)),"barrage.layer."+i+".damage");
     for(const [i,w] of d.draft.waves.entries())if(w.screenPattern)record(w,"damageFactor",round(Math.max(.25,(w.damageFactor??1)*strength)),"large."+i+".damageFactor");
    });
   }
   // Diagnose the loss window before touching individual damage multipliers.
   const windows=failures.flatMap(x=>x.damageWindows??[]),peak=windows.slice().sort((a,b)=>b.loss-a.loss)[0];
   if(b.barrage&&peak&&lost.length>=Math.max(1,move.length-1)){
    push("전 공략 사망 / 고내구 추격 무리를 분산하고 탄막 중심으로 재설계","rebuild-barrage-composition",(d,c)=>{
     const p=d.timeline.profiles,ts=d.draft.turrets??[],ws=(d.draft.waves??[]).filter(w=>!w.screenPattern);
     // Keep the number of enemies, the miniboss and the defining barrage emitter.
     for(const [i,w] of ws.entries())if(w.type==="clown"&&i%3!==0){c.push({field:"wave."+i+".type",from:w.type,to:"walker"});w.type="walker";}
     for(const [i,t] of ts.entries()){const before={hp:t.hp,damage:t.damage,cooldown:t.cooldown,startTick:t.startTick};t.hp=Math.max(100,Math.round(t.hp*.55));t.damage=Math.max(4,round(t.damage*.55));if(Number.isFinite(t.cooldown))t.cooldown=Math.min(6,round(t.cooldown*1.5));if(i&&Number.isFinite(t.startTick)&&Number.isFinite(t.endTick))t.startTick=Math.max(t.startTick,Math.min(t.endTick-120,t.startTick+150*i));c.push({field:"turret."+i,from:before,to:{hp:t.hp,damage:t.damage,cooldown:t.cooldown,startTick:t.startTick}});}
     const bar=p.barrage;bar.rest=Math.min(260,Math.max(120,Math.round((bar.rest??90)*1.25)));for(const l of bar.layers)l.damage=round(Math.max(.18,(l.damage??.55)*.6));
     p.movement={...(p.movement??{}),type:"all",speedFactor:.78};c.push({field:"barrage+movement",to:{rest:bar.rest,speedFactor:.78}});
    });
    push("이동 공략 전멸 / 적탄과 추격 동시 과밀 분리","split-threat-window",(d,c)=>{
     const p=d.timeline.profiles,ts=d.draft.turrets??[];
     for(const [i,t] of ts.entries()){
      const old={damage:t.damage,hp:t.hp,cooldown:t.cooldown,startTick:t.startTick};
      if(Number.isFinite(t.damage))t.damage=round(Math.max(2,t.damage*.7));
      if(Number.isFinite(t.hp))t.hp=round(Math.max(80,t.hp*.65));
      if(Number.isFinite(t.cooldown))t.cooldown=round(Math.min(6,t.cooldown*1.3));
      if(i>0&&Number.isFinite(t.startTick)&&Number.isFinite(t.endTick))t.startTick=Math.max(t.startTick,Math.min(t.endTick-180,t.startTick+120*i));
      if(JSON.stringify(old)!==JSON.stringify({damage:t.damage,hp:t.hp,cooldown:t.cooldown,startTick:t.startTick}))c.push({field:"turret."+i,from:old,to:{damage:t.damage,hp:t.hp,cooldown:t.cooldown,startTick:t.startTick}});
     }
     const bar=p.barrage,oldRest=bar.rest??90;bar.rest=Math.min(300,Math.round(oldRest*1.35));c.push({field:"barrage.rest",from:oldRest,to:bar.rest});
     for(const [i,l] of bar.layers.entries()){const old=l.damage??.55;l.damage=round(Math.max(.12,old*.7));c.push({field:"barrage.layer."+i+".damage",from:old,to:l.damage});}
     if(!p.movement)p.movement={type:"all",speedFactor:.85};else p.movement.speedFactor=round(Math.max(.65,(p.movement.speedFactor??1)*.85));
    });
    push("피격 집중 시점 / 추격 몬스터 압박 분산","spread-pursuit-wave",(d,c)=>{
     const ws=(d.draft.waves??[]).filter(w=>!w.screenPattern&&Array.isArray(w.entries)&&w.entries.length>2);
     const ranked=ws.slice().sort((a,b)=>Math.abs(a.tick-peak.tick)-Math.abs(b.tick-peak.tick)).slice(0,3);
     for(const w of ranked){const before=w.entries.map(e=>e[0]),first=before[0];const after=before.map((t,i)=>Math.min(d.draft.duration*60,t+i*8));if(after.some((t,i)=>i&&t<=after[i-1]))continue;w.entries=w.entries.map((e,i)=>[after[i],...e.slice(1)]);if(after.some((v,i)=>v!==before[i]))c.push({field:"wave."+first+".entries",from:before,to:after});}
    });
   }
   // First change overlapping threat timing rather than repeatedly shrinking the same damage.
   if(b.barrage&&parent.design.draft.turrets.length>1)push("교차 위협 과밀 / 포탑 가동 시간을 분산","stagger-turrets",(d,c)=>{const ts=d.draft.turrets;for(let i=1;i<ts.length;i++){const t=ts[i],old=t.startTick??1,end=t.endTick??d.draft.duration*60,v=Math.min(end-120,old+90*i);if(v>old){t.startTick=v;c.push({field:"turret."+i+".startTick",from:old,to:v});}}});
   if(b.formation&&idle)push("편대 고정 위치 정체 / 플레이어 추적 하강과 복귀 주기 조정","formation-pursuit",(d,c)=>{const f=d.timeline.profiles.formation;for(const [k,v] of Object.entries({diveTarget:"player",maxDiveY:Math.min(570,Math.max(500,f.maxDiveY??430)),cycles:Math.max(1,(f.cycles??2)-1),legTimeoutTicks:Math.max(180,(f.legTimeoutTicks??420)-60)})){if(f[k]!==v){c.push({field:"formation."+k,from:f[k],to:v});f[k]=v;}}});
   // Reduce dominant threats without removing the encounter's defining pattern.
   scale("복수 위협 동시 완화",["chase","turret","turretHP","barrage","barrageInverse","formation","large"],factor===.62?.76:.9,true);
   for(const g of [...new Set([...prefer,"turretHP"])])scale("이동 공략 실패 / 주요 위협 완화",[g],factor);
   if(b.objectDesign)scale("공략 실패 / 폭발 보조 강화",["blast"],.8,true);
  }
  if(idle){
   // Timeout is not a survival success. Identify the actors actually still alive.
   if(reasons.includes("IDLE_TIMEOUT")&&q.idle.remainingEnemies?.length){
    const survivors=q.idle.remainingEnemies,large=survivors.filter(x=>x.type==="tank"||x.type==="boss");
    if(b.formation&&survivors.some(x=>x.phase&&x.phase!=="released"))push("시간초과 잔존 편대 / 대기·복귀 단계 단축 후 추격 전환","release-stalled-formation",(d,c)=>{
     const f=d.timeline.profiles.formation;const next={holdTicks:Math.min(12,f.holdTicks??60),cycles:1,diveTarget:"player",maxDiveY:Math.max(550,f.maxDiveY??430),returnSpeed:Math.max(300,f.returnSpeed??210),rejoinTicks:Math.min(8,f.rejoinTicks??18),legTimeoutTicks:Math.min(240,f.legTimeoutTicks??420)};
     for(const [k,v] of Object.entries(next))if(f[k]!==v){c.push({field:"formation."+k,from:f[k],to:v});f[k]=v;}
    });
    if(!b.bossDesign&&large.some(x=>x.type==="tank")&&q.idle.hp>q.best.maxHp*.15)push("대형 적 사각지대 / 예고 후 조준하는 상단 순찰 패턴으로 교체","rebuild-terminal-pattern",(d,c)=>{
     const p=d.timeline.profiles;const before=p.bossDesign??null;
     p.bossDesign={type:"tank",tankHP:5,soloEnabled:false,phases:[{hpPercent:100,motion:"curve",centerY:145,amplitudeX:110,amplitudeY:25,periodTicks:210,speed:140,freezeWarning:true,pauseTicks:15,attacks:[{pattern:"aimed",aim:"track",windup:40,cooldown:45,speed:180,life:4,damage:1.05,range:650},{pattern:"fan",aim:"track",count:3,spread:55,windup:45,cooldown:70,speed:145,life:4,damage:.7,range:650}]}]};
     c.push({field:"bossDesign",from:before,to:p.bossDesign});
    });
    if(large.length)push("시간초과 잔존 대형 적 / 고정 사각지대 축소 및 공격 재배치","expose-terminal-large",(d,c)=>{
     for(const w of d.draft.waves.filter(w=>w.screenPattern)){const from={motion:w.motion,amplitude:w.amplitude,period:w.period,cooldown:w.cooldown,bulletSpread:w.bulletSpread};Object.assign(w,{motion:"zigzag",amplitude:Math.min(95,Math.max(75,w.amplitude??40)),period:3,cooldown:Math.max(1.3,(w.cooldown??2.5)*.8),bulletSpread:Math.max(60,w.bulletSpread??45)});c.push({field:"large.coverage",from,to:{motion:w.motion,amplitude:w.amplitude,period:w.period,cooldown:w.cooldown,bulletSpread:w.bulletSpread}});}
    });
   }
   if(reasons.includes("IDLE_TIMEOUT")&&q.idle.remainingEnemies?.some(x=>x.type!=="tank"&&x.type!=="boss"))push("잔존 일반 적이 도달하지 못함 / 추격 기동 수정","repair-idle-pursuit",(d,c)=>{
    const p=d.timeline.profiles,old=clone(p.movement??{});p.movement={...old,type:"all",speedFactor:Math.min(2,Math.max(1.25,(old.speedFactor??1)*1.18)),acceleration:Math.max(420,old.acceleration??0),turnRate:Math.max(720,old.turnRate??0)};
    c.push({field:"movement",from:old,to:p.movement});
   });
   if(reasons.includes("IDLE_TIMEOUT")&&q.idle.remainingEnemies?.some(x=>x.type==="tank")&&!b.bossDesign)push("대형 적 조준 사각지대 / 예고 후 추적 조준, 회피 가능","terminal-aimed-pressure",(d,c)=>{
    for(const w of d.draft.waves.filter(w=>w.screenPattern)){const old=clone(w);Object.assign(w,{attack:"aimed",aimMode:"track",motion:"zigzag",amplitude:Math.max(65,w.amplitude??0),period:3,cooldown:Math.max(1.25,(w.cooldown??2.5)*.7),bulletSpeed:Math.max(145,w.bulletSpeed??100),damageFactor:Math.min(1.8,Math.max(1.1,(w.damageFactor??.7)*1.4))});if(JSON.stringify(w)!==JSON.stringify(old))c.push({field:"terminal.attack",from:old,to:w});}
   });
   if(b.formation)push("무조작 생존 / 편대가 플레이어 위치까지 접근","aim-formation",(d,c)=>{const f=d.timeline.profiles.formation;for(const [k,v] of Object.entries({diveTarget:"player",maxDiveY:Math.min(570,Math.max(475,(f.maxDiveY??430)+45)),legTimeoutTicks:Math.max(180,(f.legTimeoutTicks??420)-60)})){if(f[k]!==v){c.push({field:"formation."+k,from:f[k],to:v});f[k]=v;}}});
   if(reasons.includes("IDLE_TIMEOUT"))push("무조작 시간 초과 / 마지막 대형 적 이동 범위 확대","large-motion",(d,c)=>{const large=d.draft.waves.filter(x=>x.screenPattern);if(!large.length)return;for(const w of large){const from={motion:w.motion,amplitude:w.amplitude,period:w.period};w.motion="zigzag";w.amplitude=Math.min(95,(w.amplitude??35)+18);w.period=3;c.push({field:"large.motion",from,to:{motion:w.motion,amplitude:w.amplitude,period:w.period}});} });
   for(const g of ["formation","chase","large","turret","barrage"])scale("무조작 생존 / 추적·압박 강화",[g],hard?1.12:1.22);
  }
  if(weak){
   if(b.bossDesign?.type==="boss")push("보스 페이즈 관측 부족 / 체력 기준과 시간 기준을 함께 사용","boss-phase-coverage",(d,c)=>{const p=d.timeline.profiles.bossDesign;for(const [i,v] of p.phases.entries()){const old=clone(v);if(i){v.trigger="either";v.afterTicks=i===1?240:480;}v.minTicks=Math.min(v.minTicks??120,90);for(const a of v.attacks??[]){a.cooldown=Math.max(50,Math.round((a.cooldown??110)*.75));a.windup=Math.max(30,Math.min(a.windup??60,45));}if(JSON.stringify(v)!==JSON.stringify(old))c.push({field:"boss.phase."+i,from:old,to:v});}});
   if(b.barrage){scale("탄막 기믹 부족 / 발사 횟수 강화",["signature"],1.25);scale("탄막 기믹 부족 / 대기 단축",["barrageInverse"],1.15);}
   if(b.objectDesign)scale("폭발 유효 처치 부족 / 폭발 반경·피해 강화",["blast"],.8,true);
   if(b.formation)push("편대 기믹 부족 / 이탈 기회 확대","formation-cycle",(d,c)=>{const f=d.timeline.profiles.formation;for(const [k,v] of Object.entries({holdTicks:Math.max(0,(f.holdTicks??60)-12),attackIntervalTicks:Math.max(10,(f.attackIntervalTicks??30)-6),cycles:Math.min(5,(f.cycles??2)+1)}))if(f[k]!==v){c.push({field:"formation."+k,from:f[k],to:v});f[k]=v;}});
  }
  if(easy&&b.bossDesign?.type==="boss")push("보스 회피가 너무 쉬움 / 조준 탄막의 유효 압박 강화","boss-pressure",(d,c)=>{for(const [i,p] of d.timeline.profiles.bossDesign.phases.entries())for(const [j,a] of (p.attacks??[]).entries()){const old=clone(a);a.speed=Math.min(220,Math.max(125,(a.speed??95)*1.25));a.damage=round(Math.min(2,(a.damage??.45)*1.45));a.cooldown=Math.max(55,Math.round((a.cooldown??110)*.78));if(JSON.stringify(a)!==JSON.stringify(old))c.push({field:"boss.phase."+i+".attack."+j,from:old,to:a});}});
  if(easy){for(const g of ["chase","turret","large","formation","barrage"])scale("최고 잔여 체력 과다 / 압박 조정",[g],1.12);}
  if(!out.length||reasons.includes("SIMILAR"))push("동일 조건의 전투 흐름 차별화","rhythm",(d,c)=>{const ws=d.draft.waves.filter(x=>!x.screenPattern&&Array.isArray(x.entries)&&x.entries.length);const w=ws[iteration%Math.max(1,ws.length)];if(!w)return;const delta=(iteration%2?1:-1)*18;const before=w.entries.map(e=>e[0]);if(w.entries.some(e=>e[0]+delta<1||e[0]+delta>d.draft.duration*60))return;w.entries=w.entries.map(([t,x,y])=>[t+delta,x,y]);w.tick=w.entries[0][0];c.push({field:"wave.timing",from:before,to:w.entries.map(e=>e[0])});});
  // A stalled idle route needs a spatial/behavioral fix before further damage reductions.
  if(reasons.includes("IDLE_TIMEOUT"))out.sort((a,b)=>Number(!["rebuild-terminal-pattern","release-stalled-formation","expose-terminal-large","formation-pursuit","aim-formation","terminal-aimed-pressure","repair-idle-pursuit","large-motion"].includes(a.action))-Number(!["rebuild-terminal-pattern","release-stalled-formation","expose-terminal-large","formation-pursuit","aim-formation","large-motion"].includes(b.action)));
  return out;
 }
 function measuredCause(e,flags){
  const active=(e.runs??[]).filter(r=>r.policy!=="idle"),bad=active.filter(r=>r.result!=="won"||r.hp/Math.max(1,r.maxHp??e.best.maxHp)<.25),rows=bad.length?bad:active,amounts={},blocks={};
  // Prioritize the near-clear routes that can actually meet the missing clear gate.
  const routeWeight=r=>{const progress=Math.min(1,(r.kills??0)/Math.max(1,r.scheduled??1));return r.result==="won"?2.5:0.4+1.6*progress;};
  for(const r of rows){for(const [k,v] of Object.entries(r.failureEvidence?.damageByCause??{})){const q=amounts[k]??={amount:0,weighted:0,count:0,tick:null,peak:0,routes:0};q.amount+=v.amount;q.weighted+=v.amount*routeWeight(r);q.count+=v.count;q.routes++;const peak=(v.examples??[]).slice().sort((a,b)=>(b.amount??0)-(a.amount??0))[0];if(peak&&(peak.amount??0)>=q.peak){q.peak=peak.amount??0;q.tick=peak.tick;}}for(const b of r.failureEvidence?.blocks??[]){const k=b.col+","+b.row+","+b.kind,q=blocks[k]??={...b,count:0};q.count+=b.count;}}
  const ranking=Object.entries(amounts).sort((a,b)=>b[1].weighted-a[1].weighted),first=ranking[0],block=Object.values(blocks).sort((a,b)=>b.count-a.count)[0]??null;return {category:first?.[0]??null,amount:first?.[1]?.amount??0,tick:first?.[1]?.tick??null,block,amounts,ranking:ranking.map(([category,v])=>({category,weighted:round(v.weighted),routes:v.routes}))};
 }
 function cause(e,flags){
  const idle=e.idle??{},best=e.best??{},survivors=idle.remainingEnemies??[],hits={};
  for(const r of (e.runs??[]).filter(r=>r.policy!=="idle"&&(r.result!=="won"||r.hp/Math.max(1,r.maxHp??best.maxHp)<.25)))for(const [k,v] of Object.entries(r.hitSources??{}))hits[k]=(hits[k]??0)+v;
  const source=Object.entries(hits).sort((a,b)=>b[1]-a[1])[0]?.[0]??null;
  const idleFlag=flags.find(f=>f.startsWith("IDLE_")),hard=flags.find(f=>f==="NO_CLEAR"||f==="FRAGILE_CLEAR");
  let kind="UNKNOWN",flag=flags[0],actions=[];
  if(idleFlag){flag=idleFlag;
   if(survivors.some(x=>x.phase&&x.phase!=="released")){kind="IDLE_FORMATION_STALL";actions=["release-stalled-formation","formation-pursuit","aim-formation"];}
   else if(survivors.some(x=>x.type==="tank"||x.type==="boss")){kind="IDLE_LARGE_REMAINS";actions=["terminal-aimed-pressure","rebuild-terminal-pattern","expose-terminal-large","large-motion"];}
   else if(survivors.length){kind="IDLE_PURSUIT_REMAINS";actions=["repair-idle-pursuit","scale:chase","scale:formation"];}
   else {kind="IDLE_PRESSURE";actions=["scale:chase","scale:large","scale:turret","scale:barrage"];}
  }else if(hard){flag=hard;kind="ACTIVE_"+(source??"UNATTRIBUTED");actions=source==="turret"?["scale:turret","stagger-turrets","split-threat-window","scale:turretHP"]:source==="large"?["scale:large","scale:barrage"]:["scale:chase","scale:formation","spread-pursuit-wave","scale:large"];if(e.winCount>=2&&idle.result==="lost")actions=["repair-fragile-0.65",...actions,"repair-fragile-0.48","repair-fragile-0.82"];}
  else if(flags.includes("WEAK_SIGNATURE")){flag="WEAK_SIGNATURE";kind="SIGNATURE";actions=["boss-phase-coverage","formation-cycle","scale:signature","scale:blast","scale:barrageInverse"];}
  else if(flags.includes("TOO_EASY")){flag="TOO_EASY";kind="TOO_EASY";actions=["boss-pressure","scale:chase","scale:large","scale:turret","scale:formation","scale:barrage"];}
  const measured=measuredCause(e,flags);if(hard&&!idleFlag&&measured.category){kind="MEASURED_"+measured.category;const direct=measured.category==="formation-contact"?["fix-formation-contact"]:measured.category==="formation-projectile"?["fix-formation-shot","formation-shot-damage","formation-shot-density","formation-shot-tempo","formation-shot-speed","formation-shot-overlap","scale:formation"]:measured.category.startsWith("contact-")?["fix-contact-wave"]:measured.category.startsWith("large-")?["scale:large"]:measured.category.startsWith("turret-")?["scale:turret","stagger-turrets"]:[];actions=[...(measured.block?.count>=30?["fix-obstacle-stall"]:[]),...direct];}
  return {kind,flag,source:measured.category??source,window:(best.damageWindows??[])[0]??null,survivors:survivors.slice(0,8),actions,measured};
 }
 function relevant(why,action){
  // A measured cause has an explicit allowlist. "meta" does not grant permission
  // to change unrelated parameters. Control/alternate candidates are hypotheses,
  // not causal repairs and have no parent.
  return !why?.kind.startsWith("MEASURED_")||why.actions.includes(action.replace(/^meta:/,""));
 }
 function pairedDamage(parent,child,category){
  if(!category)return null;
  const routes=(parent.runs??[]).filter(r=>r.policy!=="idle"&&(r.result!=="won"||r.hp/Math.max(1,r.maxHp??parent.best.maxHp)<.25));
  if(!routes.length)return null;let before=0,after=0,n=0,shorterFailures=0;
  for(const a of routes){const b=(child.runs??[]).find(r=>r.policy===a.policy);if(!b||!a.failureEvidence?.damageByCause||!b.failureEvidence?.damageByCause)continue;before+=a.failureEvidence.damageByCause[category]?.amount??0;after+=b.failureEvidence.damageByCause[category]?.amount??0;n++;if(b.result!=="won"&&Number.isFinite(a.ticks)&&Number.isFinite(b.ticks)&&b.ticks<a.ticks*.9&&(b.kills??0)<=(a.kills??0))shorterFailures++;}
  return n?{before,after,routes:n,shorterFailures}:null;
 }
 function distance(e,flag,minWins){
  const b=e.best??{},i=e.idle??{};
  if(flag?.startsWith("IDLE_"))return i.result==="lost"&&i.hp===0?0:1+(i.hp??0)/Math.max(1,i.maxHp??b.maxHp);
  if(flag==="FRAGILE_CLEAR"||flag==="NO_CLEAR")return Math.max(0,minWins-(e.winCount??0))+Math.max(0,.25-b.hp/Math.max(1,b.maxHp))+(e.winCount?0:1-(b.kills??0)/Math.max(1,b.scheduled??1));
  if(flag==="TOO_EASY")return Math.max(0,(e.easiest??1)-.85);
  if(flag==="WEAK_SIGNATURE")return e.featureOK?0:1;
  return e.diversityWarnings??0;
 }
 // Failure labels are not independent gates. NO_CLEAR -> FRAGILE_CLEAR is
 // improvement of the same gate, not the introduction of a new defect.
 const gateGroup=f=>f==="NO_CLEAR"||f==="FRAGILE_CLEAR"?"CLEAR":f.startsWith("IDLE_")?"IDLE":f;
 function gateVector(e,minWins){return {CLEAR:distance(e,"FRAGILE_CLEAR",minWins),IDLE:distance(e,"IDLE_TIMEOUT",minWins),TOO_EASY:distance(e,"TOO_EASY",minWins),WEAK_SIGNATURE:distance(e,"WEAK_SIGNATURE",minWins),SIMILAR:distance(e,"SIMILAR",minWins)};}
 function transition(parent,child,flags,nextFlags,minWins,prior){
  const before=gateVector(parent,minWins),after=gateVector(child,minWins),old=new Set(flags.map(gateGroup)),newFailures=nextFlags.filter(f=>!old.has(gateGroup(f))),changed=Object.keys(before).map(k=>({gate:k,before:before[k],after:after[k]})),regressions=changed.filter(x=>x.after>x.before+1e-6&&x.gate!=="TOO_EASY");
  const clearGain=before.CLEAR-after.CLEAR,idleGain=before.IDLE-after.IDLE,target=gateGroup(prior.flag),gain=before[target]-after[target];
  const sourceDamage=prior.kind.startsWith("MEASURED_")?pairedDamage(parent,child,prior.measured?.category):null;
  const sourceImproved=!!(sourceDamage&&sourceDamage.before>0&&sourceDamage.after<=sourceDamage.before*.9&&!sourceDamage.shorterFailures);
  // If an old gate becomes worse, do not promote the branch solely because
  // its intended source decreased. Keep it as a recorded trade-off.
  const improved=!newFailures.length&&!regressions.length&&(gain>1e-6||sourceImproved&&gain>=-1e-6||clearGain>1e-6||idleGain>1e-6);
  return {cause:prior.kind,before:distance(parent,prior.flag,minWins),after:distance(child,prior.flag,minWins),newFailures,sourceDamage,improved,gateChanges:changed,regressions,tradeoff:regressions.length>0};
 }
 // Merge only disjoint, already measured edits from the same baseline.
 // No averaging, no implicit overwrite: a conflicting edit is rejected.
 function combineDisjoint(base,left,right){
  const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  const conflict=Symbol("conflict");
  function merge(b,l,r){
   if(eq(l,b))return r;if(eq(r,b))return l;if(eq(l,r))return l;
   if(Array.isArray(b)&&Array.isArray(l)&&Array.isArray(r)&&b.length===l.length&&b.length===r.length){const v=b.map((x,i)=>merge(x,l[i],r[i]));return v.includes(conflict)?conflict:v;}
   if(b&&l&&r&&typeof b==="object"&&typeof l==="object"&&typeof r==="object"&&!Array.isArray(b)&&!Array.isArray(l)&&!Array.isArray(r)){const out={};for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){const v=merge(b[k],l[k],r[k]);if(v===conflict)return conflict;if(v!==undefined)out[k]=v;}return out;}
   return conflict;
  }
  const result=merge(base,left,right);return result===conflict||eq(result,left)||eq(result,right)?null:clone(result);
 }
 function refine({seed,seedFirst=false,evaluate,featureActive,neighborCheck=()=>0,alternate,budget=18,minWins=2,onAttempt=()=>{},memory=null}){
  if(!Number.isInteger(budget)||budget<1||budget>100)throw Error("adaptive budget 1..100");
  const queue=[],seen=new Set(),records=[],accepted=[],errors=[],failedRepairs=new Map(),repairTrials=new Map(),combinedParents=new Map();
  function identity(x){return JSON.stringify({draft:x.draft,timeline:x.timeline});}
  function enqueue(q){const id=identity(q.design);if(!seen.has(id)){seen.add(id);queue.push(q);}}
  const enqueueControl=()=>enqueue({design:seed,parent:null,reason:seedFirst?"새 설계 대조군 먼저 실측":"기존 실측 대조군",action:"control",changes:[]});
  if(seedFirst)enqueueControl();
  for(const d of memory?.seeds()??[])enqueue({design:d,parent:null,reason:"저장된 최선 경험에서 재개",action:"resume",changes:[]});
  if(!seedFirst)enqueueControl();
  const objective=e=>e.score-(e.diversityWarnings??0)*80000-(Math.max(0,minWins-e.winCount))*10000-(e.idle.result==="timeout"?10000*e.idle.hp/Math.max(1,e.idle.maxHp??e.best.maxHp):0);
  let iteration=0,alternates=0,fresh=0,reused=0,stalled=0,bestMetric=-Infinity;const triedFamilies=new Map();
  const family=a=>a.replace(/^meta:/,"").startsWith("scale:")?"scale":a.replace(/^meta:/,"");
  const structural=a=>/^(fix-|rebuild-|release-|expose-|formation-pursuit|terminal-aimed|repair-idle|boss-phase|boss-pressure|split-|spread-)/.test(a);
  const metric=(e,reasons)=>-reasons.length*10000+(e.winCount??0)*200+(e.idle.result==="lost"?500:500*(1-(e.idle.hp??0)/Math.max(1,e.best.maxHp)))+Math.min(100,100*e.best.hp/Math.max(1,e.best.maxHp))+Math.min(100,Math.max(0,.85-(e.easiest??.85))*100);
  while(fresh<budget&&iteration<budget+384){
   // Reserve independent layouts even when a single branch continually generates new proposals.
   if(alternate&&alternates<3&&fresh>0&&fresh%Math.max(4,Math.floor(budget/3))===0){
    try{const before=queue.length;enqueue({design:alternate(++alternates),parent:null,reason:"독립 배치 탐색 예약",action:"alternate",changes:[]});if(queue.length>before)queue.unshift(queue.pop());}catch(e){errors.push(String(e.message));}
   }
   if(!queue.length){if(!alternate||alternates>=3)break;try{const d=alternate(++alternates);enqueue({design:d,parent:null,reason:"수치 탐색 소진 / 대체 배치 검증",action:"alternate",changes:[]});}catch(e){errors.push(String(e.message));continue;}if(!queue.length)continue;}
   // Enforce the same causal permission at dispatch, including old queued
   // siblings, stall recovery and learned variants. Never label an unrelated
   // parameter sweep as a repair of an observed source.
   let node=queue.shift();const parentNode=accepted.find(x=>x.id===node.parent),why=parentNode?.record.diagnosis;
   if(node.components?(!node.components.every(action=>relevant(why,action))):!relevant(why,node.action)){continue;}
   const trialKey=why?.kind+"|"+node.action.replace(/^meta:/,"");
   if(why?.kind.startsWith("MEASURED_")&&(failedRepairs.get(trialKey)??0)>=2)continue;
   if(why?.kind.startsWith("MEASURED_"))repairTrials.set(trialKey,(repairTrials.get(trialKey)??0)+1);
   const id=iteration++;let counted=false;
   try{
    const e=evaluate(node.design,node);if(e.knownFailure){reused++;counted=true;const r={id,parent:node.parent,reason:"동일 조건의 검증된 실패 재시도 방지",action:node.action,changes:node.changes,qualityReasons:e.knownFailure.flags,skipped:true,reusedEvaluation:true,freshAttempts:fresh};records.push(r);onAttempt(r);continue;}if(e.reusedEvaluation)reused++;else fresh++;counted=true;e.featureOK=featureActive(e.best.feature);e.diversityWarnings=neighborCheck(node.design,e);
    const reasons=diagnose(e,minWins),diagnosis=cause(e,reasons),parentTrial=accepted.find(x=>x.id===node.parent),prior=parentTrial?.record.diagnosis,repairOutcome=prior?.flag?{...transition(parentTrial.evaluation,e,parentTrial.record.qualityReasons,reasons,minWins,prior),action:node.action}:null;if(repairOutcome){if(!repairOutcome.improved){const k=prior.kind+"|"+node.action.replace(/^meta:/,"");failedRepairs.set(k,(failedRepairs.get(k)??0)+1);}console.log("LAB_CAUSE_RESULT "+JSON.stringify(repairOutcome));}const record={diagnosis,repairOutcome,components:node.components??null,id,parent:node.parent,reason:node.reason,action:node.action,changes:node.changes,best:e.best.result,bestHp:e.best.hp,idle:e.idle.result,idleHp:e.idle.hp,winCount:e.winCount,easiest:e.easiest,feature:e.featureOK,qualityReasons:reasons,score:objective(e),reusedEvaluation:!!e.reusedEvaluation,freshAttempts:fresh,diagnostic:{idleRemaining:e.idle.remainingEnemies??[],bestDamageWindows:e.best.damageWindows??[],lostRoutes:e.runs.filter(r=>r.policy!=="idle"&&r.result!=="won").length}};
    records.push(record);onAttempt(record);memory?.learn({node,record,evaluation:e,parent:records.find(r=>r.id===node.parent)});accepted.push({...node,evaluation:e,id,record});
    accepted.sort((a,b)=>objective(b.evaluation)-objective(a.evaluation)||a.id-b.id);
    if(!reasons.length)return {winner:accepted.find(x=>x.id===id),history:records,errors,attempted:fresh,reused,visited:iteration,stop:"QUALITY_GATES_MET"};
    // A failed preferred control must still leave the learned frontier its first trial.
    if(seedFirst&&node.action==="control"&&queue[0]?.action==="resume")continue;
    // Promote actual gate progress, not tiny score improvements on an unchanged failure.
    if(!e.reusedEvaluation){const v=metric(e,reasons);if(v>bestMetric+15){bestMetric=v;stalled=0;}else stalled++;const fam=family(node.action);triedFamilies.set(fam,(triedFamilies.get(fam)??0)+1);}
    if(stalled>=4){
     const best=accepted.slice().sort((a,b)=>metric(b.evaluation,b.record.qualityReasons)-metric(a.evaluation,a.record.qualityReasons)||a.id-b.id)[0];
     const flags=best.record.qualityReasons,proposals=propose(best,flags,iteration).filter(x=>structural(x.action)&&relevant(best.record.diagnosis,x.action)).sort((a,b)=>(triedFamilies.get(family(a.action))??0)-(triedFamilies.get(family(b.action))??0)||(memory?.preference(flags,b.action)??0)-(memory?.preference(flags,a.action)??0));
     const urgent=[];for(const p of proposals){const id=identity(p.design),queued=queue.findIndex(x=>identity(x.design)===id);if(queued>=0)urgent.push(queue.splice(queued,1)[0]);else if(!seen.has(id)){seen.add(id);urgent.push({...p,parent:best.id});}}
     // Old parameter-only siblings cannot monopolize the remaining budget.
     if(urgent.length)queue.unshift(...urgent.slice(0,2));if(urgent.length>2)queue.push(...urgent.slice(2));
     else if(alternate&&alternates<3){try{const n=queue.length;enqueue({design:alternate(++alternates),parent:null,reason:"4회 정체 / 독립 배치 우선",action:"alternate",changes:[]});if(queue.length>n)queue.unshift(queue.pop());}catch(err){errors.push(String(err.message));}}
     console.log("LAB_STRATEGY_SWITCH "+JSON.stringify({after:fresh,flags,actions:urgent.slice(0,2).map(x=>x.action),families:Object.fromEntries(triedFamilies)}));stalled=0;
    }
    // Expand measured promising parents, retain unexplored siblings and backtrack if worse.
    if(accepted.slice(0,3).some(x=>x.id===id)){
      const baseProposals=propose({...node,evaluation:e},reasons,id),proposals=[...baseProposals,...(memory?.variants?.(reasons,node.design,baseProposals)??[])].map(x=>({...x,parent:id}));
      if(memory)proposals.sort((a,b)=>memory.preference(reasons,b.action)-memory.preference(reasons,a.action));
      if(reasons.includes("IDLE_TIMEOUT")||reasons.includes("WEAK_SIGNATURE"))proposals.sort((a,b)=>Number(structural(b.action))-Number(structural(a.action)));
      // FIFO: evaluate sibling interventions before recursively refining a single knob.
      for(const x of proposals){if(!relevant(diagnosis,x.action))continue;const n=queue.length;enqueue(x);if(queue.length>n&&["rebuild-terminal-pattern","rebuild-barrage-composition","terminal-aimed-pressure","boss-phase-coverage","boss-pressure"].includes(x.action)&&node.action!==x.action&&(!memory||memory.preference(reasons,x.action)>=0))queue.unshift(queue.pop());}
      if(!node.action.includes("repair-fragile-")&&reasons.includes("FRAGILE_CLEAR")&&e.winCount>=2&&e.idle.result==="lost"){
       const local=queue.filter(x=>x.parent===id&&x.action.startsWith("repair-fragile-"));
       if(local.length){const rest=queue.filter(x=>!local.includes(x));queue.splice(0,queue.length,...local,...rest);}
      }else if(memory){const ranked=queue.filter(x=>x.parent===id&&memory.preference(reasons,x.action)>.35).slice(0,2);if(ranked.length){const rest=queue.filter(x=>!ranked.includes(x));queue.splice(0,queue.length,...ranked,...rest);}
      }
    }
    // Direct repair of measured failure overrides the FIFO backlog.
    const target=repairOutcome&&!repairOutcome.improved?parentTrial:accepted.find(x=>x.id===id);
    if(target){const why=target.record.diagnosis,choices=propose(target,target.record.qualityReasons,iteration);
     const preferred=choices.filter(x=>why.actions.includes(x.action)&&(failedRepairs.get(why.kind+"|"+x.action)??0)<2).sort((a,b)=>(failedRepairs.get(why.kind+"|"+a.action)??0)-(failedRepairs.get(why.kind+"|"+b.action)??0)||(repairTrials.get(why.kind+"|"+a.action)??0)-(repairTrials.get(why.kind+"|"+b.action)??0)||(memory?.causalPreference?.(why,b.action)??0)-(memory?.causalPreference?.(why,a.action)??0)||why.actions.indexOf(a.action)-why.actions.indexOf(b.action));
     for(const candidate of preferred){const hash=identity(candidate.design),i=queue.findIndex(x=>identity(x.design)===hash);if(i>=0)queue.splice(i,1);else if(seen.has(hash))continue;else seen.add(hash);
      queue.unshift({...candidate,parent:target.id,reason:"직전 실패 원인 직접 수정: "+why.kind+" / "+candidate.reason});
      console.log("LAB_CAUSE_REPAIR "+JSON.stringify({parent:target.id,cause:why.kind,action:candidate.action,source:why.source,window:why.window}));break;
     }
    }
    // Compare two proven partial repairs against the identical parent. A
    // combined candidate must itself pass the full unchanged evaluation.
    if(parentTrial&&prior?.kind.startsWith("MEASURED_")&&repairOutcome?.improved&&!node.components&&(combinedParents.get(parentTrial.id)??0)<2){
     const sibling=accepted.filter(x=>x.id!==id&&x.parent===parentTrial.id&&x.record.repairOutcome?.improved&&!x.components&&x.action!==node.action&&relevant(prior,x.action)).sort((x,y)=>objective(y.evaluation)-objective(x.evaluation)||x.id-y.id).find(x=>combineDisjoint(parentTrial.design,x.design,node.design));
     if(sibling){const design=combineDisjoint(parentTrial.design,sibling.design,node.design),hash=identity(design);if(!seen.has(hash)){seen.add(hash);combinedParents.set(parentTrial.id,(combinedParents.get(parentTrial.id)??0)+1);const components=[sibling.action,node.action];queue.unshift({design,parent:parentTrial.id,components,action:"combine:"+components.join("+"),reason:"동일 기준에서 검증된 독립 개선안 조합",changes:[...sibling.changes,...node.changes]});console.log("LAB_CAUSE_COMBINE "+JSON.stringify({parent:parentTrial.id,components}));}}
    }
   }catch(e){if(!counted)fresh++;const r={id,parent:node.parent,reason:node.reason,action:node.action,changes:node.changes,freshAttempts:fresh,error:String(e.message)};records.push(r);onAttempt(r);}
  }
  if(!accepted.length)throw Error("adaptive search: no valid candidate "+JSON.stringify(records));
  return {winner:accepted[0],history:records,errors,attempted:fresh,reused,visited:iteration,stop:"BUDGET_OR_SEARCH_EXHAUSTED"};
 }
 return {diagnose,propose,refine,cause,distance,measuredCause,relevant,pairedDamage,transition,combineDisjoint};
}
module.exports=adaptiveFactory();
