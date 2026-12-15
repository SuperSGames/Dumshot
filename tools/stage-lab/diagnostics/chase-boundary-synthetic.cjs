"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const root=require("node:path").resolve(process.env.DUMSHOT_REPO??require("node:path").resolve(__dirname,"../../.."));
const {loadCore}=require(root+"/tools/stage-core.cjs");
const src=fs.readFileSync(root+"/index.html","utf8");
const anchor="return {version,background,skills";
assert.equal(src.split(anchor).length,2);
const exp=src.replace(anchor,"return {enemyDetour,moveEnemy,spreadEnemies,visibleSegment,wallHit,version,background,skills");
const oldKey="let cache=caches.get(r);";
const filt=exp.replace(oldKey,"const domainKey=r+':'+Number(!!e.entryComplete);let cache=caches.get(domainKey);").replace("caches.set(r,cache);","caches.set(domainKey,cache);").replace("if(x<-22||x>436||y<-22||y>702||blocked(g,x,y,r))continue;","if((e.entryComplete?(x<12||x>402||y<12||y>668):(x<-22||x>436||y<-22||y>702))||blocked(g,x,y,r))continue;");
function setup(C,kind,x,px){const g=C.verificationStart(C.blank(),"1-1",{...C.stageData["1-1"],duration:30,spawns:[[999999,"walker",20,0]],obstacles:[],turrets:[]});Object.assign(g,{x:px,y:480,targetX:px,targetY:480,tick:2000,labNoFX:true,distance:0,obstacles:[{col:4,row:-4,w:1,h:1,kind}]});g.enemies=[{type:"runner",x,y:310,hp:100,speed:82,bornTick:1000,uid:"e0",entryComplete:true,entered:true}];return g;}
const B=loadCore(exp),A=loadCore(filt),within=([x,y])=>x>=12&&x<=402&&y>=12&&y<=668;
for(const kind of ["crate","rock","concrete_barrier","broken_wall"])for(const x of [375,382,390,398]){const g=setup(B,kind,x,x),h=setup(A,kind,x,x),b=g.enemies[0],a=h.enemies[0];if(B.visibleSegment(g,b.x,b.y,g.x,g.y,12))continue;
 const br=B.enemyDetour(g,b,12),ar=A.enemyDetour(h,a,12);
 if(br.some(p=>!within(p))&&ar.length&&ar.every(within)){
  console.log(JSON.stringify({kind,x,baseline:br,alternative:ar,vis:ar.every((p,i)=>{const v=i?ar[i-1]:[a.x,a.y];return A.visibleSegment(h,...v,...p,12);})}));
  for(const [label,C,k,z] of [["baseline",B,g,b],["inside",A,h,a]]){
   let contact=null,outside=0,toggles=0,clearance=0,headOutside=0;
   for(let i=0;i<450;i++){k.tick++;const old=z.entryComplete;
    if(Math.hypot(z.x-k.x,z.y-k.y)<=23&&z.entryComplete){contact=i;break;}
    C.moveEnemy(k,z,0,0,C.TICK);
    if(z.entryComplete!==old)toggles++;
    if(z.entryComplete&&!within([z.x,z.y]))outside++;
    if(z.entryComplete&&z.navRoute?.some(p=>!within(p)))headOutside++;
    if(C.blocked(k,z.x,z.y,12))clearance++;
   }
   console.log(JSON.stringify({label,contact,outside,toggles,headOutside,overlap:clearance,final:[z.x,z.y]}));
  }
  const f=setup(A,kind,x,x),entry={type:"runner",x:430,y:310,entryComplete:false,entryGoal:[375,480]},chase=f.enemies[0];const c0=A.enemyDetour(f,chase,12,375,480),e0=A.enemyDetour(f,entry,12,375,480);
  const z=setup(A,kind,x,x),e1=A.enemyDetour(z,entry,12,375,480),c1=A.enemyDetour(z,z.enemies[0],12,375,480);
  assert.deepEqual(c0,c1);assert.deepEqual(e0,e1);
  console.log(JSON.stringify({chase:c0,entry:e0,orderIndependent:true,entryExternal:e0.some(p=>!within(p))}));process.exit(0);
 }
}
throw Error("no suitable case");
