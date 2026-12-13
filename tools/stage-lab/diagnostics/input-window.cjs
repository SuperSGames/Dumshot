"use strict";
// Diagnose the authored route and the exact two input offsets used by verifyStage.
const L=require("../lab-core.cjs"),E=require("../economy.cjs"),P=require("../precision.cjs");
const fs=require("node:fs");
function inspect(d,seed,dir){
 const state=E.resolve(d.id,d.progression??{}).state;
 state.seed=seed;
 const route=d.route.map(([t,x,y],i)=>[i?Math.max(1,t+dir*6):0,Math.max(12,Math.min(402,x+dir*6)),Math.max(12,Math.min(668,y-dir*6))]);
 for(let i=1;i<route.length;i++)route[i][0]=Math.max(route[i][0],route[i-1][0]+1);
 const {definition,unsupported}=L.compile(d);
 if(unsupported.length)throw Error(unsupported.join(","));
 const r=P.inspect(d.id,definition,state,route),sources={};
 for(const shot of r.detail.projectiles){
  const s=sources[shot.source]??={shots:0,hits:0,firstHit:null,projectileDamage:0};
  s.shots++;
  if(shot.outcome!=="hit")continue;
  s.firstHit??=shot.endTick;s.hits++;s.projectileDamage+=shot.damage;
 }
 const windows=r.detail.windows;
 let worst=null;
 for(let i=1;i<windows.length;i++){
  const a=windows[i-1],b=windows[i],loss=a.hp-b.hp;
  if(loss>0&&(!worst||loss>worst.loss))worst={from:a.tick,to:b.tick,loss,player:[b.x,b.y],hostile:b.hostile};
 }
 return {id:d.displayId,seed,dir,result:r.result,won:r.won,minHpPercent:r.minHpPercent,firstDamage:r.firstDamage,
  worst,overlap:r.overlap,escape:r.escape,zoneHits:r.zoneHits,projectileHits:r.projectileHits,sources};
}
if(require.main===module){
 const [file,...ids]=process.argv.slice(2),b=JSON.parse(fs.readFileSync(file));
 if(!ids.length)throw Error("Supply checkpoint and display IDs");
 for(const id of ids){
  const s=b.stages.find(x=>x.displayId===id);
  const d=s?.draft??s?.seedCandidate??s?.labRepairGate?.hold?.candidate??s?.repairCandidate?.draft;
  if(!d)throw Error("Missing candidate "+id);
  for(const seed of [1,78,123456])for(const dir of [0,-1,1])console.log(JSON.stringify(inspect(d,seed,dir)));
 }
}
module.exports={inspect};
