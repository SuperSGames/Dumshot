'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {loadCore}=require('../stage-core.cjs');
const cli=path.join(__dirname,'bottom-jam-capture.cjs'),work=fs.mkdtempSync(path.join(os.tmpdir(),'dumshot-bottom-capture-test-'));
const json=(f,x)=>fs.writeFileSync(f,JSON.stringify(x)+'\n');
const file=path.join(work,'draft-plan.json'),save=path.join(work,'fake-save.json'),output=path.join(work,'witness.json');
const call=(...rest)=>{
 const q=spawnSync(process.execPath,[cli,'--plan',file,'--out',output,...rest],{encoding:'utf8'});
 return {code:q.status,error:q.stderr,body:q.stdout?JSON.parse(q.stdout):null};
};
try{
 const state=loadCore().blank();state.seed=50;state.coins=987654;
 json(save,{state});
 const original=fs.readFileSync(save,'utf8');
 const job={stage:'1-1',save:'bank',input:'route',maxTicks:90,route:[[0,207,460],[1,208,290],[30,119,300]]};
 const plan={schema:1,saves:{bank:'fake-save.json'},jobs:[job,{stage:'2-1',save:'bank',input:'arc',maxTicks:90},{stage:'1-1',save:'bank',input:'idle',maxTicks:90}]};
 json(file,plan);
 const q=call('--max-ticks','50');assert.equal(q.code,0,q.error);
 assert.deepEqual([q.body.outcome,q.body.ticks,q.body.windowsChecked],['no-verified-witness',50,0]);
 assert.equal(fs.existsSync(output),false);assert.equal(JSON.stringify(q.body).includes('987654'),false);
 const closed=call('--job','2');assert.equal(closed.code,0,closed.error);assert.equal(closed.body.outcome,'not-reachable');
 const idle=call('--job','3');assert.equal(idle.code,2);assert.equal(idle.body.reason,'active-input-required');
 assert.equal(fs.readFileSync(save,'utf8'),original);
 const {findWindow}=require('./bottom-jam-capture.cjs');
 const p={tick:10,x:118,y:668,distance:71,slideSide:0,speed:180},target=[118,300];
 const update=(before,after,x=target,arena=10000,active=true)=>({before,after,target:x,arena,active});
 let monitor=findWindow(),begin=p,w;
 for(let i=0;i<59;i++){
  const end={...p,tick:begin.tick+1};
  assert.equal(monitor(update(begin,end)),null);begin=end;
 }
 w=monitor(update(begin,{...p,tick:begin.tick+1}));
 assert.equal(w.start.tick,10);assert.equal(w.knownEnd.tick,70);
 assert.equal(w.targets.length,60);assert.deepEqual(w.targets[0],target);assert.equal(Object.hasOwn(w.knownEnd,'speed'),false);
 for(const bad of [
  {target,arena:10000,advance:0,result:null,active:false},
  {target:[118,552],arena:10000,advance:0,result:null},
  {target,arena:70,advance:0,result:null},
  {target,arena:10000,advance:.8,result:null},
  {target,arena:10000,advance:0,result:'lost'}
 ]){
  monitor=findWindow();begin=p;
  for(let i=0;i<60;i++){
   const end={...p,tick:begin.tick+1,distance:begin.distance+bad.advance,result:bad.result};
   assert.equal(monitor(update(begin,end,bad.target,bad.arena,bad.active??true)),null);begin=end;
  }
 }
 console.log('Bottom witness capture CLI: actual legal short controls, no unlock, inactive/arena/advancing/terminal rejection, exact 60-tick tape.');
}finally{fs.rmSync(work,{recursive:true,force:true});}
