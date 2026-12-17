'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),test=require('node:test'),{spawnSync}=require('node:child_process');
const source=`<script>const C=(function(){
 function launchHostile(g,b,propCue=""){}
 function createBattle(){throw Error("fixture must not run live combat");}
 function cue(e){return {event:"arcade-warning",key:e.arcadeVolley.key};}
 const n={id:'1-1',displayId:'1-1',chapter:1},missing={id:'1-2',displayId:'1-2',chapter:1};
 const def={spawns:[],turrets:[],route:[[0,15,15]]};
 return {playtestHasCatalog:true,atlasGrow:()=>({items:[{n},{n:missing}]}),stageDefinition:id=>id===n.id?def:null,blank:()=>({}),fingerprint:()=> 'test'};
})();(function mount(C){})();</script>`;
const fixture=`exports.factory=()=>({audit:()=>{
 const mode=process.env.TEST_PATH;
 if(mode==='blocked')return {rows:[],errors:[{mode:'shortest',policy:'save',reason:'GROWTH_PATH_REPLAY_FAILED',predecessor:'1-0'}]};
 return {errors:[], rows:['save','pistol-skills'].map(policy=>({policy,mode:'shortest',shopSeed:42,ledger:[],predecessors:[],coins:0,
  answer:{result:mode==='active'?'lost':'won',trace:[]},idle:{result:mode==='idle'?'won':'lost'}}))};
}});`;
function run(stage,mode,...flags){
 const dir=fs.mkdtempSync(p.join(os.tmpdir(),'dumshot-growth-cli-'));
 try{
  fs.writeFileSync(p.join(dir,'game.html'),source);fs.writeFileSync(p.join(dir,'growth.cjs'),fixture);
  const {status,stdout,stderr,error}=spawnSync(process.execPath,[p.join(__dirname,'verify-preview-cues-wide.cjs'),p.join(dir,'game.html'),...flags],{
   encoding:'utf8',env:{...process.env,PROPOSALS:'',STAGES:stage,DUMSHOT_GROWTH_RUNNER:p.join(dir,'growth.cjs'),TEST_PATH:mode}
  });
  if(error)throw error;
  return {status,stdout,stderr,rows:stdout.trim().split('\n').filter(Boolean).map(JSON.parse)};
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('real CLI rejects mapped but unauthored labels, unsupported and duplicate selectors before audit',()=>{
 for(const [stage,message] of [['1-2',/No authored definition/],['x',/Stage unavailable/],['1-1,1-1',/duplicate/i],['',/at least one/i]]){
  const r=run(stage,'good');a.notEqual(r.status,0,stage);a.match(r.stderr,message);a.equal(r.stdout,'');
 }
});
test('real CLI gate is opt-in, closed on blocked paths or active/idle failures, and writes exactly one terminal per stage',()=>{
 for(const [mode,status] of [['blocked','GROWTH_PATH_BLOCKED'],['active','TARGET_GATE_FAILED'],['idle','TARGET_GATE_FAILED'],['good','AUDITED']]){
  const r=run('1-1',mode,'--fail-on-gate');a.equal(r.status,mode==='good'?0:1,r.stderr);
  const rows=r.rows.filter(x=>x.terminal);a.equal(rows.length,1);a.equal(rows[0].status,status);a.equal(rows[0].selected,null);
 }
 a.equal(run('1-1','blocked').status,0,'reports remain default');a.equal(run('1-1','idle','--fail-on-idle').status,1);
});
