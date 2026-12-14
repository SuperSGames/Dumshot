"use strict";
// Diagnostic runs never overwrite old-engine evidence or the production queue.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
async function run([region="1",seed="42",workers="3",list,ref]){
 if(![region,seed].every(x=>/^\d+$/.test(x)))throw Error("invalid region or seed");
 const file="region-"+region+"-seed-"+seed+".json";
 if(ref&&!/^[a-f0-9]{7,40}$/.test(ref))throw Error("expected git commit hash");
 const batch=JSON.parse(ref?require("node:child_process").execFileSync("git",["show",ref+":tools/stage-lab/region-batches/"+file],{cwd:__dirname,maxBuffer:64000000}):fs.readFileSync(path.join(__dirname,"region-batches",file),"utf8"));
 const R=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
 R.upgradeAudit(batch);
 const selected=list?.split(",");
 const failed=batch.stages.filter(s=>!s.local?.passed&&s.lastFlags?.length&&(!selected||selected.includes(s.displayId)));
 if(selected&&selected.length!==failed.length)throw Error("unknown or passed targets");
 const pending=[],missing=[];
 for(const s of failed){
  s.draft??=s.repairCandidate?.draft??s.seedCandidate??s.labRepairGate?.hold?.candidate;
  if(s.draft)pending.push(s.id);else missing.push(s.displayId);
 }
 if(!pending.length)return {checked:0,missing};
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-recheck-"));
 console.log(directory);
 const out=path.join(directory,file);
 fs.writeFileSync(out,JSON.stringify({...batch,phase:"RECHECK",recheckPending:pending}));
 process.env.LAB_RECHECK_ONLY="1";
 const pool=require("./region-parallel.cjs").create(Number(workers),{directory});
 const start=performance.now();
 try{
  await pool.step(Number(region),Number(seed),pending.length);
  const result=JSON.parse(fs.readFileSync(out,"utf8"));
  if(result.recheckPending.length)throw Error("incomplete recheck");
  return {ms:Math.round(performance.now()-start),missing,results:result.stages.filter(s=>pending.includes(s.id)).map(s=>[s.displayId,!!s.local?.passed,s.lastFlags])};
 }finally{await pool.close();}
}
run(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result))).catch(e=>{console.error(e);process.exitCode=1;});
