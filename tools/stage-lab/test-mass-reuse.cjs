"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const F=require("./mass-factory.cjs"),R=require("./mass-reuse.cjs");
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-mass-reuse-")),dir=path.join(temp,"batch");
try{
 F.restore(path.join(__dirname,"reports/team-cycle-021-batch-001.json.gz"),dir);
 const source=JSON.parse(fs.readFileSync(path.join(__dirname,"region-batches/region-1-seed-50.json")));
 source.stages=source.stages.filter(s=>s.displayId==="1-1");
 const file=path.join(temp,"cohort.json");fs.writeFileSync(file,JSON.stringify(source));
 const before=F.snapshot(dir),old=before.battle.find(r=>r.displayId==="1-1"),passing=before.battle.find(r=>r.passed);
 assert(old&&!old.passed&&passing);
 const wrong=structuredClone(source);wrong.mapSeed++;fs.writeFileSync(file,JSON.stringify(wrong));
 assert.throws(()=>R.reuse(dir,file),/regional map seed/);
 fs.writeFileSync(file,JSON.stringify(source));
 const first=R.reuse(dir,file);assert.deepEqual(first.adopted,["1-1"]);assert.equal(first.certified,0);
 const after=F.snapshot(dir),stage=after.rows.find(r=>r.displayId==="1-1"),battle=after.battle.find(r=>r.displayId==="1-1");
 assert.equal(stage.state,"PREFLIGHT");assert.equal(stage.proof,null);
 assert.equal(battle.passed,true);assert.match(battle.scope,/not attained/);
 assert.deepEqual(after.battle.find(r=>r.id===passing.id),passing,"existing passing result preserved");
 assert.deepEqual(after.manifest,before.manifest,"manifest identity unchanged");
 const second=R.reuse(dir,file);assert.deepEqual(second.adopted,[]);assert.equal(second.keptPassing,1);
 assert.deepEqual(F.snapshot(dir).battle.find(r=>r.displayId==="1-1"),battle);
 console.log("independent regional reuse, identity guard, preservation, and no certification passed");
}finally{fs.rmSync(temp,{recursive:true,force:true});}
