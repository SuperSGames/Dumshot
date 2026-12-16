'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const {loadCore,root}=require('../stage-core.cjs');
function acquire(html,assetRoot){
 const names=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)"\s*><\/script>/g)].map(m=>m[1]);
 A.equal(names.length,6);A.equal(new Set(names).size,6);
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 return names.map(name=>{
  const raw=fs.readFileSync(p.join(assetRoot,name)),s=raw.toString('utf8').trimEnd();
  A(s.startsWith(prefix)&&s.endsWith(');'),'unknown catalog format');
  const rows=JSON.parse(s.slice(prefix.length,-2));
  return {name,rows,hash:hash(raw)};
 });
}
function openCore(html,catalog){
 const prev=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 try{
  Object.defineProperty(globalThis,'DumshotCatalog506',{configurable:true,writable:true,value:catalog.flatMap(x=>x.rows)});
  const C=loadCore(html);A(/^5\.(43|44|45|46|47)$/.test(C.version),'Unsupported test-engine version: '+C.version);A(C.playtestHasCatalog);
  A.equal(typeof C.lureLanes,'function');A.equal(typeof C.verificationStart,'function');
  return C;
 }finally{delete globalThis.DumshotCatalog506;if(prev)Object.defineProperty(globalThis,'DumshotCatalog506',prev);}
}
const opts=[{after:18,hold:55,side:1,range:155,lure:9},{after:30,hold:98,side:-1,range:155,lure:9},{after:24,hold:70,side:1,range:138,lure:8}];
function propose(d,w){
 const i=Number(/^turret-(\d+)$/.exec(w.source)?.[1]), t=d?.turrets?.[i];
 if(!t||!['fan','aimed'].includes(t.fire)||t.aimMode!=='track'||d.design?.lureBeats||!Number.isSafeInteger(w.tick)||!Number.isSafeInteger(w.fireTick)||w.tick<120||w.fireTick-w.tick<26)return null;
 const z=structuredClone(d);
 z.design={...z.design,revision:(z.design?.revision??0)+1,lureBeats:[{id:'first-existing-shot',source:w.source,from:w.tick-24,until:w.fireTick+151,side:w.x<207?-1:1}]};
 return z;
}
function delta(d,v){
 const z=structuredClone(v);
 if(z.design?.revision!==(d.design?.revision??0)+1||!z.design.lureBeats?.length)return false;
 z.design=structuredClone(d.design);
 return JSON.stringify(d)===JSON.stringify(z);
}
function gate(b,c,idle){
 const out=[];
 if(b.result!=='won'||c.result!==b.result)out.push('not-a-paired-win');
 if(b.hp-c.hp>8)out.push('hp-drop');
 if(c.tick-b.tick>120)out.push('slower');
 if(c.kills!==b.kills||c.escaped!==b.escaped||c.boss!==b.boss)out.push('battle-drift');
 if(c.coins!==b.coins)out.push('coins-drift');
 if(idle.e.some(x=>x.event==='pulse'))out.push('idle-pulse');
 const good=c.e.filter(x=>x.event==='pulse'&&x.count>=3&&x.kills>=2).some(p=>{
  const forId=k=>c.e.find(x=>x.id===p.id&&x.event===k),t=forId('tell'),f=forId('fire'),d=forId('dodge');
  return t&&f&&d&&t.rays>0&&f.rays>0&&t.tick<f.tick&&f.tick===t.fireTick&&f.tick<=d.tick&&d.tick<=p.tick&&p.tick<=d.till;
 });
 if(!good)out.push('no-causal-pulse');
 return out;
}
function simulate(C,id,d,{bot=null,points=null,idle=false,stop=4000}={}){
 const save=C.blank();save.seed=50;
 const g=C.verificationStart(save,id,d);A(g);
 g.trace=[];g.rhythmTrace=[];g.labNoFX=true;
 let i=0,j=0,boss=false;const exact=[];
 while(!g.result&&g.tick<stop){
  if(!idle){
   while(d.route[i+1]&&d.route[i+1][0]<=g.tick)i++;
   let target=d.route[i].slice(1);
   if(points){while(points[j+1]&&points[j+1][0]<=g.tick)j++;target=points[j].slice(1);}
   if(bot)target=bot(C,g)??target;
   if(!exact.length||exact.at(-1)[1]!==target[0]||exact.at(-1)[2]!==target[1])exact.push([g.tick,...target]);
   [g.targetX,g.targetY]=target;
  }
  C.step(g,C.TICK);
  if(g.bossSpawned)boss=true;
 }
 return {result:g.result,tick:g.tick,hp:+g.hp.toFixed(2),coins:g.earned,kills:g.kills,escaped:g.escaped,boss,e:g.rhythmTrace,points:exact,early:g.trace.filter(e=>e.event==='warning'&&e.tick<660)};
}
function react(opts={},log=[]){
 let hold=0,spot=null,beatId=null;
 return (C,g)=>{
  const def=g.definition, q=def.design.lureBeats?.find(x=>g.tick>=x.from&&g.tick<=x.until);
  if(!q)return null;
  const t=g.turrets.find(x=>x.id===q.source),l=t&&C.lureLanes?.(g,t),s=g.lureState?.[q.id];
  if(spot&&g.tick<hold&&q.id===beatId)return spot;
  if(q.id===beatId||!s||!l?.length||t.fireTick-g.tick>opts.after)return null;
  const candidates=[];
  const clearance=(x,y)=>Math.min(...l.map(v=>C.segmentClearance(v.x-x,v.y-(y-7),v.toX-x,v.toY-(y-7),0)));
  for(const x of [55,76,103,132,155,181,207,234,258,282,309,340,362]){
   for(const shift of [-70,-40,0,40,68]){
    const y=Math.max(85,Math.min(610,g.y+shift)),d=Math.hypot(x-g.x,y-g.y);
    if(d<41||d>opts.range||!C.visibleSegment(g,g.x,g.y,x,y,12))continue;
    const safe=clearance(x,y);if(safe<39)continue;
    const living=g.enemies.filter(z=>z.hp>0&&z.entered&&z.type!=='boss'&&!z.behavior?.screenPattern),near=living.filter(z=>Math.hypot(z.x-x,z.y-y)<230).length;
    candidates.push({x,y,score:safe*.35-d*.30+near*opts.lure+Math.sign(x-g.x)*opts.side*q.side*12,near});
   }
  }
  const pick=candidates.sort((a,b)=>b.score-a.score)[0];
  if(!pick)return null;
  beatId=q.id;spot=[pick.x,pick.y];hold=t.fireTick+opts.hold;
  log.push({id:beatId,begin:g.tick,hold,spot,score:pick.score,near:pick.near});return spot;
 };
}
function main(args=process.argv.slice(2)){
 const [out,...rest]=args;A(out&&rest.length,'Usage: node tools/stage-lab/lure-batch.cjs CHECKPOINT.json [--html FILE] [--assets ROOT] DISPLAY_ID ...');
 let htmlPath=p.join(root,'index.html'),assetRoot=root;const ids=[];
 for(let i=0;i<rest.length;i++){
  if(rest[i]==='--html'||rest[i]==='--assets'){
   const kind=rest[i];A(rest[i+1]&&!rest[i+1].startsWith('--'),'missing '+kind+' value');
   if(kind==='--html')htmlPath=rest[++i];else assetRoot=rest[++i];
  }else{A(/^\d+-\d+$/.test(rest[i]),'unknown display ID '+rest[i]);ids.push(rest[i]);}
 }
 A(ids.length&&new Set(ids).size===ids.length,'specify distinct display IDs');
 const src=fs.readFileSync(htmlPath,'utf8'),catalog=acquire(src,assetRoot),C=openCore(src,catalog);
 const source=hash(src),algorithm=hash(fs.readFileSync(__filename));
 const pins={source,algorithm,loader:hash(fs.readFileSync(require.resolve('../stage-core.cjs'))),catalog:catalog.map(x=>[x.name,x.hash]),seed:50};
 const N=C.atlasGrow(50,180,0,18).items.map(r=>r.n);A.equal(N.length,506);
 const inv=N.map(n=>{const d=C.stageData[n.id];return {id:n.id,label:n.displayId,eligible:Boolean(d?.turrets?.some(t=>['aimed','fan'].includes(t.fire)&&t.aimMode==='track'&&t.startTick<600)&&!d.design?.lureBeats),pattern:d?.design?.pattern,fp:C.fingerprint(d)};});
 const dest=p.resolve(out);
 const saved=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest)):null;
 if(saved)A.deepEqual(saved.pins,pins,'checkpoint inputs changed: leave this file alone and choose a new destination');
 const cache=saved?.results??[];
 const q={pins,version:C.version,inventory:inv,results:cache};

 for(const label of ids){
  const record=inv.find(z=>z.label===label);A(record,label);
  if(q.results.some(r=>r.label===label)){console.log('saved',label);continue;}
  const {id,eligible,fp}=record,d=C.stageData[id];
  const started=performance.now();
  let runs=0;const run=(...a)=>{runs++;return simulate(C,id,...a);};
  const r={...record,attempts:[]};
  if(eligible){
   const probe=run(d,{stop:660});
   for(const w of probe.early.slice(0,3)){
    const c=propose(d,w);if(!c)continue;A(delta(d,c));
    const a={w,candidateFp:C.fingerprint(c),trials:[]};let idle,oldIdle;
    for(const opt of opts){
     const early=run(c,{bot:react(opt),stop:850});
     if(!early.e.some(e=>e.event==='pulse'&&e.kills>=2)){a.trials.push({opt,why:['no-short-pulse'],e:early.e});continue;}
     const points=[...early.points,...d.route.filter(r=>r[0]>early.tick)];
     const enhanced=run(c,{points}),base=run(d,{points});idle??=run(c,{idle:true});
     oldIdle??=run(d,{idle:true});
     const outcome=t=>[t.result,t.tick,t.hp,t.coins,t.kills,t.escaped,t.boss];
     const why=gate(base,enhanced,idle);
     if(JSON.stringify(outcome(idle))!==JSON.stringify(outcome(oldIdle)))why.push('idle-drift');
     const tell=enhanced.e.find(x=>x.event==='tell'),fire=enhanced.e.find(x=>x.event==='fire');
     let held;
     if(!why.length&&tell&&fire){
      const hold=points.filter(row=>row[0]<tell.tick);
      if(hold.length){
       held=run(c,{points:hold,stop:fire.tick+120});
       if(held.e.some(x=>x.event==='pulse'))why.push('held-pulse');
       if(!held.e.some(x=>x.event==='fire'))why.push('held-no-warning-shot');
      }else why.push('held-no-matched-prefix');
     }
     a.trials.push({opt,why,base,enhanced,idle,oldIdle,held});
     if(!why.length&&new Set(a.trials.filter(t=>!t.why.length).map(t=>JSON.stringify(t.enhanced.points))).size>=2){r.candidate=c;break;}
    }
    r.attempts.push(a);if(r.candidate)break;
   }
  }
  r.status=!eligible?'not-applicable':r.candidate?'paired-candidate':'held';
  r.ms=Math.round(performance.now()-started);r.runs=runs;q.results.push(r);
  fs.writeFileSync(dest+'.tmp',JSON.stringify(q,null,1));fs.renameSync(dest+'.tmp',dest);
  console.log(label,fp,r.status,r.ms+'ms',runs,r.attempts.map(a=>a.trials.map(t=>t.why)));
 }
}
module.exports={propose,delta,gate,simulate,main};
if(require.main===module)main();
