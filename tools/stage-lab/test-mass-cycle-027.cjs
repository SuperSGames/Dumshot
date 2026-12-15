"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),zlib=require("node:zlib");
const B=require("./mass-battle.cjs"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-027-batch-001.json.gz")));
assert.equal(archive.manifest.manifest.entries.length,506);
assert.equal(archive.battle.filter(row=>row.passed).length,82);
const rows=new Map(archive.rows.map(row=>[row.id,row]));
for(const id of ["1-15","3-18"]){
 const row=archive.battle.find(x=>x.displayId===id),entry=archive.manifest.manifest.entries.find(x=>x.id===row.id);
 const replay=B.screen(L,C,entry,{...rows.get(row.id),draft:row.draft,settings:row.settings},null);
 assert(replay.passed,id+" must independently clear the saved synthetic battle");
 assert(replay.idle.passed);
 assert.equal(replay.active.kills,replay.active.spawns);
}
console.log("cycle 027 restored 506 drafts and independently replayed two new synthetic passes");
