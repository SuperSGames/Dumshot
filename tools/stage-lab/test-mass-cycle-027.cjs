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
const next=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-028-batch-001.json.gz")));
assert.equal(next.battle.length,506);
assert.equal(next.battle.filter(row=>row.passed).length,83);
const gained=next.battle.find(row=>row.displayId==="11-20"),entry=next.manifest.manifest.entries.find(e=>e.id===gained.id),base=next.rows.find(row=>row.id===gained.id);
const replay=B.screen(L,C,entry,{...base,draft:gained.draft,settings:gained.settings},null);
assert(replay.passed,"11-20 must independently clear the saved synthetic battle");
assert(replay.idle.passed);
assert.equal(replay.active.kills,replay.active.spawns);
console.log("cycle 027 and 028 checkpoints independently replay three new synthetic passes");
