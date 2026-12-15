"use strict";
// Weapon-aware, visible-state tactical probes; never substitutes for strict authored-route proof.
const {replay}=require("../combat-slice.cjs"),{tracker}=require("./route-probability.cjs");
const cp=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function factory(C,simulate){
 function probe(id,def,state,{limit=4,force=false,start=0,tacticalOnly=false,recheckDrive=false,onCandidate=null}={}){
  const clear=C.visibleSegment??((g,x,y,nx,ny,r)=>C.wallHit(g,x,y,nx,ny,r)===Infinity);
  const original=force&&tacticalOnly?null:simulate(C,id,def,def.route,state),rows=original?[{name:"authored",proof:original,route:def.route}]:[];
  if(!force&&original.won&&original.minHpPercent>=40&&def.route.length<=40)return {passed:true,best:rows[0],rows};
  // Growth can independently accept a completed candidate before paying for
  // another drive. On rejection the full legacy search/compaction still runs.
  const accepted=row=>row.proof.won&&row.route.length<=40&&onCandidate?.(row)===true;
  const early=row=>({passed:row.proof.minHpPercent>=40,best:row,rows,accepted:true});
  const ids=state.hands.map(h=>h.equipped),short=ids.filter(x=>x==="shotgun").length,range=short===2?105:short===1?150:215;
  const adaptive=Math.max(60,Math.ceil((def.duration+25)*60/39/15)*15),periods=[30,45,60,30,adaptive,adaptive+15];
  for(let variant=start;variant<Math.min(start+limit,periods.length);variant++){
   const {route,proof:driveProof}=replay(["tactical-drive-proof-v1",id,def,state,variant],function*(){
    const g=C.verificationStart(cp(state),id,def),route=[[0,207,460]],period=periods[variant],desired=range+[0,30,-20,0,25,-15][variant];
    g.labNoFX=true;const metrics=tracker(C,def,g);
    while(!g.result&&g.tick<(def.duration+45)*60){
     if(g.tick>0&&g.tick%period===0){
      const live=g.enemies.filter(e=>e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680),targets=live.slice().sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y)).slice(0,8);
      let best=null;
      const positions=[];for(const x of [48,105,165,207,249,309,366])for(const y of [100,185,270,355,440,525,610])positions.push([x,y]);positions.push([clamp(Math.round(g.x),12,402),clamp(Math.round(g.y),12,668)]);
      for(const [x,y] of positions){if(C.blocked(g,x,y,18)||!clear(g,g.x,g.y,x,y,12))continue;
       let score=-Math.hypot(x-g.x,y-g.y)*(.045+variant*.01);
       let bestShot=-180;
       for(const e of targets){const dist=Math.hypot(e.x-x,e.y-y);const value=90-Math.abs(dist-desired)*.45+(e.behavior?.screenPattern?12:0);
        if(value>bestShot&&clear(g,x,y-7,e.x,e.y-7,0))bestShot=value;score-=Math.max(0,72-dist)*2.8;}
       if(targets.length)score+=bestShot;else score-=Math.abs(y-400)*.09;
       for(const z of g.hostile){const vx=z.vx,vy=z.vy,len=vx*vx+vy*vy,t=clamp(((x-z.x)*vx+(y-z.y)*vy)/Math.max(1,len),0,.75),dist=Math.hypot(x-z.x-vx*t,y-z.y-vy*t);score-=Math.max(0,55-dist)*(variant===3?6:4);}
       if(!best||score>best.score)best={x,y,score};
      }
      if(best){const prev=route.at(-1);if(prev[1]!==best.x||prev[2]!==best.y){if(variant<4||route.length<40)route.push([g.tick,best.x,best.y]);else{best.x=prev[1];best.y=prev[2];}}g.targetX=best.x;g.targetY=best.y;}
     }
     // Apply the exact recorded command every tick, as the replay does.
     const target=route.at(-1);g.targetX=target[1];g.targetY=target[2];metrics.step();
     if(g.tick%60===0)yield;
    }
    return {route,proof:metrics.result()};
   });
   // Candidate ranking can use its actual measured drive; final local/growth/
   // strict verification still independently replays the authored route.
   const proof=recheckDrive?simulate(C,id,def,route,state):driveProof,row={name:"tactical-"+variant,proof,route};rows.push(row);
   if(accepted(row))return early(row);
  }
  // A long successful route is valuable: reduce redundant inputs and replay the result.
  const long=rows.filter(x=>x.proof.won&&x.proof.minHpPercent>=40&&x.route.length>40).sort((a,b)=>b.proof.minHpPercent-a.proof.minHpPercent).slice(0,2);
  for(const row of long)for(const bias of [1,0,2]){
   const route=cp(row.route);
   while(route.length>40){
    let best=1,score=Infinity;
    for(let i=1;i<route.length-1;i++){
     const a=route[i-1],b=route[i],c=route[i+1],dx=b[1]-a[1],dy=b[2]-a[2],gap=c[0]-a[0];
     const turn=Math.abs(dx*(c[2]-b[2])-dy*(c[1]-b[1]))/(1+Math.hypot(c[1]-a[1],c[2]-a[2]));
     const loss=Math.hypot(dx,dy)*(c[0]-b[0])/60+turn*2+gap*.02+(bias===1?Math.abs(dy)*2:bias===2?Math.abs(dx)*2:0);
     if(loss<score){score=loss;best=i;}
    }
    route.splice(best,1);
   }
   const proof=simulate(C,id,def,route,state);
   const compact={name:row.name+"-compact-"+bias,proof,route};rows.push(compact);
   if(accepted(compact))return early(compact);
   if(proof.won&&proof.minHpPercent>=40)break;
  }
  const ordered=rows.slice().sort((a,b)=>Number(b.proof.won&&b.route.length<=40)-Number(a.proof.won&&a.route.length<=40)||Number(b.proof.won)-Number(a.proof.won)||b.proof.minHpPercent-a.proof.minHpPercent||b.proof.kills-a.proof.kills);
  return {passed:ordered[0].proof.won&&ordered[0].proof.minHpPercent>=40&&ordered[0].route.length<=40,best:ordered[0],rows};
 }
 return {probe};
}
module.exports={factory};
