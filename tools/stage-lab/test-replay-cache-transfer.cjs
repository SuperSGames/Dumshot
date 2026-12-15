"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),J=require("./replay-journal.cjs"),T=require("./replay-cache-transfer.cjs");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-replay-transfer-")),src=path.join(root,"src"),dst=path.join(root,"dst"),rev="a".repeat(64),other="b".repeat(64),id="c".repeat(64)+":0",invalid="d".repeat(64)+":0",conflict="e".repeat(64)+":0";
try{
 const a=J.open({directory:src,revision:rev}),b=J.open({directory:dst,revision:rev});
 a.write(id,{hp:55,won:true});J.open({directory:src,revision:other}).write(id,{hp:99});fs.writeFileSync(path.join(src,rev,invalid.replace(":","-")+".json"),"bad");
 assert.deepEqual(T.transfer(src,dst,rev),{revision:rev,copied:1,reused:0,invalid:1,conflicts:0});
 assert.deepEqual(b.read(id).value,{hp:55,won:true});assert(!fs.existsSync(path.join(dst,other)));
 assert.equal(T.transfer(src,dst,rev).reused,1);
 a.write(conflict,{hp:5});b.write(conflict,{hp:6});assert.throws(()=>T.transfer(src,dst,rev),/conflicting exact replay/);assert.equal(b.read(conflict),null);
 console.log("Exact current-revision journal transfer, checksum reject, deduplication and conflict quarantine passed");
}finally{fs.rmSync(root,{recursive:true,force:true});}
