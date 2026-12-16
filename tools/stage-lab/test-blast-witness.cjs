'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{test}=require('node:test');
const f=p.join(__dirname,'blast-witness.cjs');
function moduleUnderTest(){a.ok(fs.existsSync(f),'no isolated blast witness yet');return require(f);}
function session(opt){const w=moduleUnderTest();return {w,o:w.observer(opt)};}
test('empty spectacle and damaging blast with same tick/positions remain distinct',()=>{
 const {w,o}=session(),g={tick:42},a0={labObjectId:'same-tick-A'},b={col:3,row:4};const ctx={canvas:{width:828,height:1360},globalAlpha:1,getTransform:()=>({a:2,b:0,c:0,d:2,e:50,f:50})};
 o.event('open',g,'profile',a0,{x:25,y:45});o.event('fx',g,'profile',a0,{id:8,kind:'death',x:25,y:45});
 o.event('open',g,'barrel',b,{x:25,y:45});o.event('fx',g,'barrel',b,{id:9,kind:'death',x:25,y:45});
 o.event('hp',g,'barrel',b,{e:{uid:'first',type:'runner'},before:9,after:-44});
 o.event('hp',g,'barrel',b,{e:{uid:'next',type:'runner'},before:26,after:19});
 o.event('draw',g,null,null,{id:999,f:{x:25,y:45},ready:true,ctx,size:10});
 o.event('draw',g,null,null,{id:8,ready:false,ctx,size:10});
 o.event('draw',g,null,null,{id:9,ready:true,ctx,size:10});
 const v=o.read();
 a.deepEqual(v.summary,{blasts:2,emitted:2,painted:1,damaging:1,emptyFx:1,unknownFx:0,hitEnemies:2,kills:1,hpRemoved:16});
 a.equal(v.blasts[0].fx.paintedAt,null);a.equal(v.blasts[1].fx.paintedAt,42);
 a.equal(v.blasts[1].hits[0].hpRemoved,9,'exclude overkill from damage ledger');
});
test('sprite offscreen, alpha zero, suppressed FX cannot count as painted',()=>{
 const {o}=session(),g={tick:17};let src={col:1,row:5};
 o.event('open',g,'barrel',src,{x:495,y:500});
 o.event('fx',g,'barrel',src,{id:7,kind:'death',x:495,y:500});
 const ctx={canvas:{width:828,height:1360},globalAlpha:1,getTransform:()=>({a:2,b:0,c:0,d:2,e:990,f:1000})};
 o.event('draw',g,null,null,{id:7,ready:true,ctx,size:10});
 ctx.globalAlpha=0;ctx.getTransform=()=>({a:2,b:0,c:0,d:2,e:4,f:4});
 o.event('draw',g,null,null,{id:7,ready:true,ctx,size:10});
 a.equal(o.read().summary.painted,0);
 src={labObjectId:2};o.event('open',g,'profile',src,{x:0,y:0});o.event('fx',g,'profile',src,null);
 a.equal(o.read().summary.unknownFx,1);
});
test('unknown blast core never guesses unsupported anchors',()=>{
 const {instrument}=moduleUnderTest();a.throws(()=>instrument('function explodeBarrel(g,first){}'),/hook anchor/);
});
