"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),L=require("./lab-core.cjs");
const fixtures=require("./reports/lab-edge-witness-fixtures-534.json"),result=[];
for(const {stage,draft,scenario,witness}of fixtures){
 const before=L.previewIdle(draft,scenario);assert.equal(before.reason,"MONSTER_STUCK");
 const source=witness.nearby[0];const rows=[];for(let round=0;round<4;round++){
  const q=L.repairBlockerCorridor(draft,witness,round);if(!q)continue;
  assert.equal(q.obstacles.length,draft.obstacles.length);assert.equal(q.turrets.length,draft.turrets.length);assert.deepEqual(q.waves,draft.waves);
  const after=L.previewIdle(q,scenario);rows.push({round,passed:after.passed,reason:after.reason,result:after.result,hp:after.hp,witness:after.witness});
  if(after.passed)break;
 }
 assert(rows.length,`no legal corridor repair for ${stage}`);
 // The experiment is evidence, not certification. Report another stuck witness
 // as a failure even if the original blocker moved.
 result.push({stage,source,before:{reason:before.reason,hp:before.hp},rows,passed:rows.some(r=>r.passed)});
 console.log(JSON.stringify({stage,source,rows:rows.map(({round,passed,reason,result,hp})=>({round,passed,reason,result,hp}))}));
}
const report={scope:"Exact no-input failure scenarios with observed edge blockers; preserves spawns and object count, no stage certification",result};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+"\n");
