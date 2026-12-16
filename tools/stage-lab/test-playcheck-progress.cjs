'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {format}=require('./playcheck-progress.cjs');
const rows=[
 {value:{stage:'1-3',save:'bank',input:'arc',result:'lost',seconds:20,hp:0,kills:40,scheduled:100,jams:[{tick:870,x:118,y:668}],largestHits:[{loss:73.05}]}},
 {value:{stage:'1-5',save:'bank',input:'idle',result:'won',seconds:44,hp:55,kills:100,scheduled:100}},
 {value:{stage:'1-6',save:'bank',input:'idle',result:'bounded-open',seconds:3,hp:100,kills:4,scheduled:80}},
 {value:{stage:'1-7',save:'bank',input:'arc',result:'not-reachable'}}
];
const s=format({signature:'c'.repeat(64),remaining:6,ran:0,simulated:0,reused:4,rows});
assert.match(s,/확인 4\/10건/);assert.match(s,/아직 실행 전 6/);
assert.match(s,/무조작 승리 1-5/);assert.match(s,/1-3.*끼임 표본 1건.*118,668/);
assert.match(s,/미판정 1/);assert(!s.includes('1-6 · 무조작 패배'));
assert.match(s,/열리지 않은 판 1/);assert.match(s,/엄격·최종 인증 아님/);
assert(s.indexOf('무조작 승리 1-5')<s.indexOf('1-3'));
assert.throws(()=>format({remaining:0,simulated:1,rows:[]}),/전투를 시작하지 않는/);
if(process.argv.length===4){
 const [plan,checkpoint]=process.argv.slice(2),before=fs.readFileSync(checkpoint);
 const result=cp.execFileSync(process.execPath,[path.join(__dirname,'playcheck-progress.cjs'),plan,checkpoint],{encoding:'utf8'});
 assert.match(result,/확인 2\/2건/);assert.match(result,/미판정 2/);assert.match(result,/새 전투 0회/);
 assert.deepEqual(fs.readFileSync(checkpoint),before);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'playcheck-progress-'));
 try{const bad=path.join(tmp,'bad.json');fs.writeFileSync(bad,JSON.stringify({...JSON.parse(before),signature:'0'.repeat(64)}));
  const q=cp.spawnSync(process.execPath,[path.join(__dirname,'playcheck-progress.cjs'),plan,bad],{encoding:'utf8'});
  assert.equal(q.status,1);assert.match(q.stderr,/different inputs or engine/);assert.equal(q.stdout,'');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
console.log('Focused progress distinguishes no-input wins, sampled movement failures, unresolved and locked; it never starts combat.');
