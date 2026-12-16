'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{loadCore,root}=require('../stage-core.cjs'),{run}=require('./playcheck.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex'), digest=x=>sha(JSON.stringify(x));
const assetPrefix='(globalThis.DumshotCatalog506??=[]).push(...';
const stage=/^([1-9]\d{0,2})-[1-9]\d{0,2}$/;
const caps=x=>Number.isInteger(x)&&x>=0&&x<=10;
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const read=p=>fs.readFileSync(p,'utf8');
const output=p=>path.join(fs.realpathSync(path.dirname(path.resolve(p))),path.basename(p));

function readCatalog(){
 const html=read(path.join(root,'index.html'));
 const assets=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[a-zA-Z0-9_-]+\.js)"\s*><\/script>/g)].map(([,name])=>{
  const bytes=read(path.join(root,name)),body=bytes.trimEnd();
  assert(body.startsWith(assetPrefix)&&body.endsWith(');'),'Unsupported catalog asset');
  const rows=JSON.parse(body.slice(assetPrefix.length,-2));
  assert(Array.isArray(rows),'Invalid catalog asset');
  return {name,bytes,rows};
 });
 assert(assets.length&&assets.length===new Set(assets.map(a=>a.name)).size,'No supported published catalog');
 const old=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 let C;
 try{
  globalThis.DumshotCatalog506=assets.flatMap(a=>a.rows);
  C=loadCore(html);
 }finally{
  delete globalThis.DumshotCatalog506;
  if(old)Object.defineProperty(globalThis,'DumshotCatalog506',old);
 }
 assert(C.playtestHasCatalog,'Current catalog failed its own game checks');
 return {html,assets,C};
}

function candidateRow(C,pack,plan){
 assert(pack?.schema===1&&typeof pack.stage==='string'&&stage.test(pack.stage)&&typeof pack.id==='string'&&/^[1-9]\d{0,3}-[0-4]$/.test(pack.id)&&object(pack.definition),'Invalid candidate package');
 const chapter=Number(pack.stage.split('-')[0]);
 assert(chapter>=2,'Candidate comparison only supports published external catalog stages (Region 2 and later)');
 assert(chapter===Math.ceil(Number(pack.id.split('-')[0])/10),'Candidate stage and node region do not match');
 assert(plan?.schema===1&&object(plan.saves)&&Array.isArray(plan.jobs)&&plan.jobs.length>0&&plan.jobs.length<=120&&plan.jobs.every(j=>j?.stage===pack.stage),'Compare only one candidate stage per plan');
 const live=C.stageData[pack.id],next=pack.definition;
 assert(live&&digest(live)===pack.beforeSha256,'Candidate anchor: live definition changed');
 assert(digest(next)===pack.candidateSha256,'Invalid candidate checksum');
 assert(pack.beforeSha256!==pack.candidateSha256,'Candidate has no definition changes');
 const rest=({spawns,obstacles,turrets,...d})=>d;
 assert(digest(rest(live))===digest(rest(next)),'Candidate changed protected fields (tier, timing budget, authored inputs, rewards or rules)');
 assert(Array.isArray(next.spawns)&&next.spawns.length>0&&next.spawns.length<=500&&next.spawns.every((e,i)=>Array.isArray(e)&&[4,5].includes(e.length)&&Number.isInteger(e[0])&&e[0]>=1&&e[0]<=next.duration*60&&(!i||e[0]>=next.spawns[i-1][0])&&Object.hasOwn(C.enemies,e[1])&&Number.isFinite(e[2])&&e[2]>=-30&&e[2]<=444&&Number.isFinite(e[3])&&e[3]>=-30&&e[3]<=710),'Invalid candidate spawns');
 for(const e of next.spawns)if(e.length===5)C.validateBehavior(e[4]);
 assert(next.spawns.filter(e=>e[1]==='boss').length===live.spawns.filter(e=>e[1]==='boss').length,'Candidate changed boss objective');
 assert(Array.isArray(next.obstacles)&&next.obstacles.length<=84&&next.obstacles.every(x=>Array.isArray(x)&&x.length===5&&x.slice(0,4).every(Number.isInteger)&&x[0]>=0&&x[0]+x[2]<=5&&x[1]<0&&x[2]>0&&x[3]>0&&typeof x[4]==='string'),'Invalid candidate obstacles');
 assert(Array.isArray(next.turrets)&&next.turrets.length<=20&&next.turrets.every(t=>object(t)&&Object.hasOwn(C.turretModes,t.kind)&&C.turretModes[t.kind].includes(t.fire)&&Number.isInteger(t.col)&&t.col>=0&&t.col<=4&&Number.isInteger(t.row)&&t.row<0),'Invalid candidate turrets');
 return [pack.id,C.fingerprint(next),next];
}

function summarize(result){const {rows,...rest}=result;return rest;}
function pair(a,b){
 const x=a.value,y=b.value;
 for(const k of ['stage','save','input'])assert.equal(x[k],y[k],'Playcheck pair mismatch');
 const sameInput=x.input==='arc'?'same adaptive policy; resulting inputs may differ':'same fixed inputs';
 const delta=x.result==='not-reachable'||y.result==='not-reachable'?null:Object.fromEntries(
  ['ticks','seconds','hp','minHp','kills','scheduled','spawned','escaped','turns','jams'].map(k=>[k,k==='jams'?y.jams.length-x.jams.length:+(y[k]-x[k]).toFixed(2)])
 );
 return {stage:x.stage,save:x.save,input:x.input,sameInput,outcome:{live:x.result,candidate:y.result},live:x,candidate:y,delta};
}

function compare(planFile,packageFile,liveOutput,candidateOutput,maxLive=2,maxCandidate=2){
 assert([planFile,packageFile,liveOutput,candidateOutput].every(x=>typeof x==='string'),'Usage: node tools/stage-lab/playcheck-compare.cjs PLAN CANDIDATE LIVE_CHECKPOINT CANDIDATE_CHECKPOINT [MAX_NEW_LIVE=2] [MAX_NEW_CANDIDATE=2]');
 assert(caps(maxLive)&&caps(maxCandidate),'Each new-job cap must be 0..10');
 planFile=fs.realpathSync(planFile);packageFile=fs.realpathSync(packageFile);
 const plan=JSON.parse(read(planFile)),packageText=read(packageFile),pack=JSON.parse(packageText),catalog=readCatalog();
 const {C,html,assets}=catalog,row=candidateRow(C,pack,plan),candidateFileSha256=sha(packageText);
 const referenced=assets.filter(a=>a.rows.some(r=>r[0]===pack.id));
 assert.equal(referenced.length,1,'Candidate is not a single existing published catalog row');
 const outs=[output(liveOutput),output(candidateOutput)],protectedFiles=new Set([planFile,packageFile]);
 const lockedPaths=outs.flatMap(f=>[f,f+'.lock']);
 assert.equal(new Set(lockedPaths).size,4,'Live and candidate checkpoints must be separate');
 const labels=[...new Set(plan.jobs.map(j=>j.save))],saves=new Map();
 for(const label of labels){
  assert(typeof label==='string'&&Object.hasOwn(plan.saves,label)&&typeof plan.saves[label]==='string','Invalid save reference');
  const p=fs.realpathSync(path.resolve(path.dirname(planFile),plan.saves[label])),bytes=read(p),doc=JSON.parse(bytes),s=doc?.state??doc;
  assert(s&&Number.isInteger(s.seed),'Candidate compare requires a saved map seed');
  const chapter=Number(pack.stage.split('-')[0]);
  const n=C.atlasGrow(s.seed,0,0,chapter).regions[chapter-1].records.find(x=>x.n.displayId===pack.stage)?.n;
  assert(n?.id===pack.id,'Candidate node does not match the requested stage on this save');
  protectedFiles.add(p);saves.set(label,bytes);
 }
 assert(lockedPaths.every(f=>!protectedFiles.has(f)),'Checkpoints and locks must not overwrite input');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dumshot-compare-'));
 try{
  const write=(name,body)=>{
   const p=path.join(dir,name);fs.mkdirSync(path.dirname(p),{recursive:true});
   fs.writeFileSync(p,body,{flag:'wx',mode:0o600});return p;
  };
  for(const f of ['tools/stage-core.cjs','tools/stage-lab/playcheck.cjs','tools/stage-lab/playcheck-input.cjs'])write(f,read(path.join(root,f)));
  // The native runner hashes the complete HTML and data assets. Bind this precise candidate file as well.
  write('index.html',html+'\n<!-- private playcheck candidate '+candidateFileSha256+' -->\n');
  for(const a of assets)write(a.name,a===referenced[0]?assetPrefix+JSON.stringify(a.rows.map(r=>r[0]===pack.id?row:r))+');\n':a.bytes);
  // Both phases see identical, private save bytes even if an outside editor changes a real file mid-run.
  const captured=Object.fromEntries([...saves].map(([label,bytes],i)=>[label,write('input/save-'+i+'.json',bytes)]));
  const input=write('plan.json',JSON.stringify({...plan,saves:captured}));
  const live=run(input,outs[0],maxLive);
  const candidate=require(path.join(dir,'tools/stage-lab/playcheck.cjs')).run(input,outs[1],maxCandidate);
  const paired=Math.min(live.rows.length,candidate.rows.length);
  return {scope:'private same-save candidate comparison; not approval or certification',stage:pack.stage,node:pack.id,candidateFileSha256,beforeSha256:pack.beforeSha256,candidateSha256:pack.candidateSha256,live:summarize(live),candidate:summarize(candidate),pending:plan.jobs.length-paired,pairs:live.rows.slice(0,paired).map((r,i)=>pair(r,candidate.rows[i]))};
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}

module.exports={compare};
if(require.main===module){
 try{
  const [plan,pkg,live,candidate,maxLive='2',maxCandidate='2']=process.argv.slice(2);
  assert(/^\d+$/.test(maxLive)&&/^\d+$/.test(maxCandidate),'Each new-job cap must be 0..10');
  console.log(JSON.stringify(compare(plan,pkg,live,candidate,Number(maxLive),Number(maxCandidate))));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
