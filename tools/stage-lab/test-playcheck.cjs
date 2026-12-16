'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {loadCore}=require('../stage-core.cjs');
const cli=path.join(__dirname,'playcheck.cjs'),work=fs.mkdtempSync(path.join(os.tmpdir(),'dumshot-playcheck-test-'));
const put=(f,x)=>fs.writeFileSync(f,JSON.stringify(x,null,2)+'\n');
const invoke=(plan,cp,limit,entry=cli)=>{
 const r=spawnSync(process.execPath,[entry,plan,cp,String(limit)],{encoding:'utf8'});
 return {status:r.status,err:r.stderr.trim(),data:r.stdout.trim()?JSON.parse(r.stdout):null};
};
try{
 const s=loadCore().blank();
 s.seed=50;s.coins=765432; // reproducible fixture, not a retained or attained user save
 const save=path.join(work,'fixture.json'),plan=path.join(work,'plan.json'),cp=path.join(work,'checkpoint.json'),lock=cp+'.lock';
 const spec={schema:1,saves:{bank:'fixture.json'},jobs:[
  {stage:'1-1',save:'bank',input:'authored',maxTicks:120},
  {stage:'1-1',save:'bank',input:'idle',maxTicks:120},
  {stage:'1-1',save:'bank',input:'arc',maxTicks:120},
  {stage:'2-1',save:'bank',input:'idle',maxTicks:60},
 ]};
 put(save,{state:s});put(plan,spec);
 const savedFile=fs.readFileSync(save,'utf8');
 const first=invoke(plan,cp,1);
 assert.equal(first.status,0,first.err);assert.deepEqual([first.data.reused,first.data.ran,first.data.simulated,first.data.remaining],[0,1,1,3]);
 assert.equal(first.data.rows[0].value.ticks,120);
 assert.equal(first.data.rows[0].value.result,'bounded-open');
 fs.writeFileSync(cp+'.tmp-interrupted','{unfinished');
 const resumed=invoke(plan,cp,3);
 assert.equal(resumed.status,0,resumed.err);
 assert.deepEqual([resumed.data.reused,resumed.data.ran,resumed.data.simulated,resumed.data.remaining],[1,3,2,0]);
 assert.deepEqual(resumed.data.rows[0],first.data.rows[0]);
 assert.equal(resumed.data.rows[1].value.input,'idle');
 assert.equal(resumed.data.rows[2].value.input,'arc');
 assert.ok(resumed.data.rows[2].value.turns>0);
 assert.equal(resumed.data.rows[3].value.result,'not-reachable');
 const snapshot=fs.readFileSync(cp,'utf8'),done=invoke(plan,cp,4);
 assert.equal(done.status,0,done.err);assert.deepEqual([done.data.reused,done.data.ran,done.data.simulated,done.data.remaining],[4,0,0,0]);
 assert.equal(fs.readFileSync(cp,'utf8'),snapshot);
 assert.ok(!snapshot.includes('765432')&&!snapshot.includes(work),"no raw save values or private paths in durable results");
 assert.equal(fs.readFileSync(save,'utf8'),savedFile);
 const mismatches=[
  ()=>{put(plan,{...spec,jobs:[{...spec.jobs[0],maxTicks:121},...spec.jobs.slice(1)]});},
  ()=>{put(save,{state:{...s,coins:s.coins+1}});},
  ()=>{put(plan,{...spec,jobs:[spec.jobs[1],spec.jobs[0],...spec.jobs.slice(2)]});}
 ];
 for(const change of mismatches){change();const q=invoke(plan,cp,1);assert.notEqual(q.status,0);assert.match(q.err,/different inputs/);assert.equal(fs.readFileSync(cp,'utf8'),snapshot);put(plan,spec);fs.writeFileSync(save,savedFile);}
 const changedDir=path.join(work,'changed-engine');
 const root=path.resolve(__dirname,'../..');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const rel of ['tools/stage-core.cjs','tools/stage-lab/playcheck.cjs','tools/stage-lab/playcheck-input.cjs',...[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g)].map(x=>x[1])]){
  const dest=path.join(changedDir,rel);
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,rel),dest);
 }
 fs.writeFileSync(path.join(changedDir,'index.html'),html+'\n<!-- changed engine source bytes -->\n');
 const changed=invoke(plan,cp,1,path.join(changedDir,'tools/stage-lab/playcheck.cjs'));
 assert.notEqual(changed.status,0);assert.match(changed.err,/different inputs/);
 assert.equal(fs.readFileSync(cp,'utf8'),snapshot);
 const corrupted=JSON.parse(snapshot);corrupted.rows[0].value.kills+=1;put(cp,corrupted);const rejected=invoke(plan,cp,1);
 assert.notEqual(rejected.status,0);assert.match(rejected.err,/checksum/);fs.writeFileSync(cp,snapshot);
 fs.writeFileSync(lock,'another check holds this lock');const held=invoke(plan,cp,1);
 assert.notEqual(held.status,0);assert.match(held.err,/locked/);assert.equal(fs.readFileSync(lock,'utf8'),'another check holds this lock');
 assert.equal(fs.readFileSync(cp,'utf8'),snapshot);
 console.log('Playcheck CLI: one real trial, resume without repeats, zero-duplicate readback, locked stage and checkpoint, input/save/checksum mismatch refusal.');
}finally{fs.rmSync(work,{recursive:true,force:true});}
