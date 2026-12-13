"use strict";
const assert=require("node:assert/strict"),M=require("./measurement-revision.cjs"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),L=require("./learning-memory.cjs");
const names=M.dependencies(),code=["same evaluator"],mock=n=>Buffer.from(n);
for(const n of ["index.html","tools/stage-lab/research-timeline.cjs","tools/stage-lab/research-v3.cjs","tools/stage-lab/deterministic-math.cjs","tools/stage-lab/game-bridge.cjs","tools/stage-lab/lab-core.cjs"])assert.ok(names.includes(n),n);
const old=M.revision(code,mock);for(const changed of names)assert.notEqual(M.revision(code,n=>Buffer.from(n===changed?n+" changed":n)),old,changed);
assert.equal(M.revision(code,mock),old);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lab-revision-"));try{const key="test",id="same-input",m=L.open(key,old,{dir}),d={draft:{},timeline:{}},e={measurementIdentity:id,best:{result:"won"}},record={score:1,qualityReasons:[],action:"control",bestHp:100,winCount:2,idle:"lost"};m.measure(id,e);m.learn({node:{design:d},record,evaluation:e,parent:null});assert.ok(m.lookup(id));const current=L.open(key,M.revision(code,n=>Buffer.from(n==="tools/stage-lab/deterministic-math.cjs"?n+" changed":n)),{dir});assert.equal(current.lookup(id),null);assert.equal(current.failure(id),null);assert.deepEqual(current.seeds()[0],d);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log("Measurement revision dependency and stale cache invalidation passed.");
