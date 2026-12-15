const assert=require('node:assert/strict'),path=require('node:path');
const repo=path.resolve(process.env.DUMSHOT_REPO??process.cwd()),baseline=process.env.DUMSHOT_BASELINE_REPO??process.argv[2];
assert.ok(baseline,'Set DUMSHOT_BASELINE_REPO to an independent baseline snapshot');
const lab=(root,name)=>require(path.join(path.resolve(root),'tools/stage-lab',name+'.cjs'));
const L=lab(repo,'lab-core'),OLD=lab(baseline,'lab-core'),R=lab(baseline,'region-batch').factory(OLD),P=lab(baseline,'design-priors');
const operatorName=process.env.DUMSHOT_GEOMETRY_OPERATOR??'repairBlockerEntrances';
assert.equal(typeof L[operatorName],'function','missing new repair operator');
const b=R.init({mapSeed:50}),start=performance.now(),rows=[];
const geo=x=>!x.stuck&&!x.overlap;
function raw(s,v){const pr=P.select(s,v,[]),d=OLD.draftCandidate({...s.settings,tuning:pr.tuning,seed:((s.settings.seed??42)+104729*v)%2147483648});const large=d.waves?.find(w=>w.screenPattern);if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}P.transferTiming(d,pr);return d}
function invariant(base,d,core){
 const dropCoordinates=x=>{const{col,row,...rest}=x;return rest};
 const spawnSig=x=>core.compile(x).definition.spawns.map(e=>[e[0],e[1]]);
 const c=core.compile(d),q=core.spawnQuality(c.definition),density=core.densityQuality(d,c.definition),before=core.spawnQuality(core.compile(base).definition);
 assert.deepEqual(d.obstacles.map(dropCoordinates),base.obstacles.map(dropCoordinates));
 assert.deepEqual(d.turrets.map(dropCoordinates),base.turrets.map(dropCoordinates));
 assert.deepEqual(spawnSig(d),spawnSig(base));assert.deepEqual(d.route,base.route);
 assert.ok(!c.unsupported.length&&q.passed&&density.passed&&!core.requiredComposition(d,c.definition).length);
 assert.ok(before.sides.every(s=>q.sides.includes(s))&&q.singleSideWindows<=before.singleSideWindows);
 return d.waves.reduce((n,w,i)=>n+(w.entries??[]).filter((v,j)=>JSON.stringify(v)!==JSON.stringify(base.waves[i].entries[j])).length,0);
}
for(const s of b.stages.filter(s=>['1-3','1-8'].includes(s.displayId))){
 for(let variant=0;variant<3;variant++){
  const base=raw(s,variant),first=OLD.previewIdle(base);
  assert.equal(first.reason,'MONSTER_STUCK');
  const sc={seed:first.seed,mode:first.mode};
  let row={stage:s.displayId,role:s.concept.role,terrain:s.settings.terrain,pattern:s.settings.pattern,variant,seed:base.seed,scenario:sc,before:{reason:first.reason,hp:first.hp,entryComplete:first.witness?.entryComplete,nearby:first.witness?.nearby}};
  for(const [name,core,operator] of [['old',OLD,OLD.repairBlockerCorridor],['new',L,L[operatorName]]]){
   let d=base,proof=first;const trials=[];
   // Two successive witnessed repair trials (second retries original witness when first has no candidate).
   for(let round=0;round<2;round++){
    if(!proof.witness||geo(proof)||proof.passed)break;
    const q=operator(d,proof.witness,round);
    if(!q){trials.push({round,candidate:false});continue}
    const moved=invariant(d,q,core),r=core.previewIdle(q,sc);
    trials.push({round,candidate:true,moved,reason:r.reason,result:r.result,passed:r.passed,geometryClear:geo(r),hp:r.hp,witness:r.witness&&{entryComplete:r.witness.entryComplete,nearby:r.witness.nearby,reason:r.witness.reason}});
    d=q;proof=r;
   }
   let allInputs=null,local=null;
   if(proof.passed){
    const checks=core.previewIdle(d);
    allInputs={passed:checks.passed,reason:checks.reason};
    if(checks.passed&&performance.now()-start<34000){
     const pr=P.select(s,variant,[]),q=core.previewRoute(d,pr.probe??[0,3,1][variant])??d,check=core.screenCandidate(q,[]);
     local={passed:check.passed,flags:check.flags};
    }
   }
   row[name]={trials,finalGeometryClear:geo(proof),exactIdlePassed:proof.passed,allInputs,local};
  }
  rows.push(row);console.log(JSON.stringify(row));
 }
}
console.log(JSON.stringify({summary:true,samples:rows.length,results:Object.fromEntries(['old','new'].map(k=>[k,{trials:rows.flatMap(r=>r[k].trials).length,candidates:rows.flatMap(r=>r[k].trials).filter(t=>t.candidate).length,clearedGeometry:rows.filter(r=>r[k].finalGeometryClear).length,exactIdle:rows.filter(r=>r[k].exactIdlePassed).length,allInputs:rows.filter(r=>r[k].allInputs?.passed).length,local:rows.filter(r=>r[k].local?.passed).length}])),elapsedMs:Math.round(performance.now()-start)}));
