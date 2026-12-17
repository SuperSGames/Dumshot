'use strict';
const finite=Number.isFinite, i=Number.isSafeInteger;
const directions=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
function warningRoom(w,g,blocked,visible=()=>true){
 if(w?.event!=='warning'||typeof w.source!=='string'||!i(w.tick)||!i(w.fireTick)||w.tick!==g?.tick||
   w.fireTick<=w.tick||!finite(g.x)||!finite(g.y)||!finite(g.stats?.speed)||g.stats.speed<=0)return null;
 const ticks=w.fireTick-w.tick,options=[], speed=g.stats.speed/60, x=g.x,y=g.y;
 const settledArena=finite(g.arenaTick)&&g.tick>=g.arenaTick;
 if(settledArena&&ticks>=16){
  for(const [ax,ay] of directions){
   const mag=Math.hypot(ax,ay);
   for(const length of [48,32,24]){
    const dx=ax/mag*length,dy=ay/mag*length;
    if(length>(ticks-12)*speed||x+dx<12||x+dx>402||y+dy<12||y+dy>668||!visible(x,y,x+dx,y+dy))continue;
    let open=true;const n=Math.ceil(length/3);
    for(let s=1;s<=n;s++)if(blocked(x+dx*s/n,y+dy*s/n)){open=false;break;}
    if(open){options.push({dx,dy,length,moveTicks:Math.ceil(length/speed)});break;}
   }
  }
 }
 return {source:w.source,tick:w.tick,fireTick:w.fireTick,x,y,ticks,settledArena,options};
}
module.exports={warningRoom};
