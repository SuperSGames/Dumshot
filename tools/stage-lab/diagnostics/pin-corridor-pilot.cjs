"use strict";
// Candidate-only generation: keep every obstacle and combat field, move central
// obstacle columns only, and require existing structural/exact/full local gates.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../..")),req=n=>require(path.join(root,n));
const L=req("tools/stage-lab/lab-core.cjs"),P=req("tools/stage-lab/design-priors.cjs"),E=req("tools/stage-lab/economy.cjs");
const batch=req("tools/stage-lab/region-batch.cjs").factory(L).init({mapSeed:50});
const fixtures=req("tools/stage-lab/reports/lab-edge-witness-fixtures-534.json");
function generated(id) {const s=batch.stages.find(x=>x.displayId===id),pr=P.select(s,0,[]),d=L.draftCandidate({...s.settings,tuning:pr.tuning,seed:s.settings.seed});const large=d.waves.find(w=>w.screenPattern);if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}P.transferTiming(d,pr);return {key:"generated "+id,draft:d,scenario:{seed:1,mode:"real-no-input",minimum:false}};}
const cases=[...fixtures.map(({stage,...x})=>({key:"fixed "+stage,...x})),generated("1-8"),generated("1-14"),generated("1-16")];
const traceRows=fs.readFileSync(process.env.LAB_NAV_REPORT??"/tmp/dumshot-chase-boundary.jsonl","utf8").trim().split("\n").map(JSON.parse).filter(x=>x.variant==="baseline");
const begin=performance.now(),rows=[];
function preflight(d){
 let c;try{c=L.compile(d);}catch(e){return {passed:false,flags:["INVALID_LAYOUT"],error:e.message};}
 const sp=L.spawnQuality(c.definition),de=L.densityQuality(d,c.definition);
 const flags=[...c.unsupported,...L.requiredComposition(d,c.definition),...sp.flags,...de.flags];
 return {passed:!flags.length&&sp.passed&&de.passed,flags};
}
function variants(d,first){
 const coversCenter=o=>o.col<=2&&o.col+(L.OBSTACLES[o.kind]??1)>2;
 const fixed=new Set(first.map(o=>o.col+":"+o.row+":"+o.kind));
 const source=d.obstacles.map((o,i)=>({o,i})).filter(({o})=>coversCenter(o));
 const out=[],seen=new Set();
 for(const scope of ["witness-first","center-corridor"])for(const side of [-1,1]){
  const q=structuredClone(d),changes=[],target=source.filter(({o})=>scope==="center-corridor"||fixed.has(o.col+":"+o.row+":"+o.kind));
  for(const {i} of target){
   const o=q.obstacles[i],from=o.col,w=L.OBSTACLES[o.kind]??1;
   // Keep each object at the same row and avoid replacing edge ingress with another obstruction.
   // Two-wide masks may move to edge only if all existing gates allow it.
   const legal=[0,1,2,3,4].filter(col=>col+w<=5&&!(col<=2&&col+w>2)&&!q.obstacles.concat(q.turrets).some(z=>z!==o&&z.row===o.row&&col<z.col+(L.OBSTACLES[z.kind]??1)&&col+w>z.col));
   const choices=legal.sort((a,b)=>(Math.abs(a-from)*2+(Math.sign(a-from)===side?0:1)+Number(a===0||a+w===5)*4)-(Math.abs(b-from)*2+(Math.sign(b-from)===side?0:1)+Number(b===0||b+w===5)*4));
   if(!choices.length)continue;
   o.col=choices[0];changes.push({i,col:from,to:o.col,row:o.row,kind:o.kind});
  }
  if(!changes.length)continue;
  q.revision=(q.revision??1)+1;
  const restored=structuredClone(q);restored.revision=d.revision;for(const c of changes)restored.obstacles[c.i].col=c.col;
  assert.deepEqual(restored,d,"only obstacle columns and revision may change");
  const digest=crypto.createHash("sha256").update(JSON.stringify(q)).digest("hex");
  if(seen.has(digest))continue;seen.add(digest);
  out.push({scope,side,changes,draft:q,digest});
 }
 return out;
}
for(const c of cases){
 const t=traceRows.find(r=>r.key===c.key);assert(t,"missing baseline trace "+c.key);
 if(t.summary.passed){console.log(JSON.stringify({key:c.key,control:true,proposals:0,reason:"passed exact idle; do not repair"}));continue;}
 const blockers=t.pinRuns[0]?.first?.blockers??[];
 if(!blockers.length)continue;
 for(const p of variants(c.draft,blockers)){
  const s=performance.now(),row={key:c.key,scope:p.scope,side:p.side,changes:p.changes,digest:p.digest,preflight:preflight(p.draft),oldTick:t.summary.tick};
  if(row.preflight.passed){
   const trace=L.previewCameraTrace(p.draft,c.scenario),cam=trace.camera;
   row.exact={passed:trace.passed,reason:trace.reason,result:trace.result,hp:trace.hp,tick:Math.round(trace.seconds*60),maxDrift:cam.maxDrift,firstOverlap:cam.firstOverlap?.tick??null,terminalStuck:cam.terminalStuck?.tick??null};
   if(trace.passed){
    const idle=L.previewIdle(p.draft);
    row.preview={passed:idle.passed,reason:idle.reason};
    if(idle.passed){
     const q=L.previewRoute(p.draft,0)??p.draft;
     const r=L.screenCandidate(q,[]);
     row.local={passed:r.passed,flags:r.flags,primaryIdle:r.basic?.primary?.passed,minimumIdle:r.basic?.minimum?.passed};
    }
   }
  }
  row.elapsedMs=Math.round(performance.now()-s);rows.push(row);console.log(JSON.stringify(row));
 }
}
console.log(JSON.stringify({type:"end",n:rows.length,preflight:rows.filter(r=>r.preflight.passed).length,exact:rows.filter(r=>r.exact?.passed).length,localTested:rows.filter(r=>r.local).length,localPassed:rows.filter(r=>r.local?.passed).length,elapsedMs:Math.round(performance.now()-begin),regionTested:false}));
