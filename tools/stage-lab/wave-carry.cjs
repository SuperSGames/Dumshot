'use strict';
const i=Number.isSafeInteger;
const finite=Number.isFinite;
const ageAt=(g,e)=>i(e.labSpawnTick)&&e.labSpawnTick>=0&&e.labSpawnTick<=g.tick?g.tick-e.labSpawnTick:null;
function carrySample(g){
 const p={tick:g.tick,arena:g.tick>=g.arenaTick,hp:g.hp,alive:0,near:0,aged:0,agedNear:0,unknownAge:0,spawned:g.spawnIndex,kills:g.kills,escaped:g.escaped};
 for(const e of g.enemies)if(e.hp>0){
  p.alive++;
  const near=finite(e.x)&&finite(e.y)&&Math.hypot(e.x-g.x,e.y-g.y)<=128;
  const age=ageAt(g,e);
  if(near)p.near++;
  if(age===null)p.unknownAge++;
  else if(age>=240){p.aged++;if(near)p.agedNear++;}
 }
 return p;
}
function waveCarry(trace=[]){
 const samples=[], groups=new Map();
 for(const q of trace){
  if(q?.event==='lab-carry'&&i(q.tick)&&samples.length<121)samples.push(q);
  if(q?.event!=='lab-life'||!i(q.age)||q.age<0||typeof q.type!=='string')continue;
  if(!groups.has(q.type))groups.set(q.type,[]);groups.get(q.type).push(q.age);
 }
 const lifetimes={};
 for(const [kind,v] of groups){
  v.sort((a,b)=>a-b);const m=v.length>>1;
  lifetimes[kind]={n:v.length,median:v.length%2?v[m]:(v[m-1]+v[m])/2,slow:v.filter(x=>x>=240).length};
 }
 return {samples,lifetimes};
}
module.exports={carrySample,waveCarry};
