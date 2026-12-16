'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),{performance}=require('node:perf_hooks');
const pin='fd3a115f4a3c1ae7ceb0049e338435f295f7b4b0';
const {loadCore,root}=require('../stage-core.cjs');
const {timeline,at,rhythm}=require('./opening-timeline.cjs');
let base,catalog;
function initialize(file,assetRoot){
 base=fs.readFileSync(file,'utf8');
 const git=crypto.createHash('sha1').update('blob '+Buffer.byteLength(base)+'\0').update(base).digest('hex');
 A.equal(git,pin,'untested HTML: no outputs written');
 const names=[...base.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)"\s*><\/script>/g)].map(m=>m[1]);
 A.equal(names.length,6);A.equal(new Set(names).size,6);
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 catalog=names.map(name=>{
  const raw=fs.readFileSync(p.join(assetRoot,name)),s=raw.toString('utf8').trimEnd();
  A(s.startsWith(prefix)&&s.endsWith(');'),'unknown catalog format');
  const rows=JSON.parse(s.slice(prefix.length,-2));
  return {name,rows,sha:sha(raw)};
 });

}
function core(html){
 const prev=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 try{
  Object.defineProperty(globalThis,'DumshotCatalog506',{configurable:true,writable:true,value:catalog.flatMap(x=>x.rows)});
  const C=loadCore(html);A(C.playtestHasCatalog);return C;
 }finally{delete globalThis.DumshotCatalog506;if(prev)Object.defineProperty(globalThis,'DumshotCatalog506',prev);}
}
const stepT=600;
const round=x=>Number(x.toFixed(2)),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const controls={
 left:[[0,207,460],[96,116,390],[236,83,310],[384,164,267],[512,99,370]],
 right:[[0,207,460],[96,298,390],[236,331,310],[384,250,267],[512,315,370]]
};
function classify(g){
 const {tick,kills,peak,lanes,empty,shots,blasts,blastKills,heavy}=g,n=lanes.reduce((x,y)=>x+y,0);
 const f=[];
 if(empty>=tick/2||kills<=3&&peak<=2)f.push('quiet');
 if(peak>=10)f.push('crowd');
 if(n>=6&&Math.max(...lanes)/n>=.66)f.push('one-side');
 if(shots>=9)f.push('fire');
 if(blasts>=1&&blastKills>=3)f.push('actual-chain');
 if(heavy)f.push('heavy-visible');
 return f;
}
const buckets=(v,width)=>Math.floor(v/width);
function signature(x){
 return {
  kills:buckets(x.kills,6), near:buckets(x.peak,3), shots:buckets(x.shots,5), hit:buckets(x.hits,3),
  empty:buckets(x.empty,100), heavy:!!x.heavy, chain:x.blastKills>=3,
  lanes:x.lanes.map(v=>x.lanes.some(n=>n>=6)?v>=Math.max(...x.lanes)*.47:false),
  flags:classify(x)
 };
}
function sameFlags(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function near(a,b){
 if(a.heavy!==b.heavy||a.chain!==b.chain||!sameFlags(a.lanes,b.lanes)||!sameFlags(a.flags,b.flags))return false;
 const d=['kills','near','shots','hit','empty'].map(k=>Math.abs(a[k]-b[k]));
 return d.every(x=>x<=1)&&d.reduce((x,y)=>x+y,0)<=3;
}
function go(C,id,kind){
 const d=C.stageData[id],s=C.blank();s.seed=50;
 const g=C.verificationStart(s,id,d);g.labNoFX=true;g.trace=[];
 const path=controls[kind]??d.route;let i=0,empty=0,peak=0,heavy=0;
 const seen=new Set(),lanes=[0,0,0,0],chronology=timeline();let lastKills=0;
 while(!g.result&&g.tick<stepT){
  while(path[i+1]&&path[i+1][0]<=g.tick)i++;
  [,g.targetX,g.targetY]=path[i];
  C.step(g,C.TICK);
  const beat=at(chronology,g.tick),bc=g.barrelKills??0;beat.chainKills+=bc-lastKills;lastKills=bc;
  const active=g.enemies.filter(e=>e.entered&&e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680);
  if(!active.length)empty++;
  const close=active.filter(e=>Math.hypot(e.x-g.x,e.y-g.y)<145).length;
  peak=Math.max(peak,close);if(close>=2)beat.nearTicks++;
  for(const e of active)if(!seen.has(e.uid)){
   seen.add(e.uid);const edge=[e.y,414-e.x,680-e.y,e.x];const lane=edge.indexOf(Math.min(...edge));lanes[lane]++;beat.lanes[lane]++;
   if(e.type==='boss'||e.type==='tank')heavy++;
  }
 }
 for(const x of g.trace)if(x.event==='launch')at(chronology,x.tick).shots++;
 const result={chronology,kind,tick:g.tick,hp:round(g.hp),outcome:g.result??null,kills:g.kills,peak,empty,lanes,heavy,
  shots:g.trace.filter(e=>e.event==='launch').length,hits:g.trace.filter(e=>e.event==='hit').length,blasts:g.barrelBlasts??0,blastKills:g.barrelKills??0,
  coins:g.earned,acceptedPosition:[round(g.x),round(g.y)],contacts:g.trace.filter(e=>e.event==='hit').map(x=>x.tick)};
 return {...result,sig:signature(result)};
}
function main(args=process.argv.slice(2)){
 const [out,...rest]=args;
 A(out&&rest.length,'Usage: node tools/stage-lab/opening-variety.cjs NEW_OUT.json [--html EXACT_V544] [--assets ROOT] REGION ...');
 let file=p.join(root,'index.html'),assetRoot=root;const regions=[];
 for(let i=0;i<rest.length;i++){
  if(rest[i]==='--html'||rest[i]==='--assets'){
   const opt=rest[i];A(rest[i+1]&&!rest[i+1].startsWith('--'),'missing '+opt+' value');
   if(opt==='--html')file=rest[++i];else assetRoot=rest[++i];
  }else{A(/^([1-9]|1[0-8])$/.test(rest[i]),'specify region numbers 1–18');regions.push(Number(rest[i]));}
 }
 A(regions.length&&new Set(regions).size===regions.length,'specify distinct regions');
 initialize(file,assetRoot);
 const stock=core(base);A.equal(stock.version,'5.44');
 const all=stock.atlasGrow(50,180,0,18).items.map(x=>x.n);A.equal(all.length,506);
 const algorithm=sha(fs.readFileSync(__filename));
 const pins={source:pin,algorithm,timeline:sha(fs.readFileSync(require.resolve('./opening-timeline.cjs'))),seed:50,stepT,loader:sha(fs.readFileSync(require.resolve('../stage-core.cjs'))),catalog:catalog.map(x=>[x.name,x.sha])};
 const existing=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)):null;
 if(existing)A.deepEqual(existing.pins,pins,'wrong cached pins');
 const rows=existing?.rows??[];
 const selected=all.filter(x=>regions.includes(Number(x.displayId.split('-')[0]))).sort((a,b)=>a.displayId.localeCompare(b.displayId,'en',{numeric:true}));
 const t=performance.now();let added=0;
 for(const n of selected){
  if(rows.some(r=>r.id===n.id))continue;
  const d=stock.stageData[n.id],r={label:n.displayId,id:n.id,pattern:d.design.pattern,name:n.pattern,fp:stock.fingerprint(d),
   probes:['authored','left','right'].map(k=>go(stock,n.id,k))};
  rows.push(r);rows.sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true}));added++;
  const pairs=[], separated=[];
  for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i],part=x=>Number(x.label.split('-')[0]);
   if(part(a)!==part(b)||Number(b.label.split('-')[1])!==Number(a.label.split('-')[1])+1)continue;
   const sides=a.probes.every((z,j)=>z.tick===stepT&&b.probes[j].tick===stepT&&near(z.sig,b.probes[j].sig));
   if(sides){
    const differences=a.probes.slice(1).map((z,j)=>rhythm(z.chronology,b.probes[j+1].chronology));
    // Require a common distinguishing witness on two identical practice paths.
    const common=differences[0].filter(x=>differences[1].includes(x));
    const pair=[a.label,b.label,a.pattern,b.pattern];
    if(common.length)separated.push({pair,common,differences});else pairs.push(pair);
   }
  }
  fs.writeFileSync(out+'.next',JSON.stringify({pins,rows,pairs,separated},null,1));fs.renameSync(out+'.next',out);
 }
 console.log({added,replays:added*3,elapsed:Math.round(performance.now()-t)});
}
module.exports={classify,signature,near,sameFlags,go};
if(require.main===module)main();
