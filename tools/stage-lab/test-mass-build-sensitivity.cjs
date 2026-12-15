"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),zlib=require("node:zlib");
const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),S=require("./mass-build-sensitivity.cjs");
const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-025-batch-001.json.gz")));
for(const [id,tier] of [["10-1",3],["18-1",2]]){
 const row=archive.battle.find(r=>r.displayId===id),before=structuredClone(row),result=S.diagnose(L,C,row);
 assert.equal(result.firstActivePassTier,tier);
 assert.equal(result.firstJointPassTier,tier);
 assert.equal(result.level,row.build.level);
 assert(result.scenarios.at(-1).passed);
 assert(result.scenarios.every(s=>s.tier>0&&s.kills<=result.spawns));
 assert.deepEqual(row,before,"sensitivity analysis must not rewrite the saved battle");
}
const early=S.diagnose(L,C,archive.battle.find(r=>r.displayId==="2-1"));
assert.equal(early.firstActivePassTier,2);
assert.equal(early.firstJointPassTier,null,"stronger build clears active combat but violates idle death");
console.log("hypothetical build sensitivity explains two recorded active failures without certification");
