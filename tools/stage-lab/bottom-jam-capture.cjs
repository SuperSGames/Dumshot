'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash,randomUUID}=require('node:crypto'),{parseArgs}=require('node:util');
const {loadSource,describe,describeFrom,check,WINDOW}=require('./bottom-jam-check.cjs');
const {moveArc}=require('./playcheck-input.cjs');
const ROOT=path.resolve(__dirname,'../..'),MAX_TICKS=5400,MAX_WINDOWS=4;
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=p=>fs.readFileSync(p,'utf8');
const u=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
const finite=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const frame=g=>({tick:g.tick,x:g.x,y:g.y,distance:g.distance,slideSide:g.slideSide??0});

function findWindow(){
 let head=null,targets=[];
 return ({before,after,target,arena,active})=>{
  const eligible=active===true&&target.length===2&&finite(target[0],0,414)&&finite(target[1],0,549.9999)&&before.tick+1===after.tick&&after.tick<arena&&
    before.y>=650&&after.y>650&&before.distance===after.distance&&!before.result&&!after.result;
  if(!eligible){head=null;targets=[];return null;}
  if(!head)head={...frame(before),speed:before.speed};
  targets.push([...target]);
  if(targets.length<WINDOW)return null;
  const record={start:head,knownEnd:frame(after),targets};
  head=null;targets=[];
  return record;
 };
}

function putExclusive(output,witness){
 const temp=output+'.tmp-'+randomUUID();
 try{
  fs.writeFileSync(temp,JSON.stringify(witness,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});
  fs.linkSync(temp,output); // atomic publication without replacing an existing witness
 }finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
}

function capture({baseRoot=ROOT,planFile,jobNumber=1,output,candidateRoot,candidateFile,maxTicks=MAX_TICKS}){
 assert(typeof planFile==='string'&&typeof output==='string','--plan and --out are required');
 assert(u(jobNumber,1,120)&&u(maxTicks,1,MAX_TICKS),'Expected job 1..120 and max-ticks 1..5400');
 assert(!fs.existsSync(output),'Witness output already exists; use a new path');
 const plan=JSON.parse(read(planFile)),job=plan?.jobs?.[jobNumber-1];
 assert(plan.schema===1&&Array.isArray(plan.jobs)&&job&&typeof job.stage==='string'&&/^[1-9]\d{0,2}-[1-9]\d{0,2}$/.test(job.stage)&&
    typeof job.save==='string'&&plan.saves&&Object.hasOwn(plan.saves,job.save)&&typeof plan.saves[job.save]==='string','Invalid playcheck plan or job');
 assert(['authored','route','arc'].includes(job.input),'active-input-required');
 assert(job.maxTicks===undefined||u(job.maxTicks,1,MAX_TICKS),'Invalid plan tick cap');
 assert(job.input==='route'||job.route===undefined,'route is only allowed with route input');
 const savePath=path.resolve(path.dirname(planFile),plan.saves[job.save]),saveRaw=read(savePath),doc=JSON.parse(saveRaw),raw=doc?.state??doc;
 assert(raw&&u(raw.seed,0,2147483647)&&Array.isArray(raw.hands)&&raw.hands.length===2&&Array.isArray(raw.cleared)&&raw.skills&&typeof raw.skills==='object','Invalid native game save');
 const E=loadSource(baseRoot),{C}=E,chapter=Number(job.stage.split('-')[0]);
 const maxChapter=Math.ceil(Math.max(0,...Object.keys(C.stageData).filter(k=>/^\d+-[0-4]$/.test(k)).map(k=>Number(k.split('-')[0])))/10);
 assert(chapter<=maxChapter,'Stage is not in this build');
 const n=C.atlasGrow(raw.seed,0,0,chapter).regions[chapter-1].records.find(x=>x.n.displayId===job.stage)?.n;
 assert(n&&C.stageData[n.id],'Unknown stage on the saved map');
 const {identity:baseline,def}=describeFrom(E,n.id),g=C.start(C.migrate(raw),'stage',n);
 const scope='observed active playcheck bottom-camera witness only';
 if(!g)return {outcome:'not-reachable',scope,ticks:0,windowsChecked:0};
 assert(C.fingerprint(g.definition)===baseline.fingerprint,'Actual stage definition changed');
 g.labNoFX=true;
 const limit=Math.min(maxTicks,job.maxTicks??Math.ceil((def.duration+45)/C.TICK)),route=job.input==='authored'?def.route:job.input==='route'?job.route:null;
 if(job.input!=='arc')assert(Array.isArray(route)&&route.length>0&&route.length<=601&&route.every((p,i)=>Array.isArray(p)&&p.length===3&&
    u(p[0],0,8100)&&(i?p[0]>route[i-1][0]:p[0]===0)&&finite(p[1],12,402)&&finite(p[2],12,668))&&(job.input!=='route'||route.at(-1)[0]<(job.maxTicks??MAX_TICKS)),'Invalid drag route');
 if(job.input==='route')assert(route.some((p,i)=>i&&(p[1]!==route[0][1]||p[2]!==route[0][2])),'active-input-required');
 const candidateDefinition=candidateFile?JSON.parse(read(candidateFile)):undefined;
 const sourceHash={saveSha256:sha(saveRaw),inputSha256:sha(JSON.stringify({job,limit,route,control:sha(read(require.resolve('./playcheck-input.cjs')))}))};
 const window=findWindow();
 let cursor=0,windowsChecked=0,lastRejected=null,driven=false;
 for(;g.tick<limit&&!g.result&&g.tick+1<g.arenaTick&&windowsChecked<MAX_WINDOWS;){
  const oldX=g.targetX,oldY=g.targetY;
  if(route){
   while(route[cursor+1]&&route[cursor+1][0]<=g.tick)cursor++;
   [,g.targetX,g.targetY]=route[cursor];
  }else if(g.tick%15===0)[g.targetX,g.targetY]=moveArc(C,g);
  const target=[g.targetX,g.targetY];
  if(target[0]!==oldX||target[1]!==oldY)driven=true;
  const before={...frame(g),speed:g.stats.speed,result:g.result};
  C.step(g,C.TICK);
  const clip=window({before,after:{...frame(g),result:g.result},target,arena:g.arenaTick,active:driven});
  if(!clip)continue;
  windowsChecked++;
  const witness={schema:1,node:n.id,baseline,candidate:baseline,...clip};
  // Reproject the observed start and input on the same source before any file is saved.
  const verified=check({baseRoot,candidateRoot:baseRoot,witness});
  if(verified.outcome!=='fail'||verified.reason!=='same-drag-still-pins-camera'){lastRejected=verified.reason;continue;}
  const candidate=candidateRoot||candidateDefinition?describe(candidateRoot??baseRoot,n.id,candidateDefinition).identity:baseline;
  putExclusive(output,{...witness,candidate,capture:{scope,stage:job.stage,input:job.input,ticks:g.tick,...sourceHash}});
  return {outcome:'captured',scope,ticks:g.tick,windowsChecked,stage:job.stage,node:n.id,startTick:clip.start.tick,endTick:clip.knownEnd.tick,baseline,candidate};
 }
 return {outcome:'no-verified-witness',scope,ticks:g.tick,windowsChecked,lastRejected,ended:g.result??(g.tick+1>=g.arenaTick?'camera-lock':'bounded-open')};
}

if(require.main===module){
 try{
  const {values:v}=parseArgs({options:{plan:{type:'string'},job:{type:'string'},out:{type:'string'},'max-ticks':{type:'string'},'base-root':{type:'string'},'candidate-root':{type:'string'},'candidate-definition':{type:'string'}}});
  console.log(JSON.stringify(capture({baseRoot:v['base-root'],planFile:v.plan,jobNumber:Number(v.job??1),output:v.out,maxTicks:Number(v['max-ticks']??MAX_TICKS),candidateRoot:v['candidate-root'],candidateFile:v['candidate-definition']})));
 }catch(error){console.log(JSON.stringify({outcome:'indeterminate',reason:error.message}));process.exitCode=2;}
}
module.exports={capture,findWindow};
