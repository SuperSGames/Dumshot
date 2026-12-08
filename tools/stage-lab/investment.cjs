"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function investmentFactory(C,simulate){
 const cp=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),round=x=>Math.round(x*100)/100;
 function analyze(id,def,shop,options={}){
  const samples=options.samples??24;if(!Number.isInteger(samples)||samples<12||samples>48)throw Error("12..48 samples");
  if(!shop?.state?.shop)return {status:"NO_PREVIOUS_SHOP",scope:"No proven predecessor shop; no coins or offers invented."};
  const initial=cp(shop.state),policy=initial.labEconomy??C.economyPolicy;let seed=23891;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const routes=Array.from({length:samples},()=>{const r=[def.route[0]];for(let i=1;i<def.route.length;i++){const [t,x,y]=def.route[i],keep=rnd(),dt=Math.round(rnd()*12),dx=Math.round((rnd()*2-1)*12),dy=Math.round((rnd()*2-1)*12);if(keep>.85)continue;const hi=i+1<def.route.length?def.route[i+1][0]-1:Math.round(def.duration*60),tick=clamp(t+dt,r.at(-1)[0]+1,hi);if(tick>r.at(-1)[0])r.push([tick,clamp(x+dx,12,402),clamp(y+dy,12,668)]);}return r;});
  const cache=new Map();let replays=0;
  function evaluate(s){const k=JSON.stringify([s.hands.map(w=>[w.equipped,w.owned[w.equipped]]),Object.entries(s.skills).sort()]);if(cache.has(k))return cache.get(k);
   const state=cp(s),g=C.verificationStart(state,id,def);let i=0,lastKill=0,oldKills=0,peakEnemies=0,enemyTicks=0,minHp=g.hp,overlap=0;
   while(!g.result&&g.tick<Math.ceil((def.duration+45)/C.TICK)){while(i+1<def.route.length&&def.route[i+1][0]<=g.tick)i++;g.targetX=def.route[i][1];g.targetY=def.route[i][2];C.step(g,C.TICK);if(g.kills>oldKills)lastKill=g.tick;oldKills=g.kills;enemyTicks+=g.enemies.length;peakEnemies=Math.max(peakEnemies,g.enemies.length);minHp=Math.min(minHp,g.hp);if(C.blocked(g,g.x,g.y)||g.enemies.some(z=>C.blocked(g,z.x,z.y,z.type==="boss"?24:12)))overlap++;}
   const answer={won:g.result==="won"&&g.kills===def.spawns.length&&!g.escaped&&!overlap,lastKillSeconds:g.kills===def.spawns.length?lastKill/60:null,kills:g.kills,enemySeconds:enemyTicks/60,peakEnemies,minHpPercent:100*minHp/g.maxHp,hits:g.threats.hit+(g.threats.zoneHits||0)};
   const outcomes=routes.map(r=>simulate(C,id,def,r,s)),idle=simulate(C,id,def,[[0,207,460]],s);replays+=samples+2;
   const out={answer,idleWon:idle.won,wins:outcomes.filter(x=>x.won).length,winRate:outcomes.filter(x=>x.won).length/samples,meanMinHp:outcomes.reduce((a,b)=>a+b.minHpPercent,0)/samples,meanKills:outcomes.reduce((a,b)=>a+b.kills,0)/samples,outcomes:outcomes.map(x=>x.won),combat:{maxHp:g.maxHp,stats:g.stats,hands:g.hands.map(w=>({id:w.id,level:w.level,damage:w.damage,delay:w.delay,count:w.count}))}};cache.set(k,out);return out;
  }
  const base=evaluate(initial),rows=[],unavailable=[];
  function orders(s){return [...[0,1].flatMap(side=>C.weapons.map(w=>({kind:"weapon",id:w.id,side}))),...C.skills.map(k=>({kind:"skill",id:k.id}))];}
  function buy(s,o){const price=o.kind==="weapon"?C.weaponPrice(s,o.side,o.id):C.skillPrice(s,o.id);const before=s.coins,ok=o.kind==="weapon"?C.buyWeapon(s,o.side,o.id):C.buySkill(s,o.id);return ok?{...o,price:before-s.coins}:null;}
  const singles=[];for(const order of orders(initial)){const s=cp(initial),b=buy(s,order);if(!b){unavailable.push({...order,reason:order.kind==="skill"&&!initial.shop.offers.includes(order.id)?"not offered":"cap or budget"});continue;}singles.push({state:s,purchases:[b]});}
  const seen=new Set();
  function add(s,purchases){const k=JSON.stringify([s.hands,s.skills,s.coins]);if(seen.has(k))return;seen.add(k);const q=evaluate(s),cost=initial.coins-s.coins,delta={winPoints:round(100*(q.winRate-base.winRate)),meanHp:round(q.meanMinHp-base.meanMinHp),meanKills:round(q.meanKills-base.meanKills),lastKillSeconds:base.answer.lastKillSeconds!==null&&q.answer.lastKillSeconds!==null?round(base.answer.lastKillSeconds-q.answer.lastKillSeconds):null,enemySeconds:round(base.answer.enemySeconds-q.answer.enemySeconds),rescued:base.outcomes.filter((x,i)=>!x&&q.outcomes[i]).length,regressed:base.outcomes.filter((x,i)=>x&&!q.outcomes[i]).length};
   const benefit=q.answer.won&&!q.idleWon&&(delta.winPoints>=10||delta.meanHp>=5||delta.lastKillSeconds>=.5||delta.enemySeconds>=1);
   rows.push({purchases,cost,remaining:s.coins,build:{hands:cp(s.hands),skills:cp(s.skills)},...q,delta,benefit,warning:!q.answer.won?"ANSWER_REGRESSION":q.idleWon?"IDLE_CLEAR":delta.regressed>delta.rescued?"SAMPLE_REGRESSION":null,winPointsPer10Coins:cost?round(delta.winPoints*10/cost):null});}
  for(const q of singles)add(q.state,q.purchases);
  // All legal ordered two-purchase combinations, bounded by actual available choices.
  for(const q of singles)for(const order of orders(q.state)){const s=cp(q.state),b=buy(s,order);if(b)add(s,[...q.purchases,b]);}
  rows.sort((a,b)=>Number(!!a.warning)-Number(!!b.warning)||b.delta.winPoints-a.delta.winPoints||b.delta.meanHp-a.delta.meanHp||(b.delta.lastKillSeconds??-999)-(a.delta.lastKillSeconds??-999)||a.cost-b.cost);
  return {status:"SAMPLED",after:shop.after,coins:initial.coins,offers:initial.shop.offers,discount:initial.discount,samples,base,rows,unavailable,uniqueBuilds:cache.size,replays,scope:"same stage and paired input samples, actual previous shop purchases, one/two orders only; relief is build-dependent; no human success estimate or automatic enemy scaling"};
 }
 return {analyze};
}
module.exports=investmentFactory(loadCore(),simulate);
