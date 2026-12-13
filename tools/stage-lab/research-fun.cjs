"use strict";
function funFactory(){
 const num=(label,min,max,step,value,integer=false)=>({label,min,max,step,value,integer});
 const fields={windowTicks:num("분석 구간 틱",30,300,15,120,true),nearRadius:num("근접 적 감지 반경 px",40,200,5,120),bulletRadius:num("근접 적탄 감지 반경 px",15,120,5,45),pressureEnemies:num("압박 근접 적 수",1,20,1,4,true),pressureBullets:num("압박 근접 적탄 수",1,16,1,2,true),pressureSectors:num("압박 접근 방향 수",1,8,1,3,true),reliefTicks:num("해소 유지 틱",15,180,5,45,true),burstCount:num("대량 처치 기준 (1초)",2,20,1,4,true),dryTicks:num("처치 없는 구간 경고 틱",60,1200,30,300,true),emptyTicks:num("빈 전투 구간 경고 틱",30,600,15,120,true),earlyTicks:num("초반 분석 길이 틱",60,900,30,300,true),moveSpeed:num("움직이는 것으로 보는 속도 px/s",1,100,1,15),lowMoveTicks:num("정체 구간 기준 틱",30,600,15,120,true),lowHPPercent:num("위기 체력 %",5,80,5,30),clusterGap:num("몰이 표본 이웃 거리 px",15,80,5,35)};
 const round=x=>Math.round(x*100)/100,sec=t=>t==null?null:round(t/60),fail=(v,m)=>{if(!v)throw Error(m)};
 function validate(raw={}){fail(raw&&typeof raw==="object"&&!Array.isArray(raw)&&Object.keys(raw).every(k=>Object.hasOwn(fields,k)),"unknown fun analysis field");const p={};for(const [k,f] of Object.entries(fields)){const v=raw[k]??f.value;fail(typeof v==="number"&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&(!f.integer||Number.isInteger(v)),"invalid fun "+k);p[k]=v;}return p;}
 function catalog(){return {fields,presets:{"균형":validate({}),"초반 진입":validate({windowTicks:60,earlyTicks:600,emptyTicks:90,dryTicks:180}),"몰이·대량 처치":validate({nearRadius:150,pressureEnemies:6,burstCount:5,clusterGap:42}),"회피 부담":validate({bulletRadius:60,pressureBullets:1,pressureSectors:2,reliefTicks:60})}};}
 function hooks(p0,inner=null){
  const p=validate(p0);let prev,bin,streak,peak,killQueue=[],rolling=0,burst=false,pressureEpisode=null,free=0,early=null;
  const fresh=(tick)=>({startTick:tick,endTick:tick,ticks:0,kills:0,coins:0,damage:0,nearEnemySum:0,nearBulletSum:0,sectorSum:0,pressureTicks:0,emptyTicks:0,movingTicks:0,lowHPTicks:0,travel:0,clusterSamples:0,clustered:0,samples:0,warningEvents:0,launchEvents:0});
  function flush(g){if(!bin)return;const n=bin.ticks;g.labFunMetrics.windows.push({...bin,nearEnemies:round(bin.nearEnemySum/n),nearBullets:round(bin.nearBulletSum/n),sectors:round(bin.sectorSum/n),pressureFraction:round(bin.pressureTicks/n),travel:round(bin.travel),damage:round(bin.damage),clusterFraction:bin.clusterSamples?round(bin.clustered/bin.clusterSamples):null,hp:round(g.hp)});bin=null;}
  function mark(m,name,active,tick,threshold){let a=streak[name];if(active){if(!a)a=streak[name]={startTick:tick,ticks:0};a.ticks++;peak[name]=Math.max(peak[name]??0,a.ticks);}else if(a){if(a.ticks>=threshold)m.episodes.push({kind:name,startTick:a.startTick,endTick:tick-1,ticks:a.ticks});streak[name]=null;}}
  return {captureFrames:true,events:inner?.events??[],prepareState(s){return inner?.prepareState?inner.prepareState(s):s;},start(g){inner?.start?.(g);prev={x:g.x,y:g.y,hp:g.hp,kills:g.kills,coins:g.earned??0,fired:g.hands.reduce((s,w)=>s+(w.fired??0),0),trace:0,heading:null};streak={};peak={};bin=null;killQueue=[];rolling=0;burst=false;pressureEpisode=null;free=0;early=null;g.labFunMetrics={profile:p,ticks:0,firstKillTick:null,firstCoinTick:null,firstDamageTick:null,pressureTicks:0,reliefCount:0,relief:[],bursts:[],peakRollingKills:0,emptyTicks:0,movingTicks:0,lowHPTicks:0,nearBulletTicks:0,nearEnemyTicks:0,surroundedTicks:0,reversals:0,travel:0,damage:0,early:null,episodes:[],windows:[],coins:0,kills:0,fireVolleys:0,clusterSamples:0,clustered:0,warningEvents:0,launchEvents:0};},before(g){inner?.before?.(g);},after(g){
   inner?.after?.(g);const m=g.labFunMetrics,t=g.tick;if(!bin)bin=fresh(t);bin.endTick=t;bin.ticks++;m.ticks++;
   const dx=g.x-prev.x,dy=g.y-prev.y,travel=Math.hypot(dx,dy),moving=travel*60>=p.moveSpeed,k=Math.max(0,g.kills-prev.kills),coins=Math.max(0,(g.earned??0)-prev.coins),damage=Math.max(0,prev.hp-g.hp);
   let near=0,nearB=0,mask=0,visible=0,large=0;
   const ordinary=[];for(const e of g.enemies){if(e.hp<=0||e.x<0||e.x>414||e.y<0||e.y>680)continue;visible++;if(e.type==="tank"||e.type==="boss"||e.behavior?.screenPattern){large++;continue;}ordinary.push(e);const x=e.x-g.x,y=e.y-g.y;if(x*x+y*y<=p.nearRadius*p.nearRadius){near++;mask|=1<<(Math.floor((Math.atan2(y,x)+Math.PI)*4/Math.PI)%8);}}
   for(const b of g.hostile){if(b.ended||b.life<=0)continue;const x=b.x-g.x,y=b.y-g.y,r=p.bulletRadius+(b.radius??2);if(x*x+y*y<=r*r)nearB++;}
   let sectors=0;for(let i=0;i<8;i++)sectors+=(mask>>i)&1;
   const visibleTurrets=g.turrets.some(t=>{if(t.hp<=0)return false;const y=680+t.row*82.8+(g.distance??0)+41.4;return y>=0&&y<=680&&g.tick>=t.startTick&&g.tick<=t.endTick;});
   const empty=visible===0&&!visibleTurrets&&!g.hostile.some(b=>!b.ended&&b.life>0),pressure=near>=p.pressureEnemies||nearB>=p.pressureBullets||sectors>=p.pressureSectors,lowHP=g.hp/Math.max(1,g.maxHp)*100<=p.lowHPPercent;
   if(k&&m.firstKillTick==null)m.firstKillTick=t;if(coins&&m.firstCoinTick==null)m.firstCoinTick=t;if(damage&&m.firstDamageTick==null)m.firstDamageTick=t;
   if(k){killQueue.push([t,k]);rolling+=k;}while(killQueue.length&&killQueue[0][0]<=t-60)rolling-=killQueue.shift()[1];m.peakRollingKills=Math.max(m.peakRollingKills,rolling);
   if(rolling>=p.burstCount&&!burst){m.bursts.push({startTick:t,peak:rolling,endTick:t});burst=true;}if(burst){const e=m.bursts.at(-1);if(rolling<p.burstCount)burst=false;else{e.peak=Math.max(e.peak,rolling);e.endTick=t;}}
   if(pressure){if(!pressureEpisode)pressureEpisode={startTick:t,pressureTicks:0,peakNear:0,peakBullets:0,kills:0,damage:0};pressureEpisode.pressureTicks++;pressureEpisode.peakNear=Math.max(pressureEpisode.peakNear,near);pressureEpisode.peakBullets=Math.max(pressureEpisode.peakBullets,nearB);free=0;}else if(pressureEpisode)free++;
   if(pressureEpisode){pressureEpisode.kills+=k;pressureEpisode.damage+=damage;if(free>=p.reliefTicks){m.relief.push({...pressureEpisode,damage:round(pressureEpisode.damage),endTick:t-free,reliefTick:t});m.reliefCount++;pressureEpisode=null;free=0;}}
   if(moving){const h=Math.atan2(dy,dx);if(prev.heading!=null&&Math.cos(h-prev.heading)<-.5)m.reversals++;prev.heading=h;}else prev.heading=null;
   // Cluster metric uses visible ordinary enemy centers once every six ticks, not path feasibility.
   if(t%6===0){let clustered=0;for(let i=0;i<ordinary.length;i++){const a=ordinary[i];if(ordinary.some((b,j)=>j!==i&&(a.x-b.x)**2+(a.y-b.y)**2<=p.clusterGap**2))clustered++;}m.clusterSamples+=ordinary.length;m.clustered+=clustered;bin.clusterSamples+=ordinary.length;bin.clustered+=clustered;bin.samples++;}
   for(;prev.trace<g.trace.length;prev.trace++){const e=g.trace[prev.trace];if(e.event==="warning"||e.event==="dash-warning"){m.warningEvents++;bin.warningEvents++;}if(e.event==="launch"){m.launchEvents++;bin.launchEvents++;}}
   mark(m,"no-kill",!k,t,p.dryTicks);mark(m,"empty",empty,t,p.emptyTicks);mark(m,"low-motion",!moving&&pressure,t,p.lowMoveTicks);mark(m,"pressure",pressure,t,1);mark(m,"low-hp",lowHP,t,1);
   for(const x of [m,bin]){x.kills+=k;x.coins+=coins;x.damage+=damage;x.travel+=travel;x.pressureTicks+=+pressure;x.emptyTicks+=+empty;x.movingTicks+=+moving;x.lowHPTicks+=+lowHP;}
   m.nearBulletTicks+=+(nearB>0);m.nearEnemyTicks+=+(near>0);m.surroundedTicks+=+(sectors>=p.pressureSectors);
   bin.nearEnemySum+=near;bin.nearBulletSum+=nearB;bin.sectorSum+=sectors;
   const fired=g.hands.reduce((s,w)=>s+(w.fired??0),0);m.fireVolleys+=Math.max(0,fired-prev.fired);
   if(t<=p.earlyTicks)early={ticks:t,kills:m.kills,coins:m.coins,hp:round(g.hp),damage:round(m.damage),peakRollingKills:m.peakRollingKills,fireVolleys:m.fireVolleys};
   prev.x=g.x;prev.y=g.y;prev.hp=g.hp;prev.kills=g.kills;prev.coins=g.earned??0;prev.fired=fired;
   if(bin.ticks>=p.windowTicks)flush(g);
  },finish(g){
   inner?.finish?.(g);const m=g.labFunMetrics;flush(g);
   for(const [name,a] of Object.entries(streak)){if(!a)continue;const limit=name==="empty"?p.emptyTicks:name==="no-kill"?p.dryTicks:name==="low-motion"?p.lowMoveTicks:1;if(a.ticks>=limit)m.episodes.push({kind:name,startTick:a.startTick,endTick:g.tick,ticks:a.ticks});}
   m.episodes.sort((a,b)=>a.startTick-b.startTick||a.kind.localeCompare(b.kind));m.unresolvedPressure=pressureEpisode?{...pressureEpisode,damage:round(pressureEpisode.damage),endTick:g.tick}:null;m.early=early;m.longest=peak;m.travel=round(m.travel);m.damage=round(m.damage);m.clusterFraction=m.clusterSamples?round(m.clustered/m.clusterSamples):null;m.firstKillSeconds=sec(m.firstKillTick);m.firstCoinSeconds=sec(m.firstCoinTick);m.firstDamageSeconds=sec(m.firstDamageTick);m.scope="측정 및 설정 기반 재미 대리지표. 근접 위협·몰이·회피 부담은 관측 표본이며 안전 공간, 인간 재미, 실제 회피 원인, 정식 인증을 증명하지 않음.";
  }};
 }
 return {validate,catalog,hooks};
}
module.exports=funFactory();
