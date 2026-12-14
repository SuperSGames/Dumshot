"use strict";
// Plan the whole connected region before generating any encounter.
const first=[
["첫 진입","mixed","asphalt","intercept","기본 이동·자동 사격과 대형 탄막 소개"],
["측면 포위","pincer","dirt","depth-shift","좌우 위협을 보면서 전후로 이동"],
["후방 습격","rear","grass","diagonal","후방 추격군을 피하며 공간 확보"],
["교차 도로","crossfire","asphalt","three-lane","포탑과 추격군 사이의 안전한 통로"],
["갈림길 매복","ambush","brick","intercept","방향이 바뀌는 증원 대응"],
["좁은 골목","corridor","stone","depth-shift","엄폐물 사이 거리 조절"],
["무기 보급로","gauntlet","asphalt","three-lane","연속 추격 압박과 무기 성장 체감"],
["양쪽 협공","pincer","grass","diagonal","서로 다른 방향의 증원 대응"],
["후퇴 유도","rear","dirt","depth-shift","후방과 측면 위협 분리"],
["교차 사격장","crossfire","brick","intercept","탄막 사이의 이동 타이밍"],
["매복 지대","ambush","stone","diagonal","압박과 해소 반복"],
["장애물 돌파","corridor","brick","three-lane","엄폐와 우회 동선 선택"],
["연속 증원","gauntlet","dirt","intercept","다음 웨이브 대비와 위치 전환"],
["복합 방어선","mixed","asphalt","depth-shift","포탑·대형·잡몹 동시 대응"],
["우회로","corridor","grass","diagonal","상대적으로 짧은 휴식성 전투"],
["후방 봉쇄","rear","stone","three-lane","뒤쪽 접근과 대형 탄막의 교차"],
["측면 돌파","pincer","brick","intercept","분산 포위의 빈틈 선택"],
["다중 화력","crossfire","dirt","depth-shift","탄막과 잡몹의 교대 압박"],
["빠른 증원","gauntlet","grass","diagonal","추격군 속도와 이동 타이밍 대응"],
["강화 매복","ambush","asphalt","three-lane","위험 방향의 지속적 전환"],
["외곽 방어선","crossfire","stone","diagonal","강한 전방 화력과 측면 추격"],
["집중 포위","pincer","dirt","three-lane","넓은 포위에서 탈출과 재진입"],
["최종 난전","mixed","brick","depth-shift","누적된 복합 전투 숙련 검증"],
["지역 보스","boss","stone","intercept","갤러그식 보스와 추격 증원·엄폐를 함께 공략"]];
const profiles={
mixed:{density:1.4,spacing:12,arenaAt:.58,cover:4,fireTempo:1.12,waveIntensity:1.05},
pincer:{density:1.35,spacing:14,arenaAt:.56,cover:4,fireTempo:1.2,waveIntensity:1.1},
rear:{density:1.35,spacing:16,arenaAt:.54,cover:3.5,fireTempo:1.18,waveIntensity:1.05},
crossfire:{density:1.22,spacing:14,arenaAt:.56,cover:4.5,fireTempo:1.05,waveIntensity:1.1},
ambush:{density:1.35,spacing:16,arenaAt:.52,cover:4,fireTempo:1.18,waveIntensity:1.15},
corridor:{density:1.24,spacing:16,arenaAt:.60,cover:4.5,fireTempo:1.24,waveIntensity:1},
gauntlet:{density:1.4,spacing:12,arenaAt:.58,cover:3.5,fireTempo:1.15,waveIntensity:1.2},
boss:{density:1.3,spacing:14,arenaAt:.58,cover:4.5,fireTempo:1.15,waveIntensity:1.05}};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function designRegion(plan,region,mapSeed,policy){
 if(!plan.length)throw Error("empty region plan");
 const order=plan.slice().sort((a,b)=>+a.displayId.split("-").at(-1)-+b.displayId.split("-").at(-1)),start=order[0].id,ids=new Set(plan.map(p=>p.id)),distance=new Map([[start,0]]),queue=[start],byId=new Map(plan.map(p=>[p.id,p]));
 for(let i=0;i<queue.length;i++){const id=queue[i];for(const v of byId.get(id).links??[])if(ids.has(v)&&!distance.has(v)){distance.set(v,distance.get(id)+1);queue.push(v);}}
 const entries=order.map((p,i)=>{
 const boss=!!p.boss,progress=i/Math.max(1,order.length-1),graphDepth=distance.get(p.id)??i;
 const role=boss?"checkpoint":i===0?"intro":graphDepth<=1?"branch":p.tier>=3?"elite":(p.links?.length??0)<=2?"detour":progress<.4?"learning":progress<.75?"development":"challenge";
 const v=boss?first[23]:region===1&&i<23?first[i]:first[1+((i-1+region*3)%22+22)%22];
 const [title,pattern,terrain,routeStyle,intent]=v;
 const tuning={...profiles[pattern]};if(role==="elite"){tuning.waveIntensity=clamp(tuning.waveIntensity+.12,.8,1.45);tuning.cover=clamp(tuning.cover+.25,3,5);}if(region>1)tuning.waveIntensity=clamp(tuning.waveIntensity+(region-1)*.025,.8,1.45);
 if(region===1&&role==="intro"){
  Object.assign(tuning,{density:1.2,spacing:18,pressure:.92,windup:1.15,waveIntensity:.95});
 }
 const target=p.curveTarget??100,difficulty=clamp(Math.round(3+(region-1)*.6+(target-(p.curveBand?.min??100))/25),3,10);
 const settings={displayId:p.displayId,seed:(mapSeed+i*7919)%2147483648,duration:p.duration,difficulty,regionBoss:boss,pattern,terrain,routeStyle,attempt:0,turretCount:boss?3:role==="elite"?4:3,tuning,progression:{mapSeed,shopSeed:42,purchases:[],policy}};
 return {id:p.id,displayId:p.displayId,title,role,intent,graphDepth,links:p.links??[],target,settings};
 });
 if(new Set(entries.map(e=>e.id)).size!==plan.length||entries.filter(e=>e.role==="checkpoint").length!==plan.filter(p=>p.boss).length)throw Error("invalid region design");
 return {revision:522,region,mapSeed,entry:start,concept:region===1?"폐허 외곽: 이동·포위·엄폐·탄막을 단계적으로 결합":"지역 "+region+" : 성장과 복합 전투",mixTarget:{pursuit:70,galaga:30},entries};
}
module.exports={designRegion};
