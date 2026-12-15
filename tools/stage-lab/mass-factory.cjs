"use strict";
// Single foreground invocation: generate whole-region waves, automatically
// screen/retry local combat, checkpoint on budget, never publish uncertified.
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib"),assert=require("node:assert/strict"),P=require("./mass-production.cjs");
const atomic=(f,data)=>{const t=f+".tmp-"+process.pid;fs.writeFileSync(t,data);fs.renameSync(t,f);};
function snapshot(directory){
 const manifest=JSON.parse(fs.readFileSync(path.join(directory,"manifest.json"),"utf8")),rows=[];
 for(const e of manifest.manifest.entries){const f=path.join(directory,"stages",e.displayId+".json");if(fs.existsSync(f)){const r=JSON.parse(fs.readFileSync(f,"utf8"));assert.equal(r.id,e.id,"production record identity");rows.push(r);}}
 const battle=[];for(const e of manifest.manifest.entries){const f=path.join(directory,"battle",e.displayId+".json");if(fs.existsSync(f)){const r=JSON.parse(fs.readFileSync(f,"utf8"));assert.equal(r.id,e.id,"battle record identity");battle.push(r);}}
 return {schema:1,manifest,rows,battle};
}
function pack(directory,output){
 const b=snapshot(directory);fs.writeFileSync(output,zlib.gzipSync(JSON.stringify(b),{level:9}),{flag:"wx"});return {records:b.rows.length,bytes:fs.statSync(output).size};
}
function restore(archive,directory){
 assert(!fs.existsSync(directory),"restore only into new directory");
 const b=JSON.parse(zlib.gunzipSync(fs.readFileSync(archive)));assert.equal(b.schema,1);
 const map=new Map(b.manifest.manifest.entries.map(e=>[e.id,e]));
 assert.equal(new Set(b.rows.map(r=>r.id)).size,b.rows.length);
 for(const r of [...b.rows,...(b.battle??[])]){const e=map.get(r.id);assert(e&&e.displayId===r.displayId&&/^\d+-\d+$/.test(r.displayId),"archive identity mismatch");}
 fs.mkdirSync(path.join(directory,"stages"),{recursive:true});atomic(path.join(directory,"manifest.json"),JSON.stringify(b.manifest)+"\n");
 for(const r of b.rows)atomic(path.join(directory,"stages",r.displayId+".json"),JSON.stringify(r)+"\n");
 // Re-enter local phase after restoration, if any combat has been screened.
 if(b.battle?.length){fs.mkdirSync(path.join(directory,"battle"));for(const r of b.battle)atomic(path.join(directory,"battle",r.displayId+".json"),JSON.stringify(r)+"\n");}
 const phase=b.rows.length===b.manifest.manifest.actual?"battle":"design";
 atomic(path.join(directory,"factory-state.json"),JSON.stringify({phase})+"\n");return b.rows.length;
}
async function factory({directory,count=500,workers=7,minutes=15,seed=50,startRegion=1,maxRounds=8}){
 const started=performance.now(),deadline=started+minutes*60000;
 assert(minutes>0&&minutes<=1440);assert(Number.isInteger(maxRounds)&&maxRounds>=1&&maxRounds<=100);
 fs.mkdirSync(directory,{recursive:true});const f=path.join(directory,"factory-state.json"),state=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):{phase:"design",round:0};
 let result;
 for(let i=0;i<maxRounds&&performance.now()<deadline;i++){
  const remaining=Math.max(1,deadline-performance.now());
  result=state.phase==="design"?await P.produce({directory,seed,startRegion,count,workers,phase:"design",rounds:1,maxMs:remaining}):await require("./mass-battle.cjs").run(directory,{workers,jobs:count,rounds:1,maxMs:remaining});
  state.round=(state.round??0)+1;state.last=result;
  if(state.phase==="design"&&result.counts.pending===0){state.phase="battle";}
  atomic(f,JSON.stringify(state)+"\n");
  if(state.phase==="battle"&&result.passed===result.planned||!(result.jobs??result.done))break;
 }
 return {state,result,elapsedMs:Math.round(performance.now()-started)};
}
// Bridge to unchanged legal-acquisition regional certification. Only
// actual completed certified predecessor checkpoint(s) may unlock a region.
function prepareRegion(directory,region,output,previousFiles=[]){
 const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L),Cert=require("./region-certification.cjs"),b=snapshot(directory),m=b.manifest.manifest;
 const prior=previousFiles.map(f=>JSON.parse(fs.readFileSync(f,"utf8")));
 for(const q of prior)assert(Cert.certified(L,q)&&q.mapSeed===m.seed&&JSON.stringify(q.policy)===JSON.stringify(m.policy),"previous checkpoint not certified for this map");
 const get=r=>prior.find(q=>q.region===r)?.stages.map(s=>s.draft)??[];
 if(region>1)assert(get(region-1).length,"previous certified region required");
 if(region>2)assert(get(region-2).length,"two-back certified region required");
 const batch=R.init({region,mapSeed:m.seed,policy:m.policy,previous:get(region-1),older:get(region-2)});
 const rows=new Map(b.rows.map(r=>[r.id,r])),battle=new Map((b.battle??[]).map(r=>[r.id,r]));
 for(const s of batch.stages){
  const r=rows.get(s.id),q=battle.get(s.id);assert(r?.draft,"missing production draft "+s.displayId);
  s.draft=structuredClone(q?.passed?q.draft:r.draft);s.settings=structuredClone(q?.passed?q.settings:r.settings);
  if(q?.passed&&q.diagnosticRoute){const d={...s.draft,route:q.diagnosticRoute};if(P.preflight(L,d).passed)s.draft=d;}
  s.phase="RECHECK";s.local=null;s.growth=null;s.strict=null;
 }
 batch.phase="RECHECK";batch.recheckPending=batch.stages.map(s=>s.id);
 fs.writeFileSync(output,JSON.stringify(batch)+"\n",{flag:"wx"});return {region,queued:batch.stages.length,certified:0,output};
}
module.exports={snapshot,pack,restore,factory,prepareRegion};
if(require.main===module){
 const [cmd,a,b,c,d,e,f]=process.argv.slice(2);
 if(cmd==="handoff")console.log(JSON.stringify(prepareRegion(a,+b,c,[d,e].filter(Boolean))));else if(cmd==="pack")console.log(JSON.stringify(pack(a,b)));else if(cmd==="restore")console.log(JSON.stringify({restored:restore(a,b)}));
 else if(cmd==="run")factory({directory:a,count:+(b??500),workers:+(c??7),minutes:+(d??15),seed:+(e??50),startRegion:+(f??1)}).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});
 else throw Error("usage: mass-factory.cjs run directory [count workers minutes seed startRegion] | pack directory new.json.gz | restore archive new-directory | handoff directory region new-checkpoint [prior1 prior2]");
}
