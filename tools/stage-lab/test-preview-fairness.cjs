"use strict";
// Synthetic uneven previews exercise the coordinator itself (not combat speed).
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {create}=require("./region-parallel.cjs");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const summary=b=>({phase:b.phase,counts:{total:b.stages.length,local:b.stages.filter(s=>s.local?.passed).length,certified:0},stages:b.stages});
async function trial(diversePreviewDispatch){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-preview-fair-")),file=path.join(directory,"region-1-seed-50.json");
 const ids=Array.from({length:6},(_,i)=>`1-${i+1}`),slow=new Set(ids.slice(0,2)),rows=[];
 const b={region:1,mapSeed:50,phase:"BUILD",steps:0,cohort:0,auditRevision:"test",stages:ids.map(id=>({id,displayId:id,attempts:0,lastFlags:[],history:[]}))};fs.writeFileSync(file,JSON.stringify(b));
 const runner={upgradeAudit:()=>false,summary,certified:()=>false,
  parallelTargets:b=>b.stages.filter(s=>!s.local?.passed).map(s=>s.id),targetStamp:s=>JSON.stringify(s),
  mergeCompleted(b,r){const i=b.stages.findIndex(s=>s.id===r.id);assert.equal(JSON.stringify(b.stages[i]),r.baseStage);b.stages[i]=r.batch.stages[0];b.steps++;rows.push({event:"accepted",id:r.id,ms:Date.now()-start});return {accepted:true,batch:b};}};
 function slotFactory(){return {async run(m){const s=structuredClone(m.batch.stages.find(s=>s.id===m.id));
  if(m.candidateOnly){rows.push({event:"previewStart",id:m.id,variant:m.variant,ms:Date.now()-start});await sleep(slow.has(m.id)?150:5);rows.push({event:"previewEnd",id:m.id,variant:m.variant,ms:Date.now()-start});s.candidatePreview={variant:m.variant,score:1-m.variant,draft:{id:s.id},hash:s.id};}
  else{await sleep(4);s.attempts++;s.local={passed:true};delete s.candidatePreview;}
  return {id:m.id,baseStage:m.baseStage,basePhase:m.basePhase,baseCohort:m.baseCohort,baseSteps:m.baseSteps,batch:{stages:[s]},evidence:{}};
 },close:async()=>{}};}
 const pool=create(6,{directory,runner,slotFactory,diversePreviewDispatch});const start=Date.now();
 try{const r=await pool.step(1,50,ids.length);assert.equal(r.steps,ids.length);assert.equal(r.summary.counts.local,ids.length);
  for(const id of ids)assert.deepEqual(rows.filter(x=>x.id===id&&x.event==="previewStart").map(x=>x.variant).sort(),[0,1,2]);
  const firstSlowEnd=rows.find(x=>x.event==="previewEnd"&&slow.has(x.id));const firstEasy=rows.find(x=>x.event==="accepted"&&!slow.has(x.id));
  return {elapsed:Date.now()-start,firstEasyMs:firstEasy.ms,firstSlowEndMs:firstSlowEnd.ms,easyBeforeSlow:rows.filter(x=>x.event==="accepted"&&!slow.has(x.id)&&x.ms<firstSlowEnd.ms).length,proof:JSON.parse(fs.readFileSync(file)).stages,rows};
 }finally{await pool.close();fs.rmSync(directory,{recursive:true,force:true});}
}
(async()=>{const baseline=await trial(false),diverse=await trial(true);
 assert.deepEqual(diverse.proof,baseline.proof);assert.equal(baseline.easyBeforeSlow,0);assert(diverse.easyBeforeSlow>=1,"short stages must complete while unrelated slow previews run");
 console.log(JSON.stringify({scope:"Synthetic six-worker unequal preview scheduling, not actual stage production or combat speed",baseline:{elapsed:baseline.elapsed,firstEasyMs:baseline.firstEasyMs,firstSlowEndMs:baseline.firstSlowEndMs,easyBeforeSlow:baseline.easyBeforeSlow},diverse:{elapsed:diverse.elapsed,firstEasyMs:diverse.firstEasyMs,firstSlowEndMs:diverse.firstSlowEndMs,easyBeforeSlow:diverse.easyBeforeSlow},sameProof:true,allVariantsExecuted:true}));
})().catch(e=>{console.error(e);process.exitCode=1;});
