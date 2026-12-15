"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const slice=require("../combat-slice.cjs"),J=require("./replay-journal.cjs");
const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-journal-")),revision="a".repeat(64),options={directory,revision};
try{
 let calls=0;
 function* run(){return {calls:++calls,number:Infinity,empty:undefined,nan:NaN};}
 function check(j,seed=42,proof="full"){
  slice.begin({},1000,{},j);let a=slice.replay(["route",seed,proof],run),b=slice.replay(["route",seed,proof],run),status=slice.status();slice.end();return {a,b,status};
 }
 const cold=check(J.open(options));assert.equal(calls,2);assert.equal(cold.status.completed,2);
 const warm=check(J.open(options));assert.equal(calls,2);assert.deepEqual(warm.a,cold.a);assert.deepEqual(warm.b,cold.b);assert.equal(warm.status.diskHits,2);assert.notEqual(warm.a.calls,warm.b.calls);
 check(J.open(options),43);assert.equal(calls,4);
 check(J.open(options),42,"screen");assert.equal(calls,6);
 check(J.open({...options,revision:"b".repeat(64)}));assert.equal(calls,8);
 const {hash}=require("./proof-key.cjs");
 const shared={a:1,b:2};assert.equal(hash([shared,shared]),hash([{b:2,a:1},{a:1,b:2}]));
 assert.notEqual(hash([undefined]),hash([null]));assert.notEqual(hash([-0]),hash([0]));
 const id=hash(["route",42,"full"])+":0";
 const j=J.open(options);assert(j.write(id,{wrong:true}).conflict);
 fs.writeFileSync(path.join(directory,revision,id.replace(":","-")+".json"),"broken");
 const recovered=check(j);assert.equal(recovered.a.calls,9);assert.equal(recovered.b.calls,2);assert.equal(recovered.status.diskHits,1);
 J.prune(directory,{maxBytes:0,maxFiles:0});assert.equal(fs.readdirSync(path.join(directory,revision)).length,0);
 console.log("Durable replay: independent ordinals, exact mode/seed/revision isolation, lossless values, conflict detection, corruption recovery, bounded disk verified");
}finally{fs.rmSync(directory,{recursive:true,force:true});}
