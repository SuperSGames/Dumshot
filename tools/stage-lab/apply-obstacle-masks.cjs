"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const masks=JSON.parse(fs.readFileSync("tools/stage-lab/obstacle-masks.json","utf8"));
const start="  function blocked(g,x,y,r=12){",end="  function moveBody(g,b,x,y,r=12){";
const code=String.raw`  // Collision is the solid source-alpha silhouette, not the enclosing scenery tile.
  const obstacleMasks=__MASK_DATA__;
  function obstacleMask(g,o){
   const kind=o.kind==="turret_base"?g.turrets.find(t=>t.col===o.col&&t.row===o.row&&t.hp>0)?.kind:o.kind;
   return obstacleMasks[kind]||null;
  }
  function maskPoint(g,o,x,y,r){
   const m=obstacleMask(g,o);if(!m)return false;
   const q=obstacleRect(g,o),s=q.h/256,px=(x-q.x)/s,py=(y-q.y)/s,rr=r/s,rr2=rr*rr;
   if(px+rr<m[1]||px-rr>=m[3]||py+rr<m[2]||py-rr>=m[4])return false;
   for(let y0=Math.max(m[2],Math.floor(py-rr));y0<Math.min(m[4],Math.floor(py+rr)+1);y0++){
    const dy=Math.max(y0-py,py-y0-1,0),remain=rr2-dy*dy;if(remain<0)continue;const row=m[5][y0];
    for(let i=0;i<row.length;i+=2){const dx=Math.max(row[i]-px,px-row[i+1],0);if(r===0?px>=row[i]&&px<row[i+1]&&py>=y0&&py<y0+1:dx*dx<remain)return true;}
   }return false;
  }
  function blocked(g,x,y,r=12){return g.obstacles.some(o=>maskPoint(g,o,x,y,r));}
  function maskSweep(g,o,x,y,nx,ny,r=0){
   const m=obstacleMask(g,o);if(!m)return Infinity;const q=obstacleRect(g,o),s=q.h/256;
   const bounds={x:q.x+m[1]*s-r,y:q.y+m[2]*s-r,w:(m[3]-m[1])*s+2*r,h:(m[4]-m[2])*s+2*r};
   if(segmentRect(x,y,nx,ny,bounds)===Infinity)return Infinity;
   const lo=Math.max(m[2],Math.floor((Math.min(y,ny)-r-q.y)/s)),hi=Math.min(m[4],Math.floor((Math.max(y,ny)+r-q.y)/s)+1);
   let best=Infinity;
   for(let j=lo;j<hi;j++){const row=m[5][j],top=q.y+j*s,bottom=top+s;
    for(let i=0;i<row.length;i+=2){const left=q.x+row[i]*s,right=q.x+row[i+1]*s;
     if(Math.max(x,nx)+r<left||Math.min(x,nx)-r>right)continue;
     const broad=segmentRect(x,y,nx,ny,{x:left-r,y:top-r,w:right-left+2*r,h:s+2*r});if(broad>=best)continue;
     if(!r){best=broad;continue;}
     // Rounded Minkowski expansion: two strips and the four corner circles.
     let hit=Math.min(segmentRect(x,y,nx,ny,{x:left-r,y:top,w:right-left+2*r,h:s}),segmentRect(x,y,nx,ny,{x:left,y:top-r,w:right-left,h:s+2*r}));
     if(hit>0)for(const cx of [left,right])for(const cy of [top,bottom])hit=Math.min(hit,circleSweep(x-cx,y-cy,nx-cx,ny-cy,r));
     best=Math.min(best,hit);if(best===0)return 0;
    }
   }return best;
  }
`.replace("__MASK_DATA__",JSON.stringify(masks));
function change(s,name){
 const a=s.indexOf(start),b=s.indexOf(end,a);assert.ok(a>=0&&b>a,name+" blocked anchor");s=s.slice(0,a)+code+s.slice(b);
 const e=s.indexOf("  function eject(g,b,r=12){"),f=s.indexOf("  function segmentRect(",e);assert.ok(e>=0&&f>e,name+" eject anchor");
 s=s.slice(0,e)+`  function eject(g,b,r=12){
   if(!blocked(g,b.x,b.y,r))return;
   // Search nearby free silhouette space first instead of teleporting to tile edges.
   for(let d=2;d<=160;d+=2)for(let k=0;k<16;k++){
    const a=k*Math.PI/8,x=b.x+Math.cos(a)*d,y=b.y+Math.sin(a)*d;
    if(x>=r&&x<=414-r&&y>=r&&y<=680-r&&!blocked(g,x,y,r)){b.x=x;b.y=y;return;}
   }
  }
`+s.slice(f);
 const old="  function wallHit(g,x,y,nx,ny,r=0){let t=Infinity;for(const o of g.obstacles){const q=obstacleRect(g,o);t=Math.min(t,segmentRect(x,y,nx,ny,{x:q.x-r,y:q.y-r,w:q.w+2*r,h:q.h+2*r}));}return t;}";
 assert.ok(s.includes(old),name+" wall anchor");s=s.replace(old,"  function wallHit(g,x,y,nx,ny,r=0){let t=Infinity;for(const o of g.obstacles){t=Math.min(t,maskSweep(g,o,x,y,nx,ny,r));if(t===0)break;}return t;}");
 const oldBarrel='const q=obstacleRect(g,o),t=segmentRect(x,y,nx,ny,{x:q.x-r,y:q.y-r,w:q.w+2*r,h:q.h+2*r});if(t!==Infinity&&(!best||t<best.t))best={o,t};';
 assert.ok(s.includes(oldBarrel),name+" barrel anchor");s=s.replace(oldBarrel,'const t=maskSweep(g,o,x,y,nx,ny,r);if(t!==Infinity&&(!best||t<best.t))best={o,t};');
 return s;
}
let html=fs.readFileSync("index.html","utf8");assert.ok(html.includes('const version="5.24";'));html=change(html,"index").replace('const version="5.24";','const version="5.25";').replace('assets/lab/five-runtime.js"','assets/lab/five-runtime.js?v=525"');
let five=change(fs.readFileSync("assets/lab/five-runtime.js","utf8"),"five").replace('const version="5.23";','const version="5.25";');
const core=html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();";
new Function(html.split("<script>")[1].split("</script>")[0]);new Function(five);
const C=new Function(core+";return C;")(),lab=new Function(five+";return globalThis.DumshotFive;")();
const engines=[["game",C],...lab.stages.map(s=>[s.key,lab.create(s.key).C])];
for(const [name,C] of engines){
 let tested=0,clear=0,solid=0;
 for(const [kind,m] of Object.entries(masks)){
  const isTurret=["gun_turret","toxic_turret","dual_gun_turret","flame_turret","electric_coil","rocket_turret","saw_turret","flail_turret","fortified_gun_turret"].includes(kind);
  const o={kind:isTurret?"turret_base":kind,col:1,row:-6,w:m[0]/256,h:1},g={obstacles:[o],turrets:isTurret?[{kind,col:1,row:-6,hp:100}]:[],distance:0},q=C.obstacleRect(g,o),s=q.h/256;
  for(let y=0;y<256;y+=8)for(let x=0;x<m[0];x+=8){
   const expected=m[5][y].some((v,i,row)=>i%2===0&&x>=v&&x<row[i+1]),px=q.x+(x+.5)*s,py=q.y+(y+.5)*s;
   assert.equal(C.blocked(g,px,py,0),expected,name+" "+kind+" "+x+","+y);
   assert.equal(C.wallHit(g,px,py,px,py,0)!==Infinity,expected,name+" sweep "+kind+" "+x+","+y);
   tested++;if(expected)solid++;else clear++;
  }
  assert.equal(C.blocked(g,q.x-13,q.y-13,12),false);
 }
 assert.ok(clear>0&&solid>0);console.log("MASK_CHECK",name,tested,"transparent",clear,"solid",solid);
}
fs.writeFileSync("index.html",html);fs.writeFileSync("assets/lab/five-runtime.js",five);
console.log("Game and five embedded test stages use the same artwork collision masks.");
