'use strict';
// Opt-in, nonmutating probe for an already resolved Lab preview. No changes to blast/FX behavior.
const a=require('node:assert/strict');
function instrument(source,{render=false}={}){
 const bridgeBoundary="\nconst labBridge=(()=>";
 a.equal(source.split(bridgeBoundary).length,2,"Unknown blast hook anchor: core/pack boundary");
 const at=source.indexOf(bridgeBoundary),bridge=source.slice(at);source=source.slice(0,at);
 const sub=(from,to)=>{a.equal(source.split(from).length,2,'Unknown blast hook anchor: '+from.slice(0,75));source=source.replace(from,()=>to);};
 const expr=(event,payload,kind)=>'g.labBlastWitness?.("'+event+'",g,"'+kind+'",o,'+payload+');';
 const native='g.barrelBlasts=(g.barrelBlasts||0)+1;emitFX(g,"death",q.x,q.y,{size:cfg.radius*2.25,life:.30});';
 sub(native,'g.barrelBlasts=(g.barrelBlasts||0)+1;'+expr('open','q','barrel')+'const labBWNative=g.fxId;emitFX(g,"death",q.x,q.y,{size:cfg.radius*2.25,life:.30});'+expr('fx','g.fxId!==labBWNative?g.fx.at(-1):null','barrel'));
 const target='e.hp-=cfg.damage*(1-.35*d/cfg.radius);e.flash=.115';
 sub(target,'const labBWBefore=e.hp;'+target+';'+expr('hp','{e,before:labBWBefore,after:e.hp}','barrel'));
 // These are runtime-expanded core functions, not the escaped source factory kept in the bridge.
 const profile='labOLog(g,"blast",o,{x:q.x,y:q.y});\n  emitFX(g,"death",q.x,q.y,{size:p.radius*2.25,life:.3});';
 sub(profile,'labOLog(g,"blast",o,{x:q.x,y:q.y});'+expr('open','q','profile')+'const labBWProfile=g.fxId;\n  emitFX(g,"death",q.x,q.y,{size:p.radius*2.25,life:.3});'+expr('fx','g.fxId!==labBWProfile?g.fx.at(-1):null','profile'));
 const pHit='before=e.hp;e.hp-=amount;e.flash=.115;m.enemyDamage+=Math.min(before,amount);';
 sub(pHit,pHit+expr('hp','{e,before,after:e.hp}','profile'));
 source+=bridge;
 if(render){
  const paint='fxFrame(ctx,combatFX.death,i,-w/2,-w/2,w,"death");';
  sub(paint,paint+'g.labBlastWitness?.("draw",g,null,null,{id:f.id,ctx,size:w,ready:imageReady(combatFX.death.im)});');
 }
 return source;
}
function observer(){
 const blasts=[],open=new WeakMap(),frames=new Map();
 const round=n=>+n.toFixed(6);
 function event(type,g,kind,origin,data){
  if(type==='draw'){
   const e=frames.get(data.id),ctx=data.ctx;
   if(!e||e.fx.paintedAt!==null||!data.ready||!(ctx.globalAlpha>0))return;
   const t=ctx.getTransform(),r=(Math.hypot(t.a,t.b)+Math.hypot(t.c,t.d))*data.size/4;
   if(t.e+r<0||t.e-r>=ctx.canvas.width||t.f+r<0||t.f-r>=ctx.canvas.height)return;
   e.fx.paintedAt=g.tick;return;
  }
  if(type==='open'){
   const e={tick:g.tick,kind,id:origin.labObjectId??origin.id??origin.col+','+origin.row,x:round(data.x),y:round(data.y),
    fx:{id:null,paintedAt:null},hits:[]};
   blasts.push(e);open.set(origin,e);return;
  }
  const e=open.get(origin);if(!e||e.tick!==g.tick||e.kind!==kind)throw Error('Blast evidence after wrong source or tick');
  if(type==='fx'){
   if(Number.isSafeInteger(data?.id)&&data.kind==='death'&&Math.abs(data.x-e.x)<1e-6&&Math.abs(data.y-e.y)<1e-6){
    if(frames.has(data.id))throw Error('Repeated blast FX id');
    e.fx.id=data.id;frames.set(data.id,e);
   }
  }else if(type==='hp'){
   if(!Number.isFinite(data.before)||!Number.isFinite(data.after)||data.before<=0||data.after>=data.before)return;
   e.hits.push({id:data.e.uid??data.e.id??null,type:data.e.type,before:round(data.before),after:round(data.after),
    hpRemoved:round(Math.min(data.before,data.before-data.after)),killed:data.after<=0});
  }
 }
 function read(){
  return {summary:{blasts:blasts.length,emitted:blasts.filter(x=>x.fx.id!==null).length,painted:blasts.filter(x=>x.fx.paintedAt!==null).length,
    damaging:blasts.filter(x=>x.hits.length).length,emptyFx:blasts.filter(x=>x.fx.id!==null&&!x.hits.length).length,unknownFx:blasts.filter(x=>x.fx.id===null).length,
    hitEnemies:blasts.reduce((n,x)=>n+x.hits.length,0),kills:blasts.reduce((n,x)=>n+x.hits.filter(y=>y.killed).length,0),
    hpRemoved:round(blasts.reduce((n,x)=>n+x.hits.reduce((z,y)=>z+y.hpRemoved,0),0))},blasts:structuredClone(blasts)};
 }
 return {event,read};
}
module.exports={instrument,observer};
