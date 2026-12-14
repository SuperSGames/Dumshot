"use strict";
// Revalidate only failed stages from an existing regional checkpoint. This
// command never enters BUILD/GROWTH/STRICT and never touches already-local
// stages; it is the gate before any full-region rebuild is authorized.
const fs=require("node:fs"),path=require("node:path");
const region=Number(process.argv[2]??1),seed=Number(process.argv[3]??42),workers=Number(process.argv[4]??3);
const file=path.join(__dirname,"region-batches",`region-${region}-seed-${seed}.json`);
const parallel=require("./region-parallel.cjs").create(workers);
const batch=require("./region-batch.cjs").factory(require("./lab-core.cjs"));
function save(b){const tmp=file+".tmp";fs.writeFileSync(tmp,JSON.stringify(b,null,2)+"\n");fs.renameSync(tmp,file);}
async function main(){
 let b=JSON.parse(fs.readFileSync(file,"utf8"));
 batch.upgradeAudit(b);
 const failed=[];
 for(const s of b.stages){
  if(s.local?.passed)continue;
  if(!s.draft&&s.seedCandidate)s.draft=s.seedCandidate;
  if(!s.draft&&s.repairCandidate?.draft)s.draft=s.repairCandidate.draft;
  if(s.draft)failed.push(s.id);
 }
 if(!failed.length){console.log(JSON.stringify({status:"NO_FAILED_STAGES",phase:b.phase}));await parallel.close();return;}
 b.phase="RECHECK";b.blocker=null;b.recheckPending=failed;save(b);
 process.env.LAB_RECHECK_ONLY="1";
 let waves=0;
 while(true){
  await parallel.step(region,seed,workers);waves++;b=JSON.parse(fs.readFileSync(file,"utf8"));
  if(!(b.recheckPending??[]).length)break;
  if(waves>Math.ceil(failed.length/workers)+2){
   await parallel.close();
   console.log(JSON.stringify({status:"RECHECK_PARTIAL_TIMEOUT",waves,pending:(b.recheckPending??[]).map(id=>b.stages.find(s=>s.id===id)?.displayId??id),counts:b.counts,phase:b.phase}));
   return;
  }
 }
 await parallel.close();
 console.log(JSON.stringify({status:"RECHECK_COMPLETE",waves,failed:failed.map(id=>b.stages.find(s=>s.id===id)?.displayId),counts:b.counts,phase:b.phase}));
}
main().catch(async e=>{try{await parallel.close();}catch{}console.error(e.stack);process.exitCode=1;});
