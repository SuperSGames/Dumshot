"use strict";
// A local authored record is only reused for strict if it ran to terminal.
// The distinct repeat occurrences and all 36 exploratory routes survive.
const assert=require("node:assert/strict"),slice=require("../combat-slice.cjs"),{verifyStage}=require("../verify-stages.cjs");
const d={tier:1,duration:5,spawns:[[1,"walker",10,10]],obstacles:[],route:[[0,207,460],[3,250,400]]};
function engine(kind="pass"){
 let calls=0;
 const C={TICK:1/60,GRID_COLS:5,TILE:82.8,enemies:{walker:{}},fingerprint:()=>"fixture",blank:()=>({seed:0}),
 verificationStart(st){calls++;return {tick:0,targetX:207,targetY:460,x:207,y:460,hp:200,maxHp:200,enemies:[{}],hostile:[],result:null,escaped:0,spawnIndex:0,kills:0,threats:{minClearance:Infinity},moved:false};},
 blocked(g){return kind==="collision"&&g.targetX===250;},
 step(g){g.moved||=g.targetX!==207||g.targetY!==460;g.tick++;if(kind==="lowhp"&&g.targetX===250)g.hp=35;if(g.tick===12){g.result=g.moved?"won":"lost";g.hp=g.moved?180:0;g.kills=g.moved?1:0;g.spawnIndex=1;g.enemies=[];}}};
 return {C,count:()=>calls};
}
function journal(){const rows=new Map();return {read:id=>rows.has(id)?{value:structuredClone(rows.get(id))}:null,write:(id,value)=>{rows.set(id,structuredClone(value));}};}
function run(j,kind,local){
 const e=engine(kind);slice.begin({},600000,{},j);
 try{const report=verifyStage(e.C,"1-1",d,null,local?{fastReject:true,maxSimpleWinRate:1,deferExploratory:true}:{});return {report,telemetry:slice.status(),calls:e.count()};}
 finally{assert(!slice.end());}
}
const shared=journal(),local=run(shared,"pass",true),warm=run(shared,"pass",false),cold=run(journal(),"pass",false);
assert(local.report.localPassed);
assert.equal(local.calls,11);
assert.equal(cold.calls,48);
assert.equal(warm.calls,37);
assert.equal(warm.telemetry.diskHits,11);
assert.deepEqual(warm.report,cold.report);
assert.equal(warm.report.candidateCount,38);
assert.equal(warm.report.robustness.length,6);
// A rejected authored early replay may have low HP or overlap, and does
// not possess terminal strict telemetry even if the engine would later win.
for(const kind of ["collision","lowhp"]){
 const j=journal(),a=run(j,kind,true),b=run(j,kind,false),c=run(journal(),kind,false);
 assert.equal(a.report.localPassed,undefined);
 assert.deepEqual(b.report,c.report);
 const authored=b.report.candidateSummary.find(r=>r.name==="authored");
 assert.equal(authored.ticks,12);
 assert.equal(authored.result,"won");
 assert(!b.report.passed);
 assert(kind==="collision"?authored.enemyOverlap>0:authored.minHp===35);
}
console.log(JSON.stringify({scope:"synthetic occurrence/rejection test",localRuns:local.calls,strictColdRuns:cold.calls,strictWarmRuns:warm.calls,exactReuse:warm.telemetry.diskHits,wholeReportEqual:true,earlyRejectionTerminalFallback:true}));
