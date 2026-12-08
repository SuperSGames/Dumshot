// Run: node tools/verify-stages.cjs
const fs=require("node:fs");
const path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
const core=html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();return C;";
const C=new Function(core)();
function verify(C){
const check=(v,m)=>{if(!v)throw Error(m)};
const reports=[];
for(const [id,d] of Object.entries(C.stageData)){
  const [depth,lane]=id.split("-").map(Number);
  check(d.route.length&&d.route[0][0]===0,id+" missing initial route");
  for(const [i,a] of d.obstacles.entries()){const [x,y,w,h]=a;check([x,y,w,h].every(Number.isInteger)&&x>=0&&x+w<=6&&[[1,1],[2,1],[1,2],[2,2]].some(p=>p[0]===w&&p[1]===h),id+" obstacle grid");for(const b of d.obstacles.slice(i+1))check(!(x<b[0]+b[2]&&x+w>b[0]&&y<b[1]+b[3]&&y+h>b[1]),id+" overlapping obstacles");}
  check(d.spawns.every((e,i)=>Number.isInteger(e[0])&&e[0]>0&&e[0]<=d.duration/C.TICK&&C.enemies[e[1]]&&Number.isFinite(e[2])&&Number.isFinite(e[3])&&(!i||e[0]>=d.spawns[i-1][0])),id+" spawn data");
  let first=null;
  for(const seed of [1,78,123456]){
    const st=C.blank();st.seed=seed;const g=C.start(st,"stage",C.node(seed,depth,lane));check(g,id+" cannot enter");
    let ri=0,minHP=g.hp;
    for(let i=0;i<(d.duration+45)/C.TICK&&!g.result;i++){while(ri+1<d.route.length&&d.route[ri+1][0]<=g.tick)ri++;g.targetX=d.route[ri][1];g.targetY=d.route[ri][2];C.step(g,C.TICK);minHP=Math.min(minHP,g.hp);check(!C.blocked(g,g.x,g.y),id+" player overlaps obstacle at tick "+g.tick);}
    const rec={id,result:g.result,kills:g.kills,total:d.spawns.length,hp:g.hp,minHP,tick:g.tick,escaped:g.escaped,route:d.route};check(g.result==="won"&&g.kills===d.spawns.length&&g.escaped===0,id+" clear failed "+JSON.stringify(rec));if(first)check(JSON.stringify(rec)===JSON.stringify(first),id+" seed changed replay");else first=rec;
  }reports.push(first);
}
const g=C.start(C.blank(),"endless");g.obstacles=[{col:2,row:-6,w:1,h:1,kind:"crate"}];let q=C.obstacleRect(g,g.obstacles[0]);check(C.wallHit(g,q.x-20,q.y+10,q.x+q.w+20,q.y+10)!==Infinity,"wall ray");check(C.wallHit(g,q.x-20,q.y-10,q.x+q.w+20,q.y-10)===Infinity,"clear ray");g.spawn=100;g.shots=[{x:q.x-2,y:q.y+20,vx:450,vy:0,life:1,damage:10}];g.hostile=[{x:q.x-2,y:q.y+25,vx:170,vy:0,life:1,damage:10}];C.step(g,C.TICK);check(g.shots.length===0&&g.hostile.length===0,"projectiles must stop");return reports;
}
const result=verify(C);console.log(JSON.stringify(result,null,2));
