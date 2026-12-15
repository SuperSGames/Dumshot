"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../.."));
const req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const L=req("lab-core"),Q=req("candidate-policy"),P=req("design-priors");
const b=require(path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json")),ids=(process.env.LAB_TARGET_IDS??"1-2,1-3").split(",");
const begin=performance.now(),rows=[];
function preflight(d){
 try{const c=L.compile(d),s=L.spawnQuality(c.definition),de=L.densityQuality(d,c.definition),flags=[...c.unsupported,...s.flags,...de.flags,...L.requiredComposition(d,c.definition)];return {passed:!flags.length&&s.passed&&de.passed,flags};}catch(e){return {passed:false,flags:["INVALID_LAYOUT"],error:e.message};}
}
function recreate(s,base,plan,pin){
 const d=L.draftCandidate({...plan,progression:base.progression,routeStyle:base.routeStyle==="custom"?plan.routeStyle:base.routeStyle,seed:base.seed,attempt:base.attempt,tuning:base.tuning,turretCount:base.turretCount,packBurst:base.packBurst,pinSafeCover:pin});
 const large=d.waves.find(w=>w.screenPattern),old=base.waves.find(w=>w.screenPattern);
 if(large&&old){for(const k of ["cooldown","damageFactor","bulletSpeed"])if(Number.isFinite(old[k]))large[k]=old[k];}
 P.transferTiming(d,{tier:base.tier,difficulty:base.difficulty,timing:base.turrets});
 for(const k of ["id","displayId","tier","difficulty","duration","pattern","terrain","progression","criteria","rewards","tuning","turrets"])assert.deepEqual(d[k],base[k],"recipe mismatch "+k);
 assert.deepEqual(d.waves.map(w=>[w.type,w.count,w.screenPattern]),base.waves.map(w=>[w.type,w.count,w.screenPattern]),"population mismatch");
 return d;
}
for(const id of ids){
 const s=b.stages.find(x=>x.displayId===id),p=Q.plan(s),plan=b.blueprint.entries.find(x=>x.id===s.id).settings,others=b.stages.filter(x=>x!==s&&x.draft).map(x=>x.draft);
 for(const arm of ["existing-variant2","targeted-pin"]){
  const t=performance.now(),row={id,role:s.concept.role,arm,baseFlags:p.flags,baseSeed:p.base?.seed,scenario:p.idleScenario};
  try{
   let d;
   if(arm==="existing-variant2"){
    const choice=Q.propose(L,s,2,others,preflight,{profiles:[]});row.strategy=choice.strategy;row.margin=choice.margin;d=choice.draft;
    if(!d){row.reason=choice.flags;continue;}
   }else{
    const old=L.previewCameraTrace(p.base,p.idleScenario);row.before={passed:old.passed,reason:old.reason,drift:old.camera.maxDrift};
    if(old.passed||old.camera.maxDrift<24)continue;
    d=recreate(s,p.base,plan,true);
    row.recipePreserved=true;
    row.preflight=preflight(d);if(!row.preflight.passed)continue;
    row.exact=L.previewIdle(d,p.idleScenario);if(!row.exact.passed){row.exact={passed:false,reason:row.exact.reason,hp:row.exact.hp};continue;}
    row.allPreview=L.previewIdle(d);if(!row.allPreview.passed){row.allPreview={passed:false,reason:row.allPreview.reason,hp:row.allPreview.hp};continue;}
    d=L.previewRoute(d,s.lastChoice?.probe??0)??d;row.strategy="targeted-pin-redesign";
   }
   row.preflight=preflight(d);if(!row.preflight.passed)continue;
   const r=L.screenCandidate(d,others);
   row.local={passed:r.passed,flags:r.flags,primaryIdle:r.basic?.primary?.passed,minimumIdle:r.basic?.minimum?.passed,fingerprint:r.baseline?.fingerprint};
   if(r.passed&&process.env.LAB_SAVE_PASSES)fs.writeFileSync(path.join(process.env.LAB_SAVE_PASSES,id+"-"+arm+".json"),JSON.stringify(d,null,2));
  }catch(e){row.error=e.message;}
  finally{row.elapsedMs=Math.round(performance.now()-t);rows.push(row);console.log(JSON.stringify(row));}
 }
}
console.log(JSON.stringify({type:"end",elapsedMs:Math.round(performance.now()-begin),rows:rows.length,localPassed:rows.filter(x=>x.local?.passed).length,regionTested:false}));
