'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),{chromium}=require('playwright-core');
const M=require('./phase-feel-lure.cjs'),G='https://dumshot.fivehot.workers.dev';
const ext={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.ogg':'audio/ogg'};
const args=process.argv.slice(2),opt={assets:[]};
while(args.length){
 const k=args.shift();a(args[0]&&!args[0].startsWith('--'),'Missing value after '+k);const v=args.shift();
 if(k==='--assets')opt.assets.push(p.resolve(v));else{a(['--html','--plan','--out','--chrome','--shots'].includes(k)&&!opt[k],'Unknown or duplicate flag '+k);opt[k]=p.resolve(v);}
}
a(opt['--html']&&opt['--plan']&&opt['--out']&&opt.assets.length,'Usage: node capture-native-lure.cjs --html FILE --assets ROOT --plan JSON --out NEW_JSON [--chrome PATH] [--shots NEW_DIR]');
a(!fs.existsSync(opt['--out']),'Refusing to overwrite an evidence receipt');
if(opt['--shots'])fs.mkdirSync(opt['--shots'],{recursive:false});
const plan=JSON.parse(fs.readFileSync(opt['--plan'],'utf8')),file=opt['--html'],assets=opt.assets,exe=opt['--chrome'];
a(Array.isArray(plan.cases)&&plan.cases.length&&plan.cases.length<=4,'Plan requires one to four cases');
const keys=new Set(),found=plan.cases.map(j=>{
 const valid=(j.width===414&&j.height===896)||(j.width===320&&j.height===568);
 a(valid&&['1-1','1-2'].includes(j.stage)&&Array.isArray(j.targets)&&j.targets.length>0&&j.targets[0][0]===0&&j.targets.length<=400,'Unsupported stage/device/target plan');
 const tag=j.stage+':'+j.width;a(!keys.has(tag),'Duplicate stage/device');keys.add(tag);
 let last=-1;
 for(const row of j.targets){a(Array.isArray(row)&&row.length===3&&Number.isInteger(row[0])&&row[0]>last&&row[0]<4100&&Number.isFinite(row[1])&&row[1]>=12&&row[1]<=402&&Number.isFinite(row[2])&&row[2]>=12&&row[2]<=668,'Invalid target');last=row[0];}
 a(!j.observeTicks||Array.isArray(j.observeTicks)&&j.observeTicks.length<=16&&j.observeTicks.every(t=>Number.isInteger(t)&&t>=0&&t<4100),'Invalid canvas observation ticks');
 return {w:j.width,h:j.height,id:j.stage,actions:j.targets,observeTicks:j.observeTicks??[],expectedPulses:j.expectedPulses};
});
const key='dumshot-region1-test-v2:dumshot-region-one-fun-preview-1-seed50';
const build=M.build(file,assets);a.equal(build.version,'5.43');

async function run(ctx,j,{idle=false}={}){
 const pge=await ctx.newPage(),errs=[];pge.on('pageerror',e=>errs.push(e.message));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin!==G||r.request().method()!=='GET')return r.abort();
  const rel=decodeURI(u.pathname.slice(1));if(!rel)return r.fulfill({path:file,contentType:ext['.html']});
  if(rel.includes('\\')||rel.split('/').includes('..'))return r.abort();
  const f=[p.dirname(file),...assets].map(x=>p.join(x,rel)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
  return f?r.fulfill({path:f,contentType:ext[p.extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''});
 });
 const seed=build.C.blank();seed.seed=50;
 if(j.id==='1-2')seed.cleared=[build.C.atlasGrow(50,12).items.find(x=>x.n.displayId==='1-1').n.id];
 await ctx.addInitScript(({key,seed})=>{
  localStorage.setItem(key,JSON.stringify(seed));
  const d=CanvasRenderingContext2D.prototype.setLineDash;
  CanvasRenderingContext2D.prototype.setLineDash=function(x){
   if(globalThis.cueField&&x?.length===2&&x[0]===9&&x[1]===9)globalThis.cueLines?.add(globalThis.cueField.tick);
   return d.apply(this,arguments);
  };
 },{key,seed});
 await pge.goto(G+'/',{waitUntil:'domcontentloaded'});
 await pge.evaluate(()=>{
  const start=C.start,step=C.step;globalThis.cueLines=new Set;
  C.step=()=>{};
  C.start=(...xs)=>{const g=start(...xs);if(g){globalThis.cueField=g;g.trace=[];g.rhythmTrace=[];}return g;};
  globalThis.stepUntil=t=>{const g=cueField;while(g.tick<t&&!g.result)step(g,C.TICK);return g.result;};
 });
 if(await pge.locator('#stage').count())await pge.locator('#stage').tap({timeout:8000});
 if(j.id!=='1-1')await pge.locator('[data-node="'+j.id+'"]').tap({timeout:8000});
 await pge.locator('#enter').tap({timeout:8000});await pge.locator('#field').waitFor();
 const fp=await pge.evaluate(()=>({stage:cueField.node.displayId,fingerprint:C.fingerprint(cueField.definition),gear:cueField.hands.map(w=>w.id)}));
 a.deepEqual(fp.gear,['pistol','pistol']);a.equal(fp.stage,j.id);
 const CDP=await ctx.newCDPSession(pge);
 const actions=[];
 if(!idle){
  const box=await pge.locator('#field').boundingBox();a(box);
  const touch=(type,x,y)=>CDP.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:Math.round(box.x+x*box.width/414),y:Math.round(box.y+y*box.height/680),id:1}]});
  const checkpoints=j.observeTicks;
  const ticks=[...new Set([...j.actions.map(x=>x[0]),...checkpoints])].sort((x,y)=>x-y);
  for(const tick of ticks){
   if(await pge.evaluate(t=>stepUntil(t),tick))break;
   if(checkpoints.includes(tick)){
    await pge.evaluate(()=>new Promise(resolve=>{setTimeout(resolve,250);requestAnimationFrame(()=>requestAnimationFrame(resolve));}));
    if(opt['--shots'])await pge.screenshot({path:p.join(opt['--shots'],j.id+'-'+j.w+'-'+tick+'.png')});
   }
   const r=j.actions.find(x=>x[0]===tick);if(!r)continue;
   const [,x,y]=r;
   await touch(actions.length?'touchMove':'touchStart',x,y);
   await pge.waitForFunction(([x,y])=>Math.abs(cueField.targetX-x)<2&&Math.abs(cueField.targetY-y)<2,[x,y],{timeout:5000});
   actions.push(await pge.evaluate(()=>[cueField.tick,cueField.targetX,cueField.targetY]));
  }
  // Keep the finger down until native end, as in the original capture.
 }
 const observed=await pge.evaluate(()=>{stepUntil(4100);return {result:cueField.result??'timed-out',tick:cueField.tick,hp:cueField.hp,kills:cueField.kills,earned:cueField.earned,paintedAt:[...cueLines],events:cueField.rhythmTrace.filter(x=>['tell','fire','dodge','pulse'].includes(x.event))};});
 if(!idle){
  await CDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  if(j.observeTicks.length)a(observed.paintedAt.length>=1,'No actual rendered dashed warning lines on field');
  if(Number.isInteger(j.expectedPulses))a.equal(observed.events.filter(x=>x.event==='pulse').length,j.expectedPulses);
 }else a.equal(observed.events.filter(x=>x.event==='pulse').length,0,'No-touch awarded pocket bonus, without judging win/loss');
 a.deepEqual(errs,[]);
 return {stage:j.id,deviceWidth:j.w,deviceHeight:j.h,seed:50,fingerprint:fp.fingerprint,actions,native:observed};
}
(async()=>{
 const B=await chromium.launch({headless:true,executablePath:exe,args:['--no-sandbox','--disable-gpu']});
 try{
  const cases=[];
  for(const j of found){
   const ctx=await B.newContext({viewport:{width:j.w,height:j.h},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
   try{cases.push(await run(ctx,j));console.error(j.id+'/'+j.w+' native touch recorded');}finally{await ctx.close();}
  }
  const idle=[];
  for(const id of plan.captureIdle===true?['1-1','1-2']:[]){
   const j={id,w:414,h:896};
   const ctx=await B.newContext({viewport:{width:j.w,height:j.h},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
   try{idle.push(await run(ctx,j,{idle:true}));console.error(j.id+' no-touch recorded');}finally{await ctx.close();}
  }
  const receipt={sourceVersion:build.version,sourceHtmlSha256:build.html,catalogSha256:build.catalog,captureType:'native-field-touch-v1',captures:cases,...(idle.length?{idleNative:idle}:{})};
  fs.writeFileSync(opt['--out'],JSON.stringify(receipt,null,1)+'\n',{flag:'wx'});
  console.log(JSON.stringify({source:build.html,captures:cases.map(x=>[x.deviceWidth,x.stage,x.actions.length,x.native.result,x.native.tick,x.native.hp,x.native.paintedAt]),idle:idle.map(x=>[x.stage,x.native.result,x.native.tick,x.native.kills])}));
 }finally{await B.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
