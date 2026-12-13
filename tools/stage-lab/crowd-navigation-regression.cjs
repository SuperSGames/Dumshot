"use strict";
const fs=require("node:fs"),path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"../../index.html"),"utf8");
const core=html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();return C;";
const anchor="return {version,background,skills";
if(!core.includes(anchor))throw Error("Engine test export anchor missing");
const C=new Function(core.replace(anchor,"return {moveEnemy,spreadEnemies,enemyEntered,version,background,skills"))();
const cases=[
 {name:"recorded bottom-edge crowd",x:237,y:667.3138717321112,points:[[234,680.55],[250.49,663.06],[198.19,663.17],[224.87,647.99],[248.16,675.60],[224.72,668]]},
 {name:"recorded central crowd",x:207,y:460,points:[[169.7,447.13],[196.12,451.23],[207.12,423],[205.72,449.92],[229.83,437.97],[183,435.34]]}
];
for(const t of cases){
 const g=C.verificationStart(C.blank(),"1-1",{...C.stageData["1-1"],duration:30,spawns:[[999999,"walker",20,0]],obstacles:[],turrets:[]});
 Object.assign(g,{x:t.x,y:t.y,targetX:t.x,targetY:t.y,tick:2000,labNoFX:true});
 g.enemies=t.points.map(([x,y],i)=>({type:"walker",x,y,hp:100,speed:57,bornTick:1000+i,uid:"e"+i,entryComplete:true,entered:true}));
 const history=new Map();let stuck=0,offscreen=0;
 for(let tick=0;tick<360;tick++){
  g.tick++;
  for(const e of g.enemies)if(Math.hypot(e.x-g.x,e.y-g.y)>14||!e.entryComplete||e.x<12||e.x>402||e.y<12||e.y>668)C.moveEnemy(g,e,0,0,C.TICK);
  C.spreadEnemies(g,C.TICK);
  if(tick%15===0)for(const e of g.enemies){
   const p=history.get(e.uid)??{x:e.x,y:e.y,tick};
   if(Math.hypot(e.x-p.x,e.y-p.y)>=8||Math.hypot(e.x-g.x,e.y-g.y)<=35)history.set(e.uid,{x:e.x,y:e.y,tick});else{history.set(e.uid,p);if(tick-p.tick>=180)stuck++;}
   if(tick>=180&&(e.x<0||e.x>414||e.y<0||e.y>680))offscreen++;
  }
 }
 const result={name:t.name,stuckSamples:stuck,offscreenSamples:offscreen,allInAttackApproach:g.enemies.every(e=>Math.hypot(e.x-g.x,e.y-g.y)<=35)};
 console.log(JSON.stringify(result));
 if(stuck||offscreen||!result.allInAttackApproach)throw Error("Crowd regression: "+t.name);
}
