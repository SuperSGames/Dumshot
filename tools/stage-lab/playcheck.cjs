'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto'),{loadCore,root}=require('../stage-core.cjs');
const {moveArc}=require('./playcheck-input.cjs');
const LIMITS={jobs:120,perRun:30,ticks:5400,route:601}, SCHEMA=1;
const stageId=/^[1-9]\d{0,2}-[1-9]\d{0,2}$/;
const validSave=/^[a-zA-Z0-9_-]{1,40}$/;
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const file=p=>fs.readFileSync(p,'utf8');
const own=(o,k)=>Object.hasOwn(o,k);
const u=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const point=(x,y)=>Number.isFinite(x)&&x>=12&&x<=402&&Number.isFinite(y)&&y>=12&&y<=668;

function runtime(){
 const html=file(path.join(root,'index.html')),prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 const references=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[a-zA-Z0-9_-]+\.js)"\s*><\/script>/g)].map(x=>x[1]);
 if(html.includes('const catalog506=globalThis.DumshotCatalog506;'))assert(references.length>0,'Published catalog asset paths are not supported');
 const entries=[],assets=[];
 for(const rel of references){
  const raw=file(path.join(root,rel)),body=raw.trimEnd();
  assert(body.startsWith(prefix)&&body.endsWith(');'),'Unsupported stage catalog asset format');
  const rows=JSON.parse(body.slice(prefix.length,-2));assert(Array.isArray(rows),'Invalid stage catalog asset');
  for(const row of rows)entries.push(row);
  assets.push([rel,sha(raw)]);
 }
 let C;const old=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 try{
  delete globalThis.DumshotCatalog506;
  if(assets.length)globalThis.DumshotCatalog506=entries;
  C=loadCore(html);
 }finally{
  delete globalThis.DumshotCatalog506;
  if(old)Object.defineProperty(globalThis,'DumshotCatalog506',old);
 }
 if(assets.length)assert(C.playtestHasCatalog,'Published stage catalog failed its own engine checks');
 const engine=digest([sha(html),assets,sha(file(require.resolve('../stage-core.cjs'))),sha(file(__filename)),sha(file(require.resolve('./playcheck-input.cjs'))),process.version,process.versions.v8,process.arch]);
 return {C,engine};
}

function prepare(planPath){
 const plan=JSON.parse(file(planPath));assert(plan?.schema===SCHEMA&&plain(plan.saves)&&Array.isArray(plan.jobs),'Expected schema 1 plan with saves and jobs');
 assert(plan.jobs.length>0&&plan.jobs.length<=LIMITS.jobs,'Plan requires 1..120 jobs');
 const {C,engine}=runtime(),loaded=new Map(),stages=new Map(),inputs=new Set([fs.realpathSync(planPath)]);
 const maxChapter=Math.ceil(Math.max(0,...Object.keys(C.stageData).filter(k=>/^\d+-[0-4]$/.test(k)).map(k=>Number(k.split('-')[0])))/10);
 for(const j of plan.jobs){
  assert(plain(j)&&typeof j.stage==='string'&&stageId.test(j.stage)&&typeof j.save==='string'&&validSave.test(j.save)&&own(plan.saves,j.save),'Invalid stage or save label');
  assert(['authored','idle','route','arc'].includes(j.input),'Input must be authored, idle, route, or arc');
  assert(j.maxTicks===undefined||(u(j.maxTicks,LIMITS.ticks)&&j.maxTicks>0),'maxTicks must be 1..5400');
  assert(j.input==='route'||j.route===undefined,'route is only allowed with route input');
  if(loaded.has(j.save))continue;
  const access=plan.saves[j.save];assert(typeof access==='string'&&access.length>0,'Expected JSON save path');
  const resolved=fs.realpathSync(path.resolve(path.dirname(planPath),access)),raw=file(resolved),doc=JSON.parse(raw),state=plain(doc)&&own(doc,'state')?doc.state:doc;
  assert(plain(state)&&u(state.seed,2147483647)&&Array.isArray(state.hands)&&state.hands.length===2&&Array.isArray(state.cleared)&&plain(state.skills),'Expected a native game save with seed, hands, cleared and skills');
  inputs.add(resolved);const hash=sha(raw);loaded.set(j.save,{state:C.migrate(state),hash});
 }
 const jobs=plan.jobs.map(j=>{
  const {state,hash}=loaded.get(j.save),chapter=Number(j.stage.split('-')[0]),key=state.seed+'|'+chapter;
  assert(chapter<=maxChapter,'Stage is not in this build: '+j.stage);
  if(!stages.has(key))stages.set(key,new Map(C.atlasGrow(state.seed,0,0,chapter).regions[chapter-1].records.map(x=>[x.n.displayId,x.n])));
  const node=stages.get(key).get(j.stage);assert(node,'Unknown stage on the saved map: '+j.stage);
  const def=C.stageData[node.id];assert(def,'Stage is not in this build: '+j.stage);
  const maxTicks=j.maxTicks??Math.min(LIMITS.ticks,Math.ceil((def.duration+45)/C.TICK));
  const route=j.input==='authored'?def.route:j.input==='route'?j.route:null;
  if(j.input==='authored'||j.input==='route')assert(Array.isArray(route)&&route.length>0&&route.length<=LIMITS.route&&route.every((r,i)=>Array.isArray(r)&&r.length===3&&u(r[0],8100)&&(i?r[0]>route[i-1][0]:r[0]===0)&&point(r[1],r[2]))&&(j.input!=='route'||route.at(-1)[0]<maxTicks),'Invalid drag route');
  if(j.input==='route')assert(route.some((r,i)=>i>0&&(r[1]!==route[0][1]||r[2]!==route[0][2])),'Use idle for stationary input');
  const id=digest({node,definition:digest(def),hash,input:j.input,route,maxTicks});
  return {id,stage:j.stage,save:j.save,input:j.input,route,maxTicks,state,node};
 });
 assert.equal(jobs.length,new Set(jobs.map(j=>j.id)).size,'Plan contains duplicate trials');
 const signature=digest([SCHEMA,engine,jobs.map(j=>[j.id,j.save,j.stage])]);
 return {C,engine,signature,jobs,inputs};
}

function trial(C,j){
 const info={stage:j.stage,save:j.save,input:j.input};
 const g=C.start(structuredClone(j.state),'stage',j.node);
 if(!g)return {...info,result:'not-reachable'};
 g.labNoFX=true;g.trace=[];
 let cursor=0,pin=0,minHp=g.hp,turns=0;
 const jams=[],largestHits=[];
 while(g.tick<j.maxTicks&&!g.result){
  let target=null;
  if(j.route){while(j.route[cursor+1]&&j.route[cursor+1][0]<=g.tick)cursor++;target=j.route[cursor].slice(1);}
  if(j.input==='arc'&&g.tick%15===0)target=moveArc(C,g);
  if(target&&(target[0]!==g.targetX||target[1]!==g.targetY)){[g.targetX,g.targetY]=target;turns++;}
  const x=g.x,y=g.y,hp=g.hp,distance=g.distance,projectiles=g.threats.hit,zones=g.threats.zoneHits??0,from=g.trace.length;
  C.step(g,C.TICK);minHp=Math.min(minHp,g.hp);
  if(j.input!=='idle'&&Math.hypot(g.x-g.targetX,g.y-g.targetY)>40&&Math.hypot(g.x-x,g.y-y)<.5&&Number.isFinite(C.wallHit(g,g.x,g.y,g.targetX,g.targetY,12)))pin++;else pin=0;
  if((pin===60||pin%240===0&&pin>0)&&jams.length<12)jams.push({tick:g.tick,x:Math.round(g.x),y:Math.round(g.y),scrolling:g.distance!==distance});
  if(hp-g.hp>.5){
   const hit={tick:g.tick,loss:+(hp-g.hp).toFixed(2),kind:g.threats.hit>projectiles?'projectile':(g.threats.zoneHits??0)>zones?'zone':'contact-or-effect',sources:g.trace.slice(from).filter(x=>x.event==='hit').map(x=>x.source).slice(0,6)};
   largestHits.push(hit);largestHits.sort((a,b)=>b.loss-a.loss||a.tick-b.tick);largestHits.splice(3);
  }
 }
 return {...info,result:g.result??'bounded-open',ticks:g.tick,seconds:+(g.tick*C.TICK).toFixed(2),kills:g.kills,scheduled:g.definition.spawns.length,spawned:g.spawnIndex,hp:+g.hp.toFixed(2),minHp:+minHp.toFixed(2),escaped:g.escaped,turns,jams,largestHits};
}

function atomic(target,value){
 const tmp=target+'.tmp-'+randomUUID();
 try{
  fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});
  fs.renameSync(tmp,target);
 }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}

function run(planPath,checkpoint,maxNew=4){
 assert(typeof planPath==='string'&&typeof checkpoint==='string','Usage: node tools/stage-lab/playcheck.cjs PLAN CHECKPOINT [MAX_NEW_JOBS=4]');
 assert(u(maxNew,LIMITS.perRun),'Max new jobs must be 0..30');
 const {C,engine,signature,jobs,inputs}=prepare(path.resolve(planPath));
 const target=path.join(fs.realpathSync(path.dirname(path.resolve(checkpoint))),path.basename(checkpoint));
 assert(!inputs.has(target)&&!inputs.has(target+'.lock'),'Output and lock must not overwrite input');
 const lock=target+'.lock';
 let fd;
 try{fd=fs.openSync(lock,'wx',0o600);}catch(e){if(e.code==='EEXIST')throw Error('Checkpoint is locked; verify the prior process is stopped before removing its .lock file');throw e;}
 try{
  fs.writeFileSync(fd,String(process.pid)+'\n');
  let saved;
  try{
   assert(!fs.lstatSync(target).isSymbolicLink(),'Checkpoint cannot be a symbolic link');
   saved=JSON.parse(file(target));
  }catch(e){if(e.code!=='ENOENT')throw e;saved={schema:SCHEMA,signature,rows:[]};}
  assert(saved?.schema===SCHEMA&&saved.signature===signature,'Checkpoint has different inputs or engine; choose a new file');
  assert(Array.isArray(saved.rows)&&saved.rows.length<=jobs.length,'Invalid checkpoint rows');
  for(const [i,r] of saved.rows.entries()){
   assert(r?.id===jobs[i].id&&plain(r.value)&&r.checksum===digest([r.id,r.value])&&['won','lost','bounded-open','not-reachable'].includes(r.value.result),'Invalid checkpoint row checksum or order');
  }
  const reused=saved.rows.length;let simulated=0;
  while(saved.rows.length<jobs.length&&saved.rows.length-reused<maxNew){
   const j=jobs[saved.rows.length],value=trial(C,j);
   if(value.result!=='not-reachable')simulated++;
   saved.rows.push({id:j.id,value,checksum:digest([j.id,value])});
   atomic(target,saved);
  }
  return {scope:'focused playcheck; not strict or final certification',engine,signature,reused,ran:saved.rows.length-reused,simulated,remaining:jobs.length-saved.rows.length,rows:saved.rows};
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}

module.exports={run};
if(require.main===module){
 try{
  const [plan,checkpoint,cap='4']=process.argv.slice(2);
  assert(/^\d+$/.test(cap),'Max new jobs must be 0..30');
  console.log(JSON.stringify(run(plan,checkpoint,Number(cap))));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
