"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function designFactory(C,simulate){
 const cp=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function similarity(a,b){
  function features(d,mirror){const maps=[new Map(),new Map(),new Map(),new Map()];const add=(i,k)=>maps[i].set(k,(maps[i].get(k)||0)+1),x=v=>mirror?414-v:v,angle=v=>Math.round(((mirror?180-v:v)+720)%360/30)%12;
   for(const [t,k,px,y,z] of d.spawns)add(0,[Math.round(t/60),k,Math.round(x(px)/82.8),Math.round(y/82.8),z?.motion??"chase",z?.attack??"native"].join(":"));
   for(const [c,r,w,h] of d.obstacles)add(1,[mirror?5-c-w:c,r,w,h].join(":"));
   for(const t of d.turrets??[])add(2,[mirror?5-t.col:t.col,t.row,t.kind,t.fire,angle(t.angle),Math.round(t.startTick/60)].join(":"));
   for(const [t,px,y] of d.route.slice(1))add(3,[Math.round(t/60),Math.round(x(px)/82.8),Math.round(y/82.8)].join(":"));return maps;}
  const compare=(x,y)=>{const keys=new Set([...x.keys(),...y.keys()]);let n=0,m=0;for(const k of keys){n+=Math.min(x.get(k)||0,y.get(k)||0);m+=Math.max(x.get(k)||0,y.get(k)||0);}return m?n/m:null;};
  const x=features(a,false),rows=[false,true].map(mirror=>{const y=features(b,mirror),parts=x.map((z,i)=>compare(z,y[i])),weights=[.45,.15,.2,.2];let sum=0,w=0;for(let i=0;i<4;i++)if(parts[i]!==null){sum+=parts[i]*weights[i];w+=weights[i];}return {mirror,score:w?sum/w:0,parts};});return rows.sort((a,b)=>b.score-a.score)[0];
 }
 function corridor(d,compile,state,minimum,budget=96){
  if(!Number.isInteger(budget)||budget<16||budget>160||!d.turrets.length)throw Error("corridor requires 1+ turrets and budget 16..160");const fixed=JSON.stringify([d.route,d.answerPlan]),seen=new Set(),history=[];let n=0;
  function trial(x,change){if(n>=budget)return null;const k=JSON.stringify(x.turrets);if(seen.has(k))return null;seen.add(k);n++;try{if(JSON.stringify([x.route,x.answerPlan])!==fixed)throw Error("route changed");const b=compile(x);if(b.unsupported.length)throw Error("unsupported");const def=b.definition,g=simulate(C,x.id,def,def.route,state),m=simulate(C,x.id,def,def.route,minimum),idle=simulate(C,x.id,def,[[0,207,460]],state),hits=g.threats.hit+m.threats.hit+(g.threats.zoneHits||0)+(m.threats.zoneHits||0),clearance=Math.min(g.threats.minClearance??999,m.threats.minClearance??999),margin=x.criteria.minClearance??8,contrast=!x.criteria.requireProjectileContrast||idle.threats.hit>0||idle.threats.zoneHits>0;
   const good=g.won&&m.won&&!idle.won&&hits===0&&clearance>=margin&&contrast&&(g.threats.launched>0);
   const row={change,good,answer:g.won,minimum:m.won,idle:idle.won,hits,primaryHits:g.threats.hit+(g.threats.zoneHits||0),minimumHits:m.threats.hit+(m.threats.zoneHits||0),clearance,contrast,shots:g.threats.launched,zoneAttacks:g.threats.zoneAttacks||0,hp:Math.min(g.minHpPercent,m.minHpPercent),score:[+good,+(g.won&&m.won),+!idle.won,-hits,+contrast,Math.min(100,clearance),Math.min(g.minHpPercent,m.minHpPercent)]};history.push(row);return {draft:x,row};}catch(err){history.push({change,error:err.message});return null;}}
  const cmp=(a,b)=>{for(let i=0;i<a.row.score.length;i++)if(a.row.score[i]!==b.row.score[i])return b.row.score[i]-a.row.score[i];return 0;};
  const original=trial(cp(d),"original");if(!original)throw Error("invalid initial geometry");let beam=[original],best=original;
  for(let round=0;round<3&&n<budget;round++){
   const pool=[...beam];for(const base of beam){for(let i=0;i<d.turrets.length&&n<budget;i++){const t=base.draft.turrets[i];const variants=[...[-45,45,-90,90,-15,15].map(v=>({angle:(t.angle+v+360)%360})),...[-60,60,120].map(v=>({startTick:clamp((t.startTick??1)+v,1,(t.endTick??d.duration*60)-1)})),{windup:Math.min(5,t.windup+.35)},{cooldown:Math.min(10,t.cooldown+.4)},{spread:Math.max(0,t.spread-15)}];for(const change of variants){const x=cp(base.draft);Object.assign(x.turrets[i],change);const q=trial(x,{round,turret:i,change});if(q)pool.push(q);if(n>=budget)break;}}}
   pool.sort(cmp);beam=pool.slice(0,3);if(cmp(beam[0],best)<0)best=beam[0];if(best.row.good)break;
  }
  const draft=cp(best.draft);if(JSON.stringify(draft.turrets)!==JSON.stringify(d.turrets))draft.revision=d.revision+1;
  return {status:best.row.good?"SAFE_SAMPLE_CANDIDATE":"NO_SAFE_CANDIDATE",before:original.row,best:best.row,draft,examined:n,history,routePreserved:JSON.stringify([draft.route,draft.answerPlan])===fixed,scope:"bounded actual combat search with fixed authored route; further growth/precision/duplicate verification required"};
 }
 function reward(id,def,state,options={}){
  const target=options.target??{kind:"weapon",side:0,id:"pistol"},fraction=options.fraction??1,bonus=options.difficultyBonus??0;
  if(!["weapon","skill"].includes(target.kind)||!Number.isFinite(fraction)||fraction<0||fraction>2||!Number.isFinite(bonus)||bonus<0||bonus>1)throw Error("invalid reward target");
  const s=cp(state),before=s.coins,answer=simulate(C,id,def,def.route,s),idle=simulate(C,id,def,[[0,207,460]],s);if(!answer.won||idle.won)throw Error("reward requires valid authored clear and idle failure");
  const policy=s.labEconomy??C.economyPolicy,rr=def.economy;s.discount=rr.reward==="coin"?null:{kind:rr.reward,amount:rr.discount};
  let price;if(target.kind==="weapon"){if(![0,1].includes(target.side)||!C.weapons.some(w=>w.id===target.id)||(s.hands[target.side].owned[target.id]||0)>=policy.weaponLevelCap)throw Error("weapon invalid/maxed");price=C.weaponPrice(s,target.side,target.id);}else{if(!C.skills.some(w=>w.id===target.id)||(s.skills[target.id]||0)>=C.cap)throw Error("skill invalid/maxed");price=C.skillPrice(s,target.id);}
  const basic=Math.max(0,Math.ceil(price*fraction-before-answer.earned)),difficultyScore=Math.min(1,(1-answer.minHpPercent/100)*.5+Math.min(1,answer.threats.launched/80)*.25+Math.min(1,answer.movement/1500)*.25),recommended=Math.min(100000,basic+Math.round(price*bonus*difficultyScore));
  const rows=[];for(const clearCoins of [...new Set([0,basic,recommended,rr.clearCoins])].sort((a,b)=>a-b)){const coins=before+answer.earned+clearCoins,ss=cp(s);ss.coins=coins;let offered=true;C.offers(ss,()=>0);if(target.kind==="skill"){offered=ss.shop.offers.includes(target.id);}const purchased=target.kind==="weapon"?C.buyWeapon(ss,target.side,target.id):offered&&C.buySkill(ss,target.id);rows.push({clearCoins,coins,price,affordable:coins>=price,purchasedInSample:purchased,remaining: ss.coins,offered,coinsPerMinute:Math.round((answer.earned+clearCoins)*3600/answer.ticks*100)/100});}
  return {target,price,before,killCoins:answer.earned,difficultyScore,baseNeeded:basic,recommended,rows,scope:"target purchase budget, authored clear actual earnings, one deterministic skill-offer sample; bonus heuristic, not measured fun or global optimal economy"};
 }
 return {similarity,corridor,reward};
}
module.exports=designFactory(loadCore(),simulate);
