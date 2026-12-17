'use strict';
const fs=require('fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2]||require('path').resolve(__dirname,'../../index.html'),'utf8');
const start=src.indexOf(' const regionOneScenes='),end=src.indexOf(' function drawObstacle(',start);
assert(start>=0&&end>start);
const base={naturalWidth:1152,naturalHeight:768},art={naturalWidth:768,naturalHeight:864};
const C={background:{tileSize:82.8,cols:5,paint(){}}};
const {draw,scenes}=new Function('C','battleImage','imageReady','terrain','let tonedTerrain=terrain;'+src.slice(start,end)+';return {draw:paintGround,scenes:regionOneScenes};')(C,()=>base,()=>true,art);
assert.equal(Object.keys(scenes).length,23);
function view(i,distance,tick=330){
 let ops=[],alpha=1,x=0,y=0,fx=1,fy=1;const stack=[];
 const ctx={set globalAlpha(a){alpha=a;},get globalAlpha(){return alpha;},save(){stack.push([x,y,fx,fy,alpha]);},restore(){[x,y,fx,fy,alpha]=stack.pop();},translate(u,v){x+=fx*u;y+=fy*v;},scale(u,v){fx*=u;fy*=v;},
 drawImage(im,sx,sy,sw,sh,dx,dy,dw,dh){if(im!==art)return;
 assert.equal(sw,96);assert.equal(sh,96);assert(Math.abs(dw-82.8)<1&&Math.abs(dh-82.8)<1);
 const id=sx/96+sy/96*8;assert(Number.isInteger(id)&&id>=0&&id<72);
 ops.push({id,left:x+fx*dx+(fx<0?-dw:0),top:y+fy*dy+(fy<0?-dh:0),w:dw,h:dh,fx,alpha});}};
 draw(ctx,{mode:'stage',distance,tick,node:{displayId:'1-'+i}});
 assert.equal(stack.length,0);assert.equal(alpha,1);
 return ops.filter(a=>a.top<680&&a.top+a.h>0);
}
assert.deepEqual(view(1,0),[]);
const signatures=new Set();
for(let i=2;i<=24;i++){
 const a=view(i,100),b=view(i,125);
 assert(a.length>=45,'five full columns of regional tiles, stage 1-'+i);
 for(const q of a.filter(z=>z.top>=0&&z.top<640))assert.deepEqual(b.find(z=>z.left===q.left&&z.top===q.top+25),{...q,top:q.top+25},'stationary world tile');
 assert.deepEqual(view(i,500,1758),view(i,500,1910),'arena freeze');
 const ids=new Set();
 for(const d of [0,1,82.8,205.3,414,826.6,1416.3,3370,4919]){
  const ops=view(i,d);assert.equal(ops.length%5,0);
  for(let j=0;j<ops.length;j+=5){
   const row=ops.slice(j,j+5);assert.deepEqual(row.map(o=>o.left),[0,83,166,248,331]);assert.equal(row[4].left+row[4].w,414);
   row.forEach((o,k)=>{if(k)assert.equal(row[k-1].left+row[k-1].w,o.left);if(j)assert.equal(ops[j+k-5].top+ops[j+k-5].h,o.top);ids.add(o.id);});
  }
 }
 assert(ids.size>=8);signatures.add(a.map(o=>o.id).join(':'));
}
assert.equal(signatures.size,23);
console.log('PASS: 1-1 untouched fallback; 23 distinct regional tile layouts; contiguous 5 columns; exact prop drift, no arena jitter.');
