'use strict';
const a=require('node:assert/strict');
const mark=(s,from,to,count=1)=>{
 a.equal(s.split(from).length-1,count,'damage probe signature changed: '+from.slice(0,45));
 return s.split(from).join(to);
};
function instrumentDamage(script,experiment=null){
 if(experiment)a(/^\d+-\d+$/.test(experiment.stage)&&
   Array.isArray(experiment.kinds)&&experiment.kinds.length>0&&experiment.kinds.length<=2&&
   new Set(experiment.kinds).size===experiment.kinds.length&&experiment.kinds.every(k=>['contact','projectile'].includes(k))&&
   [0.25,0.5,0.75].includes(experiment.factor)&&Number.isSafeInteger(experiment.throughTick)&&
   experiment.throughTick>=60&&experiment.throughTick<=2400,'invalid damage counterfactual');
 const apply=(expr,meta)=>'g.hp-=labDamage(g,('+expr+'),'+meta+');';
 const zone='t.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor';
 const projectile='playerDamage*g.stats.armor';
 const contact='(g.definition?.design?.balance==="horde-v1"?Math.max(2,e.damage*.3):e.damage)*st.armor';
 const poison='z.damage*t*st.armor';
 let s=mark(script,'g.hp-='+zone+';',apply(zone,'{kind:"zone",source:t.id}'));
 s=mark(s,'g.hp-='+projectile+';',apply(projectile,'{kind:"projectile",source:b.source,shotId:b.id}'));
 s=mark(s,'g.hp-='+contact+';',apply(contact,'{kind:"contact",source:e.uid,spawnIndex:e.labSpawnIndex,enemyType:e.type}'),2);
 s=mark(s,'g.hp-='+poison+';',apply(poison,'{kind:"poison",source:labPoisonSources.get(z)}'));
 s=mark(s,'if(b.poison)g.poison.push({remaining:2,damage:b.poison});','if(b.poison){g.poison.push({remaining:2,damage:b.poison});labPoisonSources.set(g.poison.at(-1),b.source);}');
 return `
const labPoisonSources=new WeakMap();
const labDamageExperiment=${JSON.stringify(experiment)};
function labDamage(g,delta,info){
 if(labDamageExperiment&&g.node?.displayId===labDamageExperiment.stage&&g.tick<=labDamageExperiment.throughTick&&labDamageExperiment.kinds.includes(info.kind))delta*=labDamageExperiment.factor;
 if(g.trace&&Number.isFinite(delta)&&delta>0&&g.hp>0)g.trace.push({event:"lab-damage",tick:g.tick,x:g.x,y:g.y,hpRemoved:Math.min(g.hp,delta),...info});
 return delta;
}
`+s;
}
const round=v=>Math.round(v*100)/100;
function summarizeDamage(trace,{tickWindow=60}={}){
 a(Number.isSafeInteger(tickWindow)&&tickWindow>0,'positive tick window required');
 const events=trace.filter(e=>e.event==='lab-damage'&&Number.isInteger(e.tick)&&e.tick>=0&&Number.isFinite(e.hpRemoved)&&e.hpRemoved>0);
 const sources=new Map(),windows=new Map();let total=0;
 for(const e of events){
  const source=typeof e.source==='string'&&e.source.length<=110?e.source:'unknown',kind=e.kind;
  const spawnIndex=Number.isInteger(e.spawnIndex)?e.spawnIndex:null;
  const key=JSON.stringify([kind,source,spawnIndex]);
  const q=sources.get(key)??{kind,source,spawnIndex,enemyType:e.enemyType??null,hpRemoved:0,hits:0};
  q.hpRemoved+=e.hpRemoved;q.hits++;sources.set(key,q);
  const fromTick=Math.floor(e.tick/tickWindow)*tickWindow;
  const w=windows.get(fromTick)??{fromTick,toTick:fromTick+tickWindow-1,hpRemoved:0,hits:0};
  w.hpRemoved+=e.hpRemoved;w.hits++;windows.set(fromTick,w);total+=e.hpRemoved;
 }
 const top=set=>[...set.values()].sort((a,b)=>b.hpRemoved-a.hpRemoved).slice(0,10).map(q=>({...q,hpRemoved:round(q.hpRemoved)}));
 return {totalHpRemoved:round(total),events:events.length,sources:top(sources),windows:top(windows)};
}
// The former proximity estimate could attribute a projectile's whole burst
// to nearby mobs. Spatial repair needs proof that the cohort actually hit.
function contactPressure(trace,{tickWindow=60,limit=8}={}){
 a(Number.isSafeInteger(tickWindow)&&tickWindow>0,'positive tick window required');
 a(Number.isSafeInteger(limit)&&limit>=0&&limit<=8,'contact pressure limit is 0–8');
 const windows=new Map();
 for(const e of trace){
  if(e.event!=='lab-damage'||e.kind!=='contact'||!Number.isSafeInteger(e.tick)||e.tick<0||
    !Number.isSafeInteger(e.spawnIndex)||e.spawnIndex<0||!Number.isFinite(e.hpRemoved)||e.hpRemoved<=0)continue;
  const key=Math.floor(e.tick/tickWindow);
  const w=windows.get(key)??{tick:0,sources:new Map()};
  w.tick=Math.max(e.tick,w.tick);
  w.sources.set(e.spawnIndex,(w.sources.get(e.spawnIndex)??0)+e.hpRemoved);
  windows.set(key,w);
 }
 return [...windows.values()].filter(w=>w.sources.size>=2).map(w=>{
  const sources=[...w.sources].sort(([ia,a],[ib,b])=>b-a||ia-ib).slice(0,5);
  return {tick:w.tick,spawnIndexes:sources.map(([i])=>i).sort((a,b)=>a-b),weight:round(sources.reduce((n,[,v])=>n+v,0))};
 }).sort((a,b)=>b.weight-a.weight||a.tick-b.tick).slice(0,limit);
}
module.exports={instrumentDamage,summarizeDamage,contactPressure};
