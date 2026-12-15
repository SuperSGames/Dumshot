"use strict";
// Foreground, bounded local-stage search. A long proof retains its worker,
// but other workers can start another candidate round without a batch barrier.
// Growth and strict proof remain separate, required region phases.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
async function run({checkpoint,directory,workers=4,attempts=12,only=[]}){
 const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L),b=JSON.parse(fs.readFileSync(checkpoint,"utf8"));
 R.upgradeAudit(b);assert.equal(b.phase,"BUILD","finish current-engine rechecks before local search");
 assert(Number.isInteger(attempts)&&attempts>0&&attempts<=1000,"attempts 1..1000");
 const name="region-"+b.region+"-seed-"+b.mapSeed+".json",out=path.resolve(directory,name);
 assert.notEqual(path.resolve(checkpoint),out,"use scratch checkpoint");
 assert(!fs.existsSync(out),"scratch checkpoint exists; resume without overwriting");
 const ids=new Set(only.map(displayId=>{const s=b.stages.find(x=>x.displayId===displayId);assert(s&&!s.local?.passed,"unknown or already passed "+displayId);return s.id;}));
 const runner=ids.size?{...R,parallelTargets:(batch,n,opts)=>R.parallelTargets(batch,batch.stages.length,opts).filter(id=>ids.has(id)).slice(0,n)}:R;
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(out,JSON.stringify(b)+"\n");
 const cache=require("./replay-cache-transfer.cjs"),src=cache.directory(checkpoint),dst=cache.directory(out);
 console.log(JSON.stringify({cacheImport:cache.transfer(src,dst)}));
 const pool=require("./region-parallel.cjs").create(workers,{directory,basicOnly:true,localStreaming:true,runner});
 const t=performance.now();
 console.log(JSON.stringify({start:true,counts:R.summary(b).counts,attempts,workers,only}));
 try{const r=await pool.step(b.region,b.mapSeed,attempts);
  console.log(JSON.stringify({end:true,elapsedMs:Math.round(performance.now()-t),steps:r.steps,counts:r.summary.counts,stages:r.summary.stages.map(s=>[s.displayId,s.status,s.lastFlags]),output:out}));
  return r;
 }finally{await pool.close();console.log(JSON.stringify({cacheExport:cache.transfer(dst,src)}));}
}
module.exports={run};
if(require.main===module){const [checkpoint,directory,workers="4",attempts="12",only=""]=process.argv.slice(2);if(!checkpoint||!directory)throw Error("usage: local-stream-produce.cjs checkpoint scratch-dir [workers] [attempts] [stage-id,stage-id]");run({checkpoint,directory,workers:Number(workers),attempts:Number(attempts),only:only?only.split(","):[]}).catch(e=>{console.error(e.stack);process.exitCode=1;});}
