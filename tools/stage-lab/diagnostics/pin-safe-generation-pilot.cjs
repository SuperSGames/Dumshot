"use strict";
// Compare current generation with an opt-in center-corridor placement prior.
// Generate cover first, then entrances using original constraints; no production edit.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),Module=require("node:module"),crypto=require("node:crypto");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../.."));
const file=path.join(root,"tools/stage-lab/lab-core.cjs"),source=fs.readFileSync(file,"utf8"),L=require(file);
const req=n=>require(path.join(root,"tools/stage-lab",n+".cjs"));
const P=req("design-priors"),E=req("economy"),Q=req("candidate-policy");
const R=req("region-batch").factory(L),batch=R.init({mapSeed:50});
const checkpoint=JSON.parse(fs.readFileSync(path.join(root,"tools/stage-lab/region-batches/region-1-seed-50.json")));
function patched(){
 const v=process.env.LAB_GEN_PRIOR??"cover-selection";
 const anchor=v==="early-filter"?'const fits=(col,row)=>{if(occupied.has(col+","+row))return false;':'||rowFill(q.row)>=2||street&&q.col===2)continue;';
 const replacement=v==="early-filter"?'const fits=(col,row)=>{if(col===2||occupied.has(col+","+row))return false;':'||rowFill(q.row)>=2||q.col===2)continue;';
 assert.equal(source.split(anchor).length,2);
 const code=source.replace(anchor,replacement);
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(code,file);
 return m.exports;
}
const integrated=source.includes("(street||input.pinSafeCover===true)&&q.col===2")&&(process.env.LAB_GEN_PRIOR??"cover-selection")==="cover-selection";
const candidate=integrated?L:patched(),stages=(process.env.LAB_GEN_STAGES??"1-3,1-8,1-11,1-14,1-16,1-21").split(","),arms=(process.env.LAB_GEN_ARMS??"baseline,pin-safe").split(",");
const start=performance.now(),rows=[];
const othersFor=s=>checkpoint.stages.filter(x=>x.id!==s.id&&x.draft).map(x=>x.draft);
function generate(core,s,pr,enabled){
 const d=core.draftCandidate({...s.settings,tuning:pr.tuning,seed:s.settings.seed,...(enabled&&integrated?{pinSafeCover:true}:{})});
 const large=d.waves.find(w=>w.screenPattern);
 if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}
 P.transferTiming(d,pr);return d;
}
function preflight(c,d,others){
 const b=c.compile(d),spawn=c.spawnQuality(b.definition),density=c.densityQuality(d,b.definition),composition=c.requiredComposition(d,b.definition);
 const flags=[...b.unsupported,...spawn.flags,...density.flags,...composition];
 const maxSimilarity=Math.max(0,...c.similarities(d,others).map(x=>x.score));
 if(maxSimilarity>=.85)flags.push("DUPLICATE");
 return {passed:!flags.length&&spawn.passed&&density.passed,flags,maxSimilarity};
}
function earlyIdle(core,d){
 const p=core.previewIdle(d);if(!p.passed)return {passed:false,phase:"primary",reason:p.reason,seed:p.seed,mode:p.mode};
 const min=E.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state;
 for(const seed of new Set([1,min.seed]))for(const mode of ["real-no-input","fixed-origin"]){
  const q=core.previewIdle(d,{seed,mode,minimum:true});if(!q.passed)return {passed:false,phase:"minimum",reason:q.reason,seed,mode};
 }
 return {passed:true};
}
console.log(JSON.stringify({type:"start",sourceHash:crypto.createHash("sha256").update(source).digest("hex"),mapSeed:50,prior:process.env.LAB_GEN_PRIOR??"cover-selection",stages,arms,scope:"single matched-seed candidate per arm/stage; alternate placement prior only; current engine, all unchanged proof gates"}));
for(const id of stages){
 const s=batch.stages.find(x=>x.displayId===id),pr=P.select(s,0,[]),others=othersFor(s);
 let reference;
 for(const arm of arms){
  const t=performance.now(),c=arm==="pin-safe"?candidate:L,row={id,role:s.concept.role,arm,profile:{tier:pr.tier,difficulty:pr.difficulty,duration:pr.duration},seed:s.settings.seed};
  try{
   const d=generate(c,s,pr,arm==="pin-safe"),def=c.compile(d).definition;
   row.population=def.spawns.length;row.objects=def.obstacles.length;row.turrets=def.turrets.length;
   row.centralObstacles=d.obstacles.filter(o=>o.col<=2&&o.col+(c.OBSTACLES[o.kind]??1)>2).length;
   if(arm==="baseline")reference=d;
   if(reference&&arm!=="baseline"){
    if((process.env.LAB_GEN_PRIOR??"cover-selection")==="cover-selection"&&["stone","asphalt"].includes(d.terrain))assert.deepEqual(d,reference,"already-safe street draft changed");
    for(const k of ["id","displayId","tier","difficulty","duration","pattern","terrain","progression","tuning","turrets","criteria","rewards"])assert.deepEqual(d[k],reference[k],k+" diverged");
    const profileOf=q=>q.waves.map(w=>[w.type,w.count,w.screenPattern??false]);
    assert.deepEqual(profileOf(d),profileOf(reference),"enemy population/type changed");
   }
   row.preflight=preflight(c,d,others);if(!row.preflight.passed||process.env.LAB_GEN_DRAFT_ONLY==="1")continue;
   const trace=c.previewCameraTrace(d,{seed:1,mode:"real-no-input"});
   row.exact={passed:trace.passed,reason:trace.reason,result:trace.result,tick:Math.round(trace.seconds*60),hp:trace.hp,drift:trace.camera.maxDrift,overlap:trace.overlap};
   if(!trace.passed){
    if(process.env.LAB_GEN_MEASURED==="1"&&arm==="pin-safe"&&["IDLE_CLEAR","IDLE_SURVIVED"].includes(trace.reason)){
     const result=c.measuredRepair(d,{flags:[trace.reason],basic:{primary:trace}},others,[],0,{});
     row.measured={improved:result?.improved===true,selected:result?.learning?.selected,rows:result?.learning?.rows?.map(({kind,scenarioPassed,result,hp,gain,fullPassed,fullFlags,regressed})=>({kind,scenarioPassed,result,hp,gain,fullPassed,fullFlags,regressed})),full:result?.report&&{passed:result.report.passed,flags:result.report.flags}};
     if(result?.report?.passed){row.local={passed:true,flags:result.report.flags};if(process.env.LAB_SAVE_PASSES)fs.writeFileSync(path.join(process.env.LAB_SAVE_PASSES,id+"-measured.json"),JSON.stringify(result.draft,null,2));}
    }
    continue;
   }
   row.idle=earlyIdle(c,d);if(!row.idle.passed)continue;
   const q=c.previewRoute(d,pr.probe??0)??d;
   const r=c.screenCandidate(q,others);
   row.local={passed:r.passed,flags:r.flags,primaryIdle:r.basic?.primary?.passed,minimumIdle:r.basic?.minimum?.passed};
   if(r.passed&&process.env.LAB_SAVE_PASSES)fs.writeFileSync(path.join(process.env.LAB_SAVE_PASSES,id+"-"+arm+".json"),JSON.stringify(q,null,2));
  }catch(e){row.error=e.message;}
  finally{row.elapsedMs=Math.round(performance.now()-t);rows.push(row);console.log(JSON.stringify(row));}
 }
}
console.log(JSON.stringify({type:"end",elapsedMs:Math.round(performance.now()-start),arms:Object.fromEntries(arms.map(arm=>{const r=rows.filter(x=>x.arm===arm);return [arm,{attempts:r.length,preflight:r.filter(x=>x.preflight?.passed).length,exact:r.filter(x=>x.exact?.passed).length,idle:r.filter(x=>x.idle?.passed).length,localTested:r.filter(x=>x.local).length,localPassed:r.filter(x=>x.local?.passed).length,elapsedMs:r.reduce((a,x)=>a+x.elapsedMs,0)}];})),regionTested:false}));
