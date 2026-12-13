"use strict";
// A tracked fan needs both enough flight time and a lane through its center.
function repair(d,diagnosis){
 const variants=[];
 for(const [i,w] of d.waves.entries()){
  if(!w.screenPattern||w.attack!=="fan"||w.aimMode!=="track")continue;
  const actor=diagnosis.sources.find(a=>a.large&&a.bornTick===w.tick&&a.launched>0&&!a.hits);
  const distance=Math.abs(diagnosis.player.y-w.anchorY);
  if(!actor||!Number.isFinite(distance)||!(w.bulletSpeed>0)||distance<=w.bulletSpeed*w.bulletLife)continue;
  const life=Math.min(5,Math.ceil((distance+32)*10/w.bulletSpeed)/10);
  if(life*w.bulletSpeed<distance)continue;
  for(const stabilize of [false,true]){
   const draft=structuredClone(d),wave=draft.waves[i];
   wave.bulletLife=life;
   if(wave.bulletCount%2===0)wave.bulletCount=Math.min(11,wave.bulletCount+1);
   if(stabilize)wave.amplitude=Math.min(wave.amplitude??40,8);
   draft.revision=(draft.revision??1)+1;
   variants.push({kind:stabilize?"steady-reachable-fan":"reachable-fan",draft});
  }
 }
 return variants;
}
module.exports={repair};
