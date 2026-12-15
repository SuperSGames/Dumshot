"use strict";
// Fixed representative cohort, same engine, same fresh generation budget,
// unchanged real combat gates. Diagnostic only: never certify a partial region.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{create}=require("./region-parallel.cjs"),R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
const stages=["1-3","1-8","1-14","1-21"],seed=50,budget=8,workers=3;
async function run(streamingEnabled){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-stream-bench-")),file=path.join(directory,`region-1-seed-${seed}.json`);
 const b=R.init({mapSeed:seed});b.stages=b.stages.filter(s=>stages.includes(s.displayId));
 fs.writeFileSync(file,JSON.stringify(b));const pool=create(workers,{directory,streamingEnabled,durableReplay:false});
 let steps=0,start=performance.now();try{
  while(steps<budget){const q=await pool.step(1,seed,budget-steps);steps+=q.steps;if(q.summary.counts.local===b.stages.length||q.steps===0||q.summary.phase!=="BUILD")break;}
  const actual=JSON.parse(fs.readFileSync(file));const elapsedMs=Math.round(performance.now()-start),local=actual.stages.filter(s=>s.local?.passed).length;
  const report={streamingEnabled,steps,elapsedMs,local,localPerHour:local*3600000/Math.max(1,elapsedMs),rows:actual.stages.map(s=>({stage:s.displayId,attempts:s.attempts,passed:!!s.local?.passed,flags:s.lastFlags,fingerprint:s.local?.fingerprint}))};
  console.log("BENCHMARK "+JSON.stringify(report));return report;
 }finally{await pool.close();fs.rmSync(directory,{recursive:true,force:true});}
}
(async()=>{const baseline=process.argv.includes("--streaming-only")?null:await run(false),streaming=await run(true);const report={scope:"Fresh generation and real local screening on a fixed four-stage diagnostic cohort; eight stage attempts, same 5.34 gates, disk cache disabled",seed,stages,budget,workers,baseline,streaming};if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+"\n");console.log("COMPARISON "+JSON.stringify(report));})().catch(e=>{console.error(e);process.exitCode=1;});
