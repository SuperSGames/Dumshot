"use strict";
// Candidate-only pressure repair using a measured, legal upgraded build.
// Retain every original local gate; no growth pass is imported from evidence.
const fs=require("node:fs"),assert=require("node:assert/strict");
function traceSource(C,d,def,row){
 const state=structuredClone(row.state),idle=row.idle;state.seed=idle.seed;
 const g=C.verificationStart(state,d.id,def),actors=new Map();g.labNoFX=true;g.trace=[];
 const remember=()=>{for(const e of g.enemies)if(e.behavior?.screenPattern)actors.set(e.uid,{bornTick:e.bornTick,kind:e.type,lastY:e.y});};
 while(!g.result&&g.tick<(d.duration+45)*60){
  remember();g.targetX=idle.mode==="real-no-input"?g.x:207;g.targetY=idle.mode==="real-no-input"?g.y:460;C.step(g,C.TICK);
 }
 if(g.result!=="won"||g.kills!==idle.kills||Math.abs(g.hp-idle.hp)>1e-7)return null;
 const launches=new Map(g.trace.filter(e=>e.event==="launch").map(e=>[e.id,e])),hits=g.trace.filter(e=>e.event==="hit"),groups=new Map();
 for(const h of hits){const a=actors.get(h.source??launches.get(h.id)?.source);if(!a)continue;const k=a.bornTick+":"+a.kind,q=groups.get(k)??{...a,hits:0,damage:0};q.hits++;q.damage+=launches.get(h.id)?.damage??0;groups.set(k,q);}
 const best=[...groups.values()].sort((a,b)=>b.hits-a.hits)[0];
 if(best&&best.hits>=2&&best.hits===hits.length)return {...best,mode:"hits"};
 // A no-hit tracked fan can fail to reach the stationary target at all.
 if(hits.length)return null;
 const unreachable=[...actors.entries()].map(([id,a])=>({...a,launches:[...launches.values()].filter(x=>x.source===id).length,playerY:g.y})).filter(a=>{
  const w=d.waves.find(w=>w.screenPattern&&w.tick===a.bornTick&&w.type===a.kind);
  return a.launches>=2&&w?.attack==="fan"&&w.aimMode==="track"&&w.motion==="stationary"&&w.bulletCount%2===0&&w.bulletLife<5&&w.bulletSpeed*w.bulletLife<Math.abs(a.playerY-a.lastY);
 });
 return unreachable.length===1?{...unreachable[0],mode:"reach"}:null;
}
function propose(L,C,d,row){
 if(!row?.state||row.idle?.reason!=="IDLE_CLEAR"||!["real-no-input","fixed-origin"].includes(row.idle.mode))return {reason:"no exact upgraded idle clear"};
 const def=L.compile(d).definition,source=traceSource(C,d,def,row);
 if(!source)return {reason:"no uniquely observed large projectile actor"};
 const indices=d.waves.map((w,i)=>w.screenPattern&&w.tick===source.bornTick&&w.type===source.kind?i:-1).filter(i=>i>=0);
 if(indices.length!==1)return {reason:"ambiguous large actor",source};
 const i=indices[0],w=d.waves[i],trials=[];
 if(!(w.damageFactor>0))return {reason:"unsupported damage factor",source};
 const variants=source.mode==="reach"?[
  {bulletCount:Math.min(11,w.bulletCount+1),bulletLife:5},
  {bulletCount:Math.min(11,w.bulletCount+1),bulletLife:5,damageFactor:Math.round((w.damageFactor+.08)*1000)/1000},
  {bulletCount:Math.min(11,w.bulletCount+1),bulletLife:5,damageFactor:Math.round((w.damageFactor+.08)*1000)/1000,cooldown:Math.max(1.1,Math.round(w.cooldown*.6875*100)/100)}
 ]:[.04,.06,.08].map(delta=>({damageFactor:Math.round((w.damageFactor+delta)*1000)/1000})).filter(v=>v.damageFactor<=w.damageFactor*1.2+1e-9);
 for(let n=0;n<variants.length&&n<4;n++){
  const variant=variants[n],q=structuredClone(d),z=q.waves[i];Object.assign(z,variant);q.revision=(q.revision??1)+1;
  const b=L.compile(q);if(b.unsupported.length||!L.spawnQuality(b.definition).passed||!L.densityQuality(q,b.definition).passed||L.requiredComposition(q,b.definition).length)continue;
  const idle=L.idleDeathTest(q,b.definition,row.state);
  if(!idle.passed){
   trials.push({variant,idle:idle.reason,hp:idle.hp});
   // Only after measured reach repair failed can a bounded damage estimate
   // be tried. Never treat this estimate as a proof or change local gates.
   if(source.mode==="reach"&&n===2&&idle.reason==="IDLE_CLEAR"&&idle.hp>0&&idle.hp<row.idle.hp){
    const estimate=Math.ceil(z.damageFactor*row.idle.hp/(row.idle.hp-idle.hp)*1.02*100)/100;
    if(estimate>z.damageFactor&&estimate<=w.damageFactor*1.5)variants.push({...variant,damageFactor:estimate});
   }
   continue;
  }
  const margin=L.previewMargin(q,true);trials.push({variant,margin});
  if(margin<25)continue;
  const basic=L.basicGate(q,b);if(!basic.passed){trials.push({variant,basic:basic.flags});continue;}
  return {draft:q,source,trials,margin,idleRows:idle.rows.length};
 }
 return {reason:"bounded pressure repair exhausted",source,trials};
}
function run(checkpoint,evidencePath,output){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),cert=require("./region-certification.cjs"),b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),e=JSON.parse(fs.readFileSync(evidencePath,"utf8")),s=b.stages.find(s=>s.displayId===e.displayId);
 assert(s?.draft&&cert.localMatches(L,b,s),"current local draft required");assert.equal(e.proofRevision,L.proofRevision());assert.equal(e.cohortDigest,cert.cohortDigest(L,b));assert.equal(e.fingerprint,L.fingerprintDraft(s.draft));
 assert(e.flags?.includes("UPGRADED_IDLE_CLEAR"),"actual idle failure required");
 const row=e.rows.find(r=>r.idle?.reason==="IDLE_CLEAR"),r=propose(L,C,s.draft,row);
 if(r.draft)fs.writeFileSync(output,JSON.stringify(r.draft,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify({...r,draft:!!r.draft,output:r.draft?output:null,scope:"candidate preview, full local and growth gates still required"}));return r;
}
module.exports={traceSource,propose,run};
if(require.main===module){const [checkpoint,evidence,output]=process.argv.slice(2);if(!checkpoint||!evidence||!output)throw Error("usage: growth-idle-recovery-pilot.cjs checkpoint evidence.json candidate.json");try{run(checkpoint,evidence,output);}catch(e){console.error(e.stack);process.exitCode=1;}}
