'use strict';
// Lightweight test policy: choose a nearby safe drag target using only enemies and shots visible now.
function moveArc(C,g){
 const active=g.enemies.filter(e=>e.hp>0&&e.x>0&&e.x<414&&e.y>0&&e.y<680);
 const danger=g.hostile.filter(b=>!b.ended&&b.life>0.08&&b.x>-15&&b.x<429&&b.y>-15&&b.y<695);
 const objective=active.find(e=>e.type==='boss')??active.find(e=>e.type==='tank');
 const sweep=[[118,300],[290,300],[290,465],[118,465]][Math.floor(g.tick/145)%4];
 const goX=sweep[0];
 const goY=objective?.type==="boss"?sweep[1]-75:sweep[1];
 const tt=[.18,.32,.50,.72,.92], all=[];
 for(const angle of Array.from({length:16},(_,i)=>Math.PI*2*i/16)){
  all.push([Math.max(24,Math.min(390,g.x+Math.cos(angle)*155)),Math.max(74,Math.min(620,g.y+Math.sin(angle)*155))]);
 }
 all.push([g.x,g.y],[goX,goY]);
 let best=null;
 for(const [x,y] of all){
  const dist=Math.hypot(x-g.x,y-g.y);
  const ux=dist?(x-g.x)/dist:0,uy=dist?(y-g.y)/dist:0;
  let cost=0;
  for(const t of tt){
   const adv=Math.min(dist,g.stats.speed*t), px=g.x+ux*adv,py=g.y+uy*adv;
   if(!C.visibleSegment(g,g.x,g.y,px,py,11)){cost+=adv*2.8;break;}
   let shots=0,en=0;
   for(const b of danger){
    if(b.life<t)continue;
    const bx=b.x+b.vx*t,by=b.y+b.vy*t;
    const d=Math.min(Math.hypot(px-bx,py-by),Math.hypot(px-bx,py-by-18));
    if(d<56)shots+=(56-d)*(56-d)*(.1+b.damage/50);
   }
   for(const e of active){
    if(e.behavior?.screenPattern){const dd=Math.hypot(px-e.x,py-e.y);if(dd<68)en+=(68-dd)*(68-dd)*.12;continue;}
    const range=Math.hypot(e.x-g.x,e.y-g.y), ratio=Math.min(1,t*(e.speed||60)/Math.max(10,range));
    const ex=e.x+(g.x-e.x)*ratio, ey=e.y+(g.y-e.y)*ratio;
    const d=Math.hypot(px-ex,py-ey);
    if(d<90)en+=(90-d)*(90-d)*.025;
    if(e.type==='clown'&&d<160)en+=(160-d)*.7;
   }
   cost+=shots+en;
  }
  cost+=Math.hypot((x-goX)*.8,(y-goY)*1.3)*2.65;
  cost+=Math.max(0,y-530)*4+Math.max(0,95-x,x-319)*2;
  if(objective&&Math.hypot(x-objective.x,y-objective.y)>370)cost+=Math.max(0,Math.hypot(x-objective.x,y-objective.y)-370)*2.1;
  if(!best||cost<best.cost)best={cost,x,y};
 }
 return [best.x,best.y];
}
module.exports={moveArc};
