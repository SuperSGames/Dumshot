"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{prepare}=require("./proof-phase-produce.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-proof-run-")),src=path.join(dir,"source.json"),dest=path.join(dir,"scratch");
const b={region:1,mapSeed:50,phase:"GROWTH",steps:0};fs.writeFileSync(src,JSON.stringify(b));
const L={proofRevision:()=>"r1"},R={upgradeAudit:()=>false};
try{
 const p=prepare(src,dest,L,R);assert.equal(p.b.phase,"GROWTH");fs.writeFileSync(p.out,JSON.stringify({...b,steps:3}));assert.equal(prepare(src,dest,L,R).b.steps,3);
 assert.throws(()=>prepare(src,dest,{proofRevision:()=>"r2"},R),/source or proof revision changed/);
 fs.writeFileSync(src,JSON.stringify({...b,steps:1}));assert.throws(()=>prepare(src,dest,L,R),/source or proof revision changed/);
 assert.throws(()=>prepare(p.out,dest,L,R),/distinct/);
 console.log("Proof run continuation refuses stale source or revision and preserves completed checkpoint");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
