const path=require('node:path'),repo=path.resolve(process.env.DUMSHOT_REPO??process.cwd());
const lab=name=>require(path.join(repo,'tools/stage-lab',name+'.cjs'));
const L=lab('lab-core'),R=lab('region-batch').factory(L),P=lab('design-priors');
const b=R.init({mapSeed:50});
const stages=['1-3','1-8','1-14','1-21','1-16','1-24'];
const begin=performance.now(),rows=[];
for(const id of stages){
 const stage=b.stages.find(s=>s.displayId===id);
 for(let variant=0;variant<3;variant++){
  const pr=P.select(stage,variant,[]);
  const d=L.draftCandidate({...stage.settings,tuning:pr.tuning,seed:((stage.settings.seed??42)+104729*variant)%2147483648});
  const large=d.waves?.find(w=>w.screenPattern);
  if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}
  P.transferTiming(d,pr);
  const c=L.compile(d),spawn=L.spawnQuality(c.definition),density=L.densityQuality(d,c.definition),composition=L.requiredComposition(d,c.definition);
  const row={stage:id,role:stage.concept.role,pattern:stage.settings.pattern,terrain:stage.settings.terrain,variant,seed:d.seed,preflight:!c.unsupported.length&&spawn.passed&&density.passed&&!composition.length};
  if(row.preflight){
   const idle=L.previewIdle(d);
   Object.assign(row,{idle:idle.passed,reason:idle.reason,result:idle.result,hp:idle.hp,witness:idle.witness&&{reason:idle.witness.reason,type:idle.witness.type,entryComplete:idle.witness.entryComplete,nearby:idle.witness.nearby,nearEnemies:idle.witness.nearEnemies?.length}});
   if(idle.passed&&performance.now()-begin<25000&&id==='1-16'&&variant===0){
    const route=L.previewRoute(d,pr.probe??0)??d,r=L.screenCandidate(route,[]);
    row.local={passed:r.passed,flags:r.flags};
   }
  }else row.flags=[...c.unsupported,...composition,...(!spawn.passed?['SPAWN_GEOMETRY']:[]),...(!density.passed?density.flags:[])];
  rows.push(row);console.log(JSON.stringify(row));
 }
}
console.log(JSON.stringify({n:rows.length,preflightPass:rows.filter(x=>x.preflight).length,idlePass:rows.filter(x=>x.idle).length,elapsedMs:Math.round(performance.now()-begin)}));
