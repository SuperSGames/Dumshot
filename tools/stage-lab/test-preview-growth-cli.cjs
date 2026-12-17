'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),test=require('node:test'),{spawnSync}=require('node:child_process');
const source=`<script>const C=(function(){
 function launchHostile(g,b,propCue=""){}
 function createBattle(){throw Error("fixture must not run live combat");}
 function visibleSegment(){return true;}
 function spawnMark(g,event){g.spawnIndex++;spawn(g,event[1],event);if(event[1]==="boss")return;}

 function cue(e){return {event:"arcade-warning",key:e.arcadeVolley.key};}
 const n={id:'1-1',displayId:'1-1',chapter:1},missing={id:'1-2',displayId:'1-2',chapter:1};
 const def={spawns:[[12,'walker',-16,265],[204,'walker',430,385],[226,'runner',-16,300],[235,'animal',430,330],[266,'walker',430,525],[460,'boss',206,-30]],
 turrets:[{id:'turret-0',kind:'dual_gun_turret',col:4,row:-10,fire:'fan',aimMode:'track',count:2,spread:30,startTick:254,endTick:5520,cooldown:2.96,windup:1.2,damage:8,speed:112,radius:3}],
 route:[[0,207,460],[60,207,460],[170,207,460]]};
 return {playtestHasCatalog:true,atlasGrow:()=>({items:[{n},{n:missing}]}),stageDefinition:id=>id===n.id?def:null,blank:()=>({}),fingerprint:()=> 'test'};
})();(function mount(C){})();</script>`;
const fixture=`exports.factory=()=>({audit:(d,def)=>{
 const mode=process.env.TEST_PATH;
 if(mode==='counterplay'){
  const changed=def.spawns[2][0]!==226||def.spawns[3][0]!==235;
  const attack=[{event:'warning',source:'turret-0',tick:258,fireTick:330},
      {event:'launch',source:'turret-0',id:1,tick:330,x:100,y:90,angle:90,speed:100,radius:5},
      {event:'expired',source:'turret-0',id:1,tick:400,minClearance:8},
      {event:'warning',source:'turret-0',tick:490,fireTick:562},
      {event:'launch',source:'turret-0',id:2,tick:562,x:100,y:90,angle:90,speed:100,radius:5},
      {event:'hit',source:'turret-0',id:2,tick:620,minClearance:0}];
  return {errors:[],rows:['save','pistol-skills'].map(policy=>({policy,mode:'shortest',shopSeed:42,ledger:[],predecessors:[],coins:0,
      answer:{result:changed||policy==='pistol-skills'?'won':'lost',hp:42,max:100,tick:625,trace:changed?attack:[{event:'pressure-loss',tick:286,spawnIndexes:[2,3],weight:15}]},
      idle:{result:changed||policy==='save'?'lost':'won',trace:attack}}))};
 }
 if(mode==='blocked')return {rows:[],errors:[{mode:'shortest',policy:'save',reason:'GROWTH_PATH_REPLAY_FAILED',predecessor:'1-0'}]};
 return {errors:[], rows:['save','pistol-skills'].map(policy=>({policy,mode:'shortest',shopSeed:42,ledger:[],predecessors:[],coins:0,
  answer:{result:(mode==='active'||mode==='movement'&&def.route.length===3)?'lost':'won',trace:[],
   ...(mode==='movement'?{diagnostic:{hits:[{tick:97,x:210,y:460,weight:25}]}}:{})},
  idle:{result:mode==='idle'?'won':'lost'}}))};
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

test('movement witnesses never turn an original failed or idle-clear gate into an installable result',()=>{
 const yes=run('1-1','movement','--movement-witnesses','--fail-on-gate');
 a.equal(yes.status,1);
 const d=yes.rows.find(r=>r.event==='MOVEMENT_WITNESS_DIAGNOSTIC');
 a(d?.qualified);a.equal(d.qualified.passes,2);a.equal(d.disposition,'not-installable');
 const r=yes.rows.find(r=>r.terminal);a.equal(r.status,'TARGET_GATE_FAILED');a.equal(r.selected,null);
 const no=run('1-1','idle','--movement-witnesses','--fail-on-gate');
 a.equal(no.status,1);
 a(!no.rows.some(x=>x.event==='MOVEMENT_WITNESS_DIAGNOSTIC'));
 a.equal(no.rows.find(x=>x.terminal).movementSearch,'IDLE_CLEAR_REQUIRES_ENCOUNTER_CHANGE');
});

test('counterplay replays changed inputs for both real policy shapes and never emits an installable result',()=>{
 const r=run('1-1','counterplay','--counterplay-witnesses','--fail-on-gate');
 a.equal(r.status,1,r.stderr);
 const d=r.rows.find(x=>x.event==='COUNTERPLAY_WITNESS_DIAGNOSTIC');
 a(d&&d.reviewed.length>0,JSON.stringify(r.rows));
 a.equal(d.reviewed[0].gate.pass,true);
 a.equal(d.disposition,'not-installable');
 a.equal(r.rows.find(x=>x.terminal).selected,null);
});

test('profile scouting cannot certify a stage or quietly include mandatory baselines',()=>{
 const r=run('1-1','good','--profile-probe=shotgun,split');
 a.equal(r.status,0);
 const out=r.rows.find(x=>x.terminal);
 a.equal(out.status,'PROFILE_PROBE_ONLY');
 a.equal(out.disposition,'not-installable');
 for(const token of ['save','pistol-skills','shotgun,shotgun','unknown',''])a.notEqual(run('1-1','good','--profile-probe='+token).status,0);
 a.notEqual(run('1-1','good','--profile-probe=shotgun','--fail-on-gate').status,0);
});

test('geometry is an explicit read-only scout variant, never a normal release gate',()=>{
 for(const arg of ['--scout-transform=geometry','--scout-transform=unrecognized','--scout-transform'])
  a.notEqual(run('1-1','good',arg).status,0);
});

test('warning room is an explicitly read-only supplemental result',()=>{
 const n=run('1-1','clean','--warning-room');
 a.notEqual(n.status,0);a.match(n.stderr,/warning room is read-only/);
 const y=run('1-1','clean','--profile-probe=skill','--warning-room');
 a.equal(y.status,0);a.equal(y.rows.find(r=>r.terminal).disposition,'not-installable');
 const g=run('1-1','clean','--profile-probe=skill','--warning-room','--fail-on-gate');
 a.notEqual(g.status,0);a.match(g.stderr,/read-only diagnostics/);
});
test('required damage probe cannot certify, run unrelated stages, or mix with supplemental policies',()=>{
 const noTarget=run('', 'clean','--required-pressure');
 a.notEqual(noTarget.status,0);a.match(noTarget.stderr,/exactly one STAGES target/);
 const two=run('1-1,1-2', 'clean','--required-pressure');
 a.notEqual(two.status,0);a.match(two.stderr,/exactly one STAGES target/);
 const gate=run('1-1','clean','--required-pressure','--fail-on-gate');
 a.notEqual(gate.status,0);a.match(gate.stderr,/read-only diagnostics/);
 const mix=run('1-1','clean','--required-pressure','--profile-probe=skill');
 a.notEqual(mix.status,0);a.match(mix.stderr,/cannot mix/);
});
test('damage counterfactual requires one bounded read-only required probe',()=>{
 for(const [flags,pattern] of [
  [['--counterfactual=contact:50:1820'],/requires read-only required pressure/],
  [['--required-pressure','--counterfactual=zone:90:1820'],/bounded damage/],
  [['--required-pressure','--counterfactual=contact:50:1820','--fail-on-gate'],/read-only diagnostics/],
 ]){
  const r=run('1-1','clean',...flags);a.notEqual(r.status,0);a.match(r.stderr,pattern);
 }
});
test('wave carry is read-only and cannot be combined with altered damage',()=>{
 const n=run('1-1','clean','--wave-carry');a.notEqual(n.status,0);a.match(n.stderr,/unaltered read-only replay/);
 const y=run('1-1','clean','--required-pressure','--wave-carry','--counterfactual=contact:50:600');
 a.notEqual(y.status,0);a.match(y.stderr,/unaltered read-only replay/);
});
