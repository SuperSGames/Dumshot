"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{create}=require("./region-parallel.cjs");
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function run(verifyPass){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-route-shortcut-")),file=path.join(dir,"region-1-seed-50.json"),stage={id:"1-5",displayId:"1-5",attempts:0,lastFlags:["PLAYTEST_HP_MARGIN"],history:[]},events=[];
 fs.writeFileSync(file,JSON.stringify({region:1,mapSeed:50,phase:"BUILD",steps:0,cohort:0,auditRevision:"test",stages:[stage]}));
 const runner={upgradeAudit:()=>false,summary:b=>({phase:b.phase,counts:{total:1,local:Number(!!b.stages[0].local?.passed),certified:0},stages:b.stages}),parallelTargets:()=>[stage.id],targetStamp:JSON.stringify,mergeCompleted(b,result){events.push("merge");b.stages[0]=result.batch.stages[0];b.steps++;return {accepted:true,batch:b};}};
 const slotFactory=()=>({close:async()=>{},async run(m){
  const s=structuredClone(m.batch.stages[0]);let kind=m.candidateOnly?"preview":"verify";
  if(m.candidateOnly&&m.variant!==2){assert(!m.resumeReplay,"superseded replay resumed");await sleep(60);events.push("slow-end");return {rows:{a:1},replayPending:true};}
  if(m.candidateOnly){await sleep(2);s.candidatePreview={variant:2,draft:{id:s.id},score:50,margin:50,strategy:"acquired-route-window-2",revisionTrial:{accepted:true,exactHP:63}};events.push("ready");}
  else{assert.equal(m.choice.strategy,"acquired-route-window-2");events.push("verify");s.local=verifyPass?{passed:true}:null;s.attempts++;}
  return {id:m.id,baseStage:m.baseStage,basePhase:m.basePhase,baseCohort:m.baseCohort,baseSteps:m.baseSteps,batch:{stages:[s]},evidence:{}};
 }});
 const pool=create(3,{directory:dir,runner,slotFactory,durableReplay:false});
 try{const r=await pool.step(1,50,1);assert.equal(r.steps,1);assert.equal(r.summary.counts.local,Number(verifyPass));assert(events.indexOf("verify")<events.indexOf("slow-end"));assert.equal(events.filter(e=>e==="merge").length,1);assert.equal(r.summary.counts.certified,0);}finally{await pool.close();fs.rmSync(dir,{recursive:true,force:true});}
}
(async()=>{await run(true);await run(false);console.log("Route-only repair advances before straggler, stale slices discarded, full verification still authoritative");})().catch(e=>{console.error(e);process.exitCode=1;});
