"use strict";
// Run the bounded candidate lane for explicitly selected timeout stages.
// It never advances the regional BUILD/GROWTH/STRICT pipeline.
const fs=require("node:fs"),path=require("node:path");
const ids=(process.argv[2]??"").split(",").filter(Boolean),region=Number(process.argv[3]??1),seed=Number(process.argv[4]??42),workers=Number(process.argv[5]??3);
if(!ids.length)throw Error("target stage ids required");
const file=path.join(__dirname,"region-batches",`region-${region}-seed-${seed}.json`),parallel=require("./region-parallel.cjs").create(workers);
function save(b){const tmp=file+".tmp";fs.writeFileSync(tmp,JSON.stringify(b,null,2)+"\n");fs.renameSync(tmp,file);}
async function main(){
 let b=JSON.parse(fs.readFileSync(file,"utf8"));b.phase="BUILD";delete b.recheckPending;b.blocker=null;
 for(const id of ids){const s=b.stages.find(x=>x.id===id);if(!s)throw Error("unknown target "+id);if(s.repairCandidate?.draft){s.seedCandidate=s.repairCandidate.draft;delete s.repairCandidate;}if(!s.draft)s.draft=s.seedCandidate??null;}
 save(b);process.env.LAB_REPAIR_ONLY="1";process.env.LAB_TARGET_IDS=ids.join(",");
 const result=await parallel.step(region,seed,workers);await parallel.close();
 b=JSON.parse(fs.readFileSync(file,"utf8"));
 // Restore a recheck-only checkpoint boundary after the targeted repair wave.
 b.phase="RECHECK";b.recheckPending=b.stages.filter(s=>!s.local?.passed&&s.draft).map(s=>s.id);save(b);
 console.log(JSON.stringify({status:"REPAIR_CANDIDATE_WAVE",targets:ids.map(id=>b.stages.find(s=>s.id===id)?.displayId),counts:result.summary.counts,pending:b.recheckPending.map(id=>b.stages.find(s=>s.id===id)?.displayId)}));
}
main().catch(async e=>{try{await parallel.close();}catch{}console.error(e.stack);process.exitCode=1;});
