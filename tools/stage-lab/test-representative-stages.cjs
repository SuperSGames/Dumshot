"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),S=require("./representative-stages.cjs"),B=require("./game-bridge.cjs"),L=require("./lab-core.cjs"),R=require("./research-v3.cjs").factory({});const out=process.argv[2]??"representative-review";fs.mkdirSync(out,{recursive:true});
(async()=>{const r=await require("./representative-parallel.cjs").buildParallel(e=>console.log("LAB_PROGRESS "+JSON.stringify(e)));assert.equal(r.stages.length,5);assert.equal(new Set(r.stages.map(x=>x.key)).size,5);assert.equal(new Set(r.stages.map(x=>x.pack.compiledDigest)).size,5);assert.equal(r.diversity.pairs.length,10);
for(const s of r.stages){const p=s.pack;B.resolve(p);assert.ok(B.buildPreview(p).includes("설계 전투 시작"));const {C,labBridge}=new Function(B.buildRuntime(p)+";return {C,labBridge};")(),g=labBridge.start(),route=R.makeRoute(s.draft,s.best.policy);let i=0;
 while(!g.result){while(i+1<route.length&&route[i+1][0]<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];labBridge.step(g,C.TICK);}
 assert.equal(g.result,s.best.result);assert.equal(g.kills,s.best.kills);assert.equal(g.tick,s.best.ticks);assert.ok(Math.abs(g.hp-s.best.hp)<=.0051);assert.equal(g.escaped,s.best.escaped);
 fs.writeFileSync(path.join(out,s.key+".json"),JSON.stringify(p,null,2));console.log("STAGE_RESULT "+JSON.stringify({key:s.key,name:s.name,attempt:s.attempt,variant:s.variant,winCount:s.winCount,easiest:s.easiest,search:s.search,best:s.best,idle:s.idle,flags:s.flags,runs:s.runs.map(x=>({policy:x.policy,result:x.result,hp:x.hp,kills:x.kills,escaped:x.escaped}))}));
}
fs.writeFileSync(path.join(out,"report.json"),JSON.stringify(S.list(r),null,2));console.log("DIVERSITY "+JSON.stringify(r.diversity));console.log("SAMPLE_QUALITY "+JSON.stringify({ready:r.sampleQualityReady,remaining:r.stages.filter(x=>x.flags.length).map(x=>({key:x.key,flags:x.flags}))}));

})().catch(e=>{console.error(e);process.exitCode=1;});
