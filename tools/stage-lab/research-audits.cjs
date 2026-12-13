"use strict";
function auditFactory(C){
 const round=x=>Math.round(x*100)/100,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function check(p,d){if(!p||!Number.isInteger(p.atTick)||p.atTick<0||p.atTick>(d.duration+45)*60||![30,60,120].includes(p.horizon)||![0,9,15,21].includes(p.delay))throw Error("invalid safety probe options");}
 function probe(g,p){
  const labels=["정지","동","동남","남","남서","서","북서","북","북동"],rows=[],range=(g.stats?.speed??180)*p.horizon/60*1.2;
  for(let i=0;i<labels.length;i++){
   const f=C.forkBattle(g);f.trace=[];f.labNoFX=true;const a=(i-1)*Math.PI/4,x=i?clamp(g.x+Math.cos(a)*range,12,402):g.x,y=i?clamp(g.y+Math.sin(a)*range,12,668):g.y;let loss=0,blocked=false,ticks=0;
   const hit0=(f.threats.hit??0)+(f.threats.zoneHits??0);
   for(let t=0;t<p.horizon&&!f.result;t++){if(t>=p.delay){f.targetX=x;f.targetY=y;}const hp=f.hp;C.step(f,C.TICK);ticks++;loss+=Math.max(0,hp-f.hp);if(C.blocked(f,f.x,f.y)){blocked=true;break;}}
   const hits=(f.threats.hit??0)+(f.threats.zoneHits??0)-hit0;rows.push({direction:labels[i],target:[round(x),round(y)],end:[round(f.x),round(f.y)],ticks,hp:round(f.hp),loss:round(loss),hits,blocked,result:f.result??"ongoing",observedSafe:!blocked&&loss<1e-8&&!hits&&f.result!=="lost"&&(ticks===p.horizon||f.result==="won")});
  }
  return {atTick:g.tick,horizon:p.horizon,delay:p.delay,position:[g.x,g.y],rows,safeSamples:rows.filter(x=>x.observedSafe).length,scope:"실제 엔진의 현재 상태에서 9가지 방향 입력을 비교한 유한 표본; 전체 안전 영역/공략 가능성 보증 아님."};
 }
 function features(d){
  const sides={front:0,rear:0,left:0,right:0,inside:0},types={},motion={},attacks={},bins={},turretAttacks={};
  const inc=(o,k)=>o[k]=(o[k]??0)+1;
  for(const [tick,k,x,y,b] of d.spawns){inc(sides,x<0?"left":x>414?"right":y<0?"front":y>680?"rear":"inside");inc(types,k);inc(motion,b?.motion??"chase");inc(attacks,b?.attack??"native");inc(bins,Math.floor(tick/120));}
  for(const t of d.turrets??[])inc(turretAttacks,t.fire);
  const shape=JSON.stringify([Object.keys(types).sort(),Object.keys(motion).sort(),Object.keys(attacks).sort(),Object.keys(turretAttacks).sort(),Object.keys(sides).filter(k=>sides[k]>0).sort(),Math.round(d.spawns.length/10),Math.round(d.obstacles.length/5),Object.values(bins).map(n=>Math.ceil(n/3))]);
  return {sides,types,motion,attacks,turretAttacks,spawnBins:bins,spawns:d.spawns.length,obstacles:d.obstacles.length,turrets:d.turrets?.length??0,shape};
 }
 function summarize(rows){
  const compiled=rows.filter(x=>x.compiled),placed=compiled.filter(x=>x.placementPassed),played=placed.filter(x=>x.replay),distinct=(a,k)=>new Set(a.map(x=>k==="shape"?x.features.shape:x.signature)).size;
  return {total:rows.length,compiled:compiled.length,placementPassed:placed.length,replayed:played.length,won:played.filter(x=>x.replay.result==="won").length,compiledShapes:distinct(compiled,"shape"),placementShapes:distinct(placed,"shape"),replayedShapes:distinct(played,"shape"),compiledSignatures:distinct(compiled,"signature"),placementSignatures:distinct(placed,"signature"),scope:"비저장 후보 표본. 컴파일·출현 검사·선착순 실측 분포이며 정식 인증/사람 재미가 아님."};
 }
 return {check,probe,features,summarize};
}
module.exports={factory:auditFactory};
