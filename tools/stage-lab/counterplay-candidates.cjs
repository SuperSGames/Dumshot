'use strict';
const a=require('node:assert/strict');
const {createHash}=require('node:crypto');
const isNumber=Number.isFinite,isTick=x=>Number.isSafeInteger(x)&&x>=0;
const independent=new Set(['walker','runner','animal']),fast=new Set(['runner','animal']);
const minGap=gap=>Math.min(gap,Math.max(6,Math.ceil(gap*.45)));
const json=JSON.stringify;
const ordered=(items,cmp)=>items.slice().sort(cmp);
const uniq=(items,key)=>{const seen=new Set();return items.filter(v=>{const k=key(v);if(seen.has(k))return false;seen.add(k);return true;});};
const protectSpawn=q=>q[4]?.group||q[4]?.screenPattern||q[4]?.roadElite||q[4]?.finaleEscort||q[4]?.type==='boss';
function pressurePairs(spawns,events,opening){
 const matches=[];
 for(const e of events){
  if(!isTick(e?.tick)||!Array.isArray(e.spawnIndexes))continue;
  const ixs=Array.from(new Set(e.spawnIndexes.filter(i=>Number.isSafeInteger(i)&&i>0&&i+1<spawns.length))).sort((x,y)=>x-y);
  const adjacent=ixs.filter(i=>independent.has(spawns[i][1])&&!protectSpawn(spawns[i])&&spawns[i][0]>=opening&&e.tick>=spawns[i][0]&&e.tick-spawns[i][0]<=420);
  for(let n=0;n+1<adjacent.length;n++){
   const i=adjacent[n],j=adjacent[n+1],gap=spawns[j][0]-spawns[i][0];
   if(gap>84||!fast.has(spawns[i][1])&&!fast.has(spawns[j][1]))continue;
   matches.push({i,j,gap,tick:e.tick,weight:isNumber(e.weight)?e.weight:1});
  }
 }
 return uniq(ordered(matches,(x,y)=>y.weight-x.weight||x.gap-y.gap||x.tick-y.tick||x.i-y.i||x.j-y.j),x=>x.i+':'+x.j).slice(0,3);
}
function stagger(spawns,entry,add,opening){
 const [i,j]=[entry.i,entry.j],left=spawns[i][0],right=spawns[j][0];const out=[];
 if(fast.has(spawns[i][1])){
  const prior=spawns[i-1][0],earliest=Math.max(opening,prior+minGap(left-prior));
  const tick=Math.max(left-add,earliest);
  if(tick<left)out.push({index:i,fromTick:left,toTick:tick});
 }
 if(fast.has(spawns[j][1])){
  const next=spawns[j+1][0],latest=Math.min(entry.tick-1,next-minGap(next-right));
  const tick=Math.min(right+add,latest);
  if(tick>right)out.push({index:j,fromTick:right,toTick:tick});
 }
 return out.reduce((sum,e)=>sum+Math.abs(e.fromTick-e.toTick),0)>=8?out:[];
}
function weaponPatterns(turrets,trace){
 const edits=[];
 for(const [i,t] of turrets.entries()){
  if(!t||typeof t.id!=='string'||turrets.some((r,j)=>i!==j&&r?.id===t.id)||
    t.aimMode!=='track'||t.destructible===false||!['fan','aimed'].includes(t.fire)||
    !isTick(t.startTick)||!isTick(t.endTick)||t.startTick>=t.endTick||
    !isNumber(t.windup)||t.windup<.6||!isNumber(t.cooldown)||t.cooldown<1.25)continue;
  const shots=uniq(ordered(trace.filter(x=>x?.source===t.id&&(!x.event||x.event==='launch')&&
    isTick(x.tick)&&isTick(x.warningTick)&&x.warningTick>=t.startTick&&x.tick<=t.endTick&&x.tick-x.warningTick>=32&&
    Math.abs((x.tick-x.warningTick)-Math.round(t.windup*60))<=3),
  (x,y)=>x.tick-y.tick||x.warningTick-y.warningTick),x=>x.tick);
  if(!shots.length)continue;
  const shot=shots[0];
  const emit=(field,to)=>{if(to!==t[field])edits.push({index:i,id:t.id,field,from:t[field],to,warningTick:shot.warningTick,observedTick:shot.tick});};
  if(t.fire==='fan'&&Number.isInteger(t.count)&&t.count>=2&&t.count<=5&&isNumber(t.spread)&&t.spread>=22&&t.spread<=96){
   if(shots.some(x=>x.hit!==true&&x.blocked!==true))emit('spread',Math.max(20,t.spread-(t.count%2?8:6)));
   emit('spread',Math.min(100,t.spread+Math.min(8,t.spread*.2)));
  }
  // Only shift activation when the recorded warning actually lies in its
  // narrow neighborhood; otherwise startTick would merely change dead time.
  const postpone=shot.warningTick+12;
  if(postpone-t.startTick<=40&&postpone+Math.round(t.windup*60)+20<=t.endTick)emit('startTick',postpone);
  if(shots.length>=2){
   const slower=Math.round((t.cooldown+.22)*10000)/10000;
   if(slower<=8)emit('cooldown',slower);
  }
 }
 return ordered(edits,(x,y)=>x.observedTick-y.observedTick||x.index-y.index);
}
function generateCounterplayCandidates({definition:d,evidence,limit=8,protectOpeningTicks=180}={}){
 a(Number.isInteger(limit)&&limit>=0&&limit<=12,'counterplay candidate limit is 0–12');
 a(isTick(protectOpeningTicks),'invalid opening bound');
 if(!limit||evidence?.active?.result!=='lost'||evidence?.idle?.result!=='won')return [];
 if(!Array.isArray(d?.spawns)||!Array.isArray(d.turrets)||!Array.isArray(evidence.active.pressure)||!Array.isArray(evidence.idle.emissions))return [];
 if(d.spawns.some((r,i)=>!Array.isArray(r)||!isTick(r[0])||r[0]<(d.spawns[i-1]?.[0]??0)||typeof r[1]!=='string'))return [];
 const pairs=pressurePairs(d.spawns,evidence.active.pressure,protectOpeningTicks);
 const patterns=weaponPatterns(d.turrets,evidence.idle.emissions);
 const local=uniq(pairs.flatMap(p=>[12,20,8].map(n=>stagger(d.spawns,p,n,protectOpeningTicks))).filter(x=>x.length),json);
 if(!local.length||!patterns.length)return [];
 const seen=new Set(),records=[];
 // Round robin across measured patterns and relief levels; no battle work.
 for(let wave=0;wave<local.length&&records.length<limit;wave++)for(let j=0;j<patterns.length&&records.length<limit;j++){
  const changes={spawns:local[(wave+j)%local.length],turret:patterns[j]}, key=json(changes);
  if(seen.has(key))continue;seen.add(key);
  const definition=structuredClone(d);
  for(const {index,toTick} of changes.spawns)definition.spawns[index][0]=toTick;
  definition.turrets[changes.turret.index][changes.turret.field]=changes.turret.to;
  const kind='stagger+'+changes.turret.field;
  const id=kind+'-'+createHash('sha256').update(key).digest('hex').slice(0,12);
  records.push({id,kind,definition,changes:structuredClone(changes)});
 }
 return records;
}
module.exports={generateCounterplayCandidates};
