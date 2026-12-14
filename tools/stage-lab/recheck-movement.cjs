"use strict";
const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
const rows=require("./reports/fresh-50-v7-drafts.json");
// Exercise a low, off-centre hold before the expensive route matrix.
function holdGate(draft){
 const {id,state,definition}=L.playtestPrepare(draft);
 const g=C.verificationStart({...structuredClone(state),seed:1},id,structuredClone(definition));
 const monitor=L.stuckMonitor();
 while(!g.result&&g.tick<(draft.duration+45)*60){
  g.targetX=80;g.targetY=600;
  C.step(g,C.TICK);
  const stuck=monitor(g);
  if(stuck)return {passed:false,flags:["MONSTER_STUCK"],stuck};
 }
 return null;
}
for(const [i,{stage,draft}] of rows.entries()){
 if(i%4!==Number(process.argv[2])&&stage!==process.argv[2])continue;
 const start=Date.now();
 const r=holdGate(draft)??L.screenCandidate(draft,rows.filter(s=>s.stage!==stage).map(s=>s.draft));
 console.log(JSON.stringify({stage,engine:C.version,passed:r.passed,flags:r.flags,stuck:r.stuck,fingerprint:C.fingerprint(L.compile(draft).definition),ms:Date.now()-start}));
}

// Try measured remedies, then route repair. Retain the other nine in the diversity check.
if(process.argv[2]==="repair"){
 const entry=rows.find(x=>x.stage===process.argv[3]);
 const others=rows.filter(x=>x!==entry).map(x=>x.draft);
 const start=Date.now();
 const initial=L.screenCandidate(entry.draft,others);
 const measured=L.measuredRepair(entry.draft,initial,others);
 const result=measured?.improved
  ? {draft:measured.draft,report:L.screenCandidate(measured.draft,others),repaired:true,source:"measured"}
  : L.repairLocalRoute(entry.draft,others,initial);
 const {draft,report,repaired,source}=result;
 console.log(JSON.stringify({stage:entry.stage,engine:C.version,passed:report.passed,flags:report.flags,
  fingerprint:C.fingerprint(L.compile(draft).definition),ms:Date.now()-start,repaired,source,draft:report.passed?draft:undefined}));
}

// node recheck-movement.cjs merge shard0 ... shard3 [repair files...]
if(["merge","preview"].includes(process.argv[2])){
 const fs=require("node:fs"),assert=require("node:assert/strict");
 const records=process.argv.slice(3).flatMap(file=>fs.readFileSync(file,"utf8").trim().split("\n").filter(Boolean).map(line=>JSON.parse(line)));
 const winners=[];
 const results=rows.map(({stage,draft})=>{
  const original=records.filter(r=>r.stage===stage&&r.repaired===undefined);
  if(!original.length&&process.argv[2]==="preview")return {stage,engine:C.version,passed:false,flags:["PENDING"]};
  assert.equal(original.length,1);
  const initial=original[0];
  assert.equal(initial.engine,C.version);
  assert.equal(initial.fingerprint,C.fingerprint(L.compile(draft).definition));
  const repair=records.find(r=>r.stage===stage&&r.repaired&&r.passed);
  const {draft:fixed,...row}=repair??initial;
  assert.equal(row.engine,C.version);
  if(repair){
   assert(!initial.passed&&fixed&&fixed.id===draft.id);
   assert.equal(holdGate(fixed),null,"repaired route failed hold check");
   row.initial=initial;
  }
  if(row.passed){
   const candidate=fixed??draft;
   assert.equal(row.fingerprint,C.fingerprint(L.compile(candidate).definition));
   assert(!L.similarities(candidate,winners.map(w=>w.draft)).some(q=>q.score>=.85));
   winners.push({stage,draft:candidate,fingerprint:row.fingerprint});
  }
  return row;
 });
 const base=__dirname+"/reports/movement-"+C.version.replaceAll(".","");
 fs.writeFileSync(base+".json",JSON.stringify({engine:C.version,wins:winners.length,rows:results},null,2)+"\n");
 fs.writeFileSync(base+"-drafts.json",JSON.stringify(winners)+"\n");
}
