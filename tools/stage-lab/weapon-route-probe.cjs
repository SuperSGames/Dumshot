"use strict";
// Weapon-aware, visible-state tactical probes; never substitutes for strict authored-route proof.
const cp=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function factory(C,simulate){
 function probe(id,def,state,{limit=4,force=false}={}){
  const original=simulate(C,id,def,def.route,state),rows=[{name:"authored",proof:original,route:def.route}];
  if(!force&&original.won&&original.minHpPercent>=40)return {passed:true,best:rows[0],rows};
  const ids=state.hands.map(h=>h.equipped),short=ids.filter(x=>x==="shotgun").length,range=short===2?105:short===1?150:215;
  for(let variant=0;variant<limit;variant++){
   const g=C.verificationStart(cp(state),id,def),route=[[0,207,460]],period=[30,45,60,30][variant],desired=range+[0,30,-20,0][variant];
   g.labNoFX=true;
   while(!g.result&&g.tick<(def.duration+45)*60){
    if(g.tick>0&&g.tick%period===0){
     const live=g.enemies.filter(e=>e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680),targets=live.slice().sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y)).slice(0,8);
     let best=null;
     const positions=[];for(const x of [48,105,165,207,249,309,366])for(const y of [100,185,270,355,440,525,610])positions.push([x,y]);positions.push([Math.round(g.x),Math.round(g.y)]);
     for(const [x,y] of positions){if(C.blocked(g,x,y,18)||C.wallHit(g,g.x,g.y,x,y,12)!==Infinity)continue;
      let score=-Math.hypot(x-g.x,y-g.y)*(.045+variant*.01);
      let bestShot=-180;
      for(const e of targets){const dist=Math.hypot(e.x-x,e.y-y);if(C.wallHit(g,x,y-7,e.x,e.y-7)===Infinity){const val=90-Math.abs(dist-desired)*.45+(e.behavior?.screenPattern?12:0);bestShot=Math.max(bestShot,val);}score-=Math.max(0,72-dist)*2.8;}
      if(targets.length)score+=bestShot;else score-=Math.abs(y-400)*.09;
      for(const z of g.hostile){const vx=z.vx,vy=z.vy,len=vx*vx+vy*vy,t=clamp(((x-z.x)*vx+(y-z.y)*vy)/Math.max(1,len),0,.75),dist=Math.hypot(x-z.x-vx*t,y-z.y-vy*t);score-=Math.max(0,55-dist)*(variant===3?6:4);}
      if(!best||score>best.score)best={x,y,score};
     }
     if(best){const prev=route.at(-1);if(prev[1]!==best.x||prev[2]!==best.y)route.push([g.tick,best.x,best.y]);g.targetX=best.x;g.targetY=best.y;}
    }
    C.step(g,C.TICK);
   }
   const proof=simulate(C,id,def,route,state);rows.push({name:"tactical-"+variant,proof,route});
  }
  const ordered=rows.slice().sort((a,b)=>Number(b.proof.won)-Number(a.proof.won)||b.proof.minHpPercent-a.proof.minHpPercent||b.proof.kills-a.proof.kills);
  return {passed:ordered[0].proof.won&&ordered[0].proof.minHpPercent>=40,best:ordered[0],rows};
 }
 return {probe};
}
module.exports={factory};
