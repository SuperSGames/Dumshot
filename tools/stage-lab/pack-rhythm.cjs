"use strict";
const C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs");
function replay(d,mode,seed=1){
 const {id,state,definition}=L.playtestPrepare(d);
 const g=C.verificationStart({...state,seed},id,definition);
 let i=0,first=null,early=0,bursts=0,best=0,earlyHp=0;
 while(!g.result&&g.tick<(d.duration+45)*60){
  if(mode==="route"){
   while(d.route[i+1]?.[0]<=g.tick)i++;
   [,g.targetX,g.targetY]=d.route[i];
  }
  const k=g.kills;
  C.step(g,C.TICK);
  if(g.kills>k)first??=g.tick;
  best=Math.max(best,g.kills-k);
  if(g.kills-k>=2)bursts++;
  if(g.tick<=600){early=g.kills;earlyHp=g.hp}
 }
 return {mode,result:g.result??"timeout",first,early,earlyHp,bursts,best,hp:g.hp,kills:g.kills};
}
function tune(d){
 const q=structuredClone(d);q.packBurst=true;q.revision++;
 return q;
}
module.exports={replay,tune};
if(require.main===module)for(const {draft,stage} of require("./reports/movement-532-drafts.json")){
 if(stage!==process.argv[2])continue;
 for(const q of [draft,tune(draft)])for(const mode of ["route","idle"])console.log(JSON.stringify({stage,burst:!!q.packBurst,...replay(q,mode)}));
}

if(require.main===module&&process.argv[2]==="screen"){
 const entries=require("./reports/movement-532-drafts.json");
 const chosen=entries.find(x=>x.stage===process.argv[3]);
 const draft=tune(chosen.draft);
 const {definition}=L.playtestPrepare(draft);
 const r=L.screenCandidate(draft,entries.filter(x=>x!==chosen).map(x=>tune(x.draft)));
 console.log(JSON.stringify({stage:chosen.stage,engine:C.version,fingerprint:C.fingerprint(definition),
  passed:r.passed,flags:r.flags,payoff:r.basic?.rhythm?.payoff,rate:r.simpleWinRate,
  minPayoff:r.basic?.minimumRhythm?.payoff}));
}

if(require.main===module&&process.argv[2]==="merge"){
 const fs=require("node:fs"),assert=require("node:assert/strict");
 const previous=require("./reports/movement-532-drafts.json");
 const rows=process.argv.slice(3).map(path=>JSON.parse(fs.readFileSync(path,"utf8")));
 assert.equal(rows.length,previous.length);
 const winners=[];
 for(const {stage,draft} of previous){
  const row=rows.find(r=>r.stage===stage),q=tune(draft);
  assert.equal(row.engine,C.version);
  assert.equal(row.fingerprint,C.fingerprint(L.playtestPrepare(q).definition));
  if(row.passed){
   assert(row.payoff.groups>=Math.ceil(q.duration/8));
   winners.push({stage,draft:q,fingerprint:row.fingerprint});
  }
 }
 assert(winners.length);
 const base=__dirname+"/reports/burst-"+C.version.replaceAll(".","");
 fs.writeFileSync(base+".json",JSON.stringify({engine:C.version,wins:winners.length,rows},null,2)+"\n");
 fs.writeFileSync(base+"-drafts.json",JSON.stringify(winners)+"\n");
}
