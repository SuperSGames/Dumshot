'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const tick=x=>Number.isSafeInteger(x)&&x>=0;
const integer=Number.isSafeInteger,num=Number.isFinite,json=JSON.stringify;
const ORDINARY=new Set(['walker','runner','animal']),FAST=new Set(['runner','animal']);
const ZONE=new Set(['cone','melee','pulse']);
const PROJECTILE=new Set(['aimed','fan','radial','cross','spiral','sweep','homing']);
const STEP_GAP=18,MAX_MOVE=42,MAX_GROUP=4,MAX_ROWS=192,OPENING=180;
const border=(a,b)=>Math.min(b-a,Math.max(6,Math.ceil((b-a)*.5)));
const on=(x,y,r)=>x>=r[0]&&x<r[0]+r[2]&&y>=r[1]&&y<r[1]+r[3];
const key=(col,row)=>col+','+row;
const protectedSpawn=r=>r[4]?.group||r[4]?.screenPattern||r[4]?.roadElite||r[4]?.finaleEscort||r[4]?.type==='boss';
const ordinary=r=>r&&ORDINARY.has(r[1])&&!protectedSpawn(r)&&r[0]>=OPENING;
function distinct(xs,keyOf){
 const found=new Set();return xs.filter(x=>{const k=keyOf(x);if(found.has(k))return false;found.add(k);return true;});
}
function relieve(spawns,pressure){
 const eventPairs=[];
 for(const event of pressure){
  if(!tick(event?.tick)||!Array.isArray(event.spawnIndexes))continue;
  const ids=[...new Set(event.spawnIndexes.filter(i=>integer(i)&&i>0&&i+1<spawns.length&&
   ordinary(spawns[i])&&spawns[i][0]<=event.tick&&event.tick-spawns[i][0]<=420))].sort((x,y)=>x-y);
  for(let n=0;n+1<ids.length;n++){
   const i=ids[n],j=ids[n+1],gap=spawns[j][0]-spawns[i][0];
   if(j-i>=MAX_GROUP||gap>100||(!FAST.has(spawns[i][1])&&!FAST.has(spawns[j][1])))continue;
   eventPairs.push({i,j,gap,tick:event.tick,weight:num(event.weight)?event.weight:1});
  }
 }
 const pairs=distinct(eventPairs.sort((a,b)=>b.weight-a.weight||a.gap-b.gap||a.tick-b.tick||a.i-b.i||a.j-b.j),x=>x.i+':'+x.j).slice(0,4);
 const out=[];
 for(const e of pairs){
  for(let lo=e.i;lo>=Math.max(1,e.j-MAX_GROUP+1);lo--)for(let hi=e.j;hi<=Math.min(spawns.length-2,lo+MAX_GROUP-1);hi++){
   const group=spawns.slice(lo,hi+1);
   if(group.some(r=>!ordinary(r)||r[0]>e.tick||e.tick-r[0]>420)||group.some((r,i)=>i>0&&r[0]-group[i-1][0]>76))continue;
   const l=group[0][0],r=group.at(-1)[0],before=spawns[lo-1][0],after=spawns[hi+1][0];
   const leftRoom=Math.min(MAX_MOVE,l-Math.max(OPENING,before+border(before,l)));
   const rightRoom=Math.min(MAX_MOVE,Math.min(e.tick+12,after-border(r,after))-r);
   if(leftRoom<0||rightRoom<0||leftRoom+rightRoom<STEP_GAP)continue;
   for(let split=e.i;split<e.j;split++)for(const [wantLeft,wantRight] of [[32,32],[18,42],[42,18]]){
    const left=Math.min(leftRoom,wantLeft),right=Math.min(rightRoom,wantRight);
    if(left+right<STEP_GAP)continue;
    const changes=[];
    for(let i=lo;i<=hi;i++){
     const delta=i<=split?-left:right;
     if(delta)changes.push({index:i,fromTick:spawns[i][0],toTick:spawns[i][0]+delta});
    }
    out.push({changes,separation:left+right,width:hi-lo+1,tick:e.tick,weight:e.weight});
   }
  }
 }
 // Give priority to visibly different pacing, then prefer fewer changed slots.
 return distinct(out.sort((a,b)=>b.weight-a.weight||b.separation-a.separation||a.width-b.width||a.tick-b.tick||json(a.changes).localeCompare(json(b.changes))),x=>json(x.changes)).slice(0,12);
}
function grid(d){
 const cols=d.gridCols,obstacles=d.obstacles,turrets=d.turrets;
 if(!integer(cols)||cols<2||cols>16||!obstacles.length||obstacles.length>300||turrets.length>32)return null;
 if(obstacles.some(r=>!Array.isArray(r)||r.length!==5||!r.slice(0,4).every(integer)||r[0]<0||
  r[2]<1||r[3]<1||r[0]+r[2]>cols||Math.abs(r[1])>512||Math.abs(r[1]+r[3]-1)>512||typeof r[4]!=='string'))return null;
 if(turrets.some(t=>!t||!integer(t.col)||!integer(t.row)||t.col<0||t.col>=cols||Math.abs(t.row)>512))return null;
 const minRow=Math.min(...obstacles.map(o=>o[1])),maxRow=Math.max(...obstacles.map(o=>o[1]+o[3]-1));
 if(maxRow-minRow+1>MAX_ROWS)return null;
 const occupancy=(skip=-1,add=null)=>{
  const cells=new Set();
  for(const [i,o] of obstacles.entries())if(i!==skip)for(let y=o[1];y<o[1]+o[3];y++)for(let x=o[0];x<o[0]+o[2];x++)cells.add(key(x,y));
  for(const t of turrets)if(t!==add?.source)cells.add(key(t.col,t.row));
  if(add)cells.add(key(add.col,add.row));return cells;
 };
 const traverse=cells=>{
  const before=minRow-1,after=maxRow+1,work=[],reach=new Set();
  const enqueue=(x,y)=>{
   if(x<0||x>=cols||y<before||y>after)return;
   const id=key(x,y);if(cells.has(id)||reach.has(id))return;reach.add(id);work.push([x,y]);
  };
  for(let x=0;x<cols;x++)enqueue(x,before);
  for(let i=0;i<work.length;i++){const [x,y]=work[i];enqueue(x-1,y);enqueue(x+1,y);enqueue(x,y-1);enqueue(x,y+1);}
  return {reach,through:Array.from({length:cols},(_,x)=>reach.has(key(x,after))).some(Boolean)};
 };
 return {cols,minRow,maxRow,occupancy,traverse,baseReach:traverse(occupancy())};
}
function anchors(d,g,emissions){
 const shifts=[];
 for(const [index,t] of d.turrets.entries()){
  const zone=ZONE.has(t.fire),projectile=PROJECTILE.has(t.fire);
  if(typeof t.id!=='string'||t.destructible!==true||!(t.hp>0)||(!zone&&!projectile)||
   !num(t.windup)||t.windup<.6||!tick(t.startTick)||!tick(t.endTick)||t.startTick>=t.endTick||
   d.turrets.some((o,j)=>j!==index&&(o.id===t.id||o.col===t.col&&o.row===t.row)))continue;
  const matches=d.obstacles.flatMap((o,i)=>on(t.col,t.row,o)?[i]:[]);
  if(matches.length!==1)continue;
  const baseIndex=matches[0],base=d.obstacles[baseIndex];
  if(base[0]!==t.col||base[1]!==t.row||base[2]!==1||base[3]!==1||base[4]!=='turret_base')continue;
  const events=emissions.filter(s=>s&&s.source===t.id&&(zone?s.event==='zone':!s.event||s.event==='launch')&&
   tick(s.tick)&&tick(s.warningTick)&&s.warningTick>=t.startTick&&s.tick<=t.endTick&&s.tick-s.warningTick>=32&&
   Math.abs(s.tick-s.warningTick-Math.round(t.windup*60))<=3).sort((a,b)=>a.tick-b.tick||a.warningTick-b.warningTick);
  if(!events.length)continue;
  const shot=events[0];
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
   const col=t.col+dx,row=t.row+dy;
   if(col<0||col>=g.cols||row<g.minRow||row>g.maxRow||d.obstacles.some((o,i)=>i!==baseIndex&&on(col,row,o))||
    d.turrets.some(o=>o!==t&&o.col===col&&o.row===row))continue;
   const cells=g.occupancy(baseIndex,{source:t,col,row}),to=key(col,row);
   if(Array.from({length:g.cols},(_,x)=>cells.has(key(x,row))).every(Boolean))continue;
   const reach=g.traverse(cells);
   // Do not newly seal a route or isolate an existing empty cell; the new
   // occupied destination itself is the only old reachable cell allowed to go.
   if(g.baseReach.through&&!reach.through||[...g.baseReach.reach].some(k=>k!==to&&!reach.reach.has(k)))continue;
   shifts.push({index,id:t.id,baseIndex,from:{col:t.col,row:t.row},to:{col,row},warningTick:shot.warningTick,observedTick:shot.tick});
  }
 }
 return shifts.sort((a,b)=>a.observedTick-b.observedTick||a.index-b.index);
}
function generateGeometryCounterplay({definition:d,evidence,limit=8}={}){
 assert(integer(limit)&&limit>=0&&limit<=12,'geometry counterplay limit is 0–12');
 if(!limit||evidence?.active?.result!=='lost'||evidence?.idle?.result!=='won'||
  !Array.isArray(evidence.active.pressure)||!Array.isArray(evidence.idle.emissions)||
  !Array.isArray(d?.obstacles)||!Array.isArray(d.turrets)||!Array.isArray(d.spawns)||
  d.spawns.some((r,i)=>!Array.isArray(r)||!tick(r[0])||r[0]<(d.spawns[i-1]?.[0]??0)||typeof r[1]!=='string'))return [];
 const geometry=grid(d);if(!geometry)return [];
 const moves=anchors(d,geometry,evidence.idle.emissions),reliefs=relieve(d.spawns,evidence.active.pressure);
 if(!moves.length||!reliefs.length)return [];
 const out=[];
 for(let i=0;i<reliefs.length&&out.length<limit;i++)for(let j=0;j<moves.length&&out.length<limit;j++){
  const turret=moves[j],spawns=reliefs[(i+j)%reliefs.length].changes,definition=structuredClone(d);
  const t=definition.turrets[turret.index],b=definition.obstacles[turret.baseIndex];
  t.col=b[0]=turret.to.col;t.row=b[1]=turret.to.row;
  for(const s of spawns)definition.spawns[s.index][0]=s.toTick;
  const changes={turret:structuredClone(turret),spawns:structuredClone(spawns)};
  const stable=json([turret.index,turret.to,spawns.map(s=>[s.index,s.toTick])]);
  const id='geometry-'+createHash('sha256').update(stable).digest('hex').slice(0,12);
  out.push({id,kind:'geometry+cohort-spacing',definition,changes});
 }
 return out;
}
module.exports={generateGeometryCounterplay};
