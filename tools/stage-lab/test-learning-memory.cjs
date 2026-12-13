"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),M=require("./learning-memory.cjs"),A=require("./adaptive-balance.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lab-learn-test-"));
try{
 const seed={draft:{waves:[],turrets:[{damage:20,hp:400}]},timeline:{profiles:{barrage:{rest:90,layers:[{count:5,damage:1}]}}}};
 const m=M.open("test","r1",{dir});let calls=0;
 function evaluate(d,mem){const id=M.digest(d),old=mem.lookup(id);if(old)return {...old,reusedEvaluation:true};calls++;const win=d.draft.turrets[0].damage*d.timeline.profiles.barrage.layers[0].damage<=14;
  const e={measurementIdentity:id,best:{result:win?"won":"lost",hp:win?100:0,maxHp:200,kills:win?50:12,scheduled:50,feature:{}},idle:{result:"lost",hp:0},runs:[{policy:"orbit",result:win?"won":"lost",hp:win?100:0,kills:win?50:12,scheduled:50,hitSources:{turret:5}},{policy:"idle",result:"lost",hp:0}],winCount:win?2:0,easiest:win?.5:null,score:win?1000000:0};mem.measure(id,e);return e;}
 const run=mem=>A.refine({seed,evaluate:d=>evaluate(d,mem),featureActive:()=>true,budget:5,memory:mem});
 const first=run(m);assert.equal(first.stop,"QUALITY_GATES_MET");assert.ok(first.attempted>=2);assert.ok(m.summary().known>=2);const prev=calls;
 const restarted=M.open("test","r1",{dir});const second=run(restarted);assert.equal(second.stop,"QUALITY_GATES_MET");assert.equal(second.attempted,0);assert.equal(second.reused,1);assert.equal(calls,prev);assert.ok(restarted.preference(["NO_CLEAR"],first.winner.action)>0);
 const changed=M.open("test","r2",{dir});assert.equal(changed.lookup(M.digest(first.winner.design)),null);const third=run(changed);assert.equal(third.stop,"QUALITY_GATES_MET");assert.equal(third.attempted,1);assert.ok(calls>prev);
 // An exact failure also reuses its measured evidence rather than running the engine again.
 assert.equal(restarted.lookup(M.digest(seed)).best.result,"lost");
 const failedId=M.digest(seed);fs.rmSync(path.join(dir,"measurements","r1",failedId+".json"));assert.equal(restarted.lookup(failedId),null);assert.ok(restarted.failure(failedId).flags.includes("NO_CLEAR"));assert.equal(changed.failure(failedId),null);
 const skipped=A.refine({seed,evaluate:(d,node)=>node.parent===null?{...evaluate(d,restarted),reusedEvaluation:true}:{knownFailure:{flags:["NO_CLEAR"]}},featureActive:()=>true,budget:1});
 assert.ok(skipped.history.some(x=>x.skipped));assert.equal(skipped.attempted,0);

 const meta=require("./self-improve.cjs"),policy={};const a={action:"control",score:10,qualityReasons:["FRAGILE_CLEAR"],winCount:2,bestHp:10};for(let i=0;i<4;i++)meta.update(policy,a,{...a,action:"bad",score:0,bestHp:5});assert.equal(policy.FRAGILE_CLEAR.mode,"switch");meta.update(policy,a,{...a,action:"good",score:100000,qualityReasons:[],bestHp:90});assert.ok(meta.rank(policy,a.qualityReasons,"good")>meta.rank(policy,a.qualityReasons,"bad"));assert.ok(meta.variants(policy,a.qualityReasons,{v:10},[{action:"good",design:{v:20}}]).length);console.log("Lab learning persistence passed: learned repairs, failed measurement reuse, saved frontier, revision invalidation.");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
