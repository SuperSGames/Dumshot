'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const M=require('./phase-feel-lure.cjs');
const ray={x:11,y:12,toX:111,toY:12,angle:0};
const cue={id:'bench',source:'turret-0'};
const base=()=>{
 const source=cue.source;
 return {cues:[cue],events:[
  {event:'tell',id:cue.id,tick:110,fireTick:169,target:[110,210],rays:[ray]},
  {event:'fire',id:cue.id,tick:169,rays:[ray]},
  {event:'dodge',id:cue.id,tick:170,till:195,positionClearance:35,displacement:48},
  {event:'pulse',id:cue.id,tick:171,kills:1,count:3,combatFx:true,diffKills:1,targets:[{id:'e1',was:40,hp:0},{id:'e2',was:40,hp:4},{id:'e3',was:20,hp:2}]}],
 trace:[{event:'launch',id:1,tick:169,source,x:11,y:12,angle:360},{event:'expired',id:1,tick:180,source}],
 rows:[[0,110,210],[135,155,199]],terminal:[],idle:false};
};
test('a curtain matches unique actual launches, honoring source/tick and wrapped angle',()=>{
 const q=M.analyze(base()).cues[0];a.equal(q.drawableRays,1);a.deepEqual(q.launchIds,[1]);a.equal(q.pulse.corroborated,true);
 const f=base();f.trace.unshift({event:'launch',id:2,tick:169,source:'nearby-turret',x:11,y:12,angle:0});f.trace.push({event:'launch',id:3,tick:170,source:cue.source,x:11,y:12,angle:0});
 f.events[0].rays.push(ray);const clash=M.analyze(f).cues[0];
 a.deepEqual(clash.launchIds,[1]);a.equal(clash.unmatchedRays,1);a.equal(clash.pulse.corroborated,false);
});
test('idle, no target change, late target change and fake damage never earn cue credit',()=>{
 for(const kind of ['idle','hold','late','duplicate-target','bad-delta','missing-delta','duplicate-pulse','duplicate-cue']){
  const f=base();
  if(kind==='idle'){f.rows=[];f.idle=true;}
  if(kind==='hold')f.rows[1]=[135,110,210];
  if(kind==='late')f.rows[1][0]=170;
  if(kind==='duplicate-target')f.events[3].targets[1].id='e1';
  if(kind==='bad-delta')f.events[3].diffKills=0;
  if(kind==='missing-delta')delete f.events[3].diffKills;
  if(kind==='duplicate-cue')f.events.push({...f.events[2]});
  if(kind==='duplicate-pulse')f.events.push({...f.events[3]});
  const r=M.analyze(f);a.equal(r.cues[0].pulse.corroborated,false,kind);a.equal(r.verifiedPulses,0);
  if(kind==='idle')a.equal(r.idleUnexpectedPulses,1);
 }
});
test('linked projectile hit makes a clean evade false but still records movement/actual pulse',()=>{
 const f=base();f.trace[1]={...f.trace[1],event:'hit',who:'player',damage:7};
 const p=M.analyze(f).cues[0];
 a.equal(p.cleanEvade,false);a.equal(p.linkedHits,1);a.equal(p.pulse.corroborated,true);
 f.trace[1].who='dog';a.equal(M.analyze(f).cues[0].cleanEvade,true);
});
test('still-flying matched bullets cannot be called a clean successful escape',()=>{
 const f=base();f.trace.pop();f.terminal=[1];const p=M.analyze(f).cues[0];
 a.equal(p.cleanEvade,null);a.equal(p.linkedLiveAtEnd,1);
});
test('native manifest rejects stale build/tape, duplicate ticks, illegal targets and invalid stage',()=>{
 const html='a'.repeat(64),catalog='b'.repeat(64);const manifest={sourceHtmlSha256:html,catalogSha256:catalog,sourceVersion:'5.43',captureType:'native-field-touch-v1',
 captures:[{stage:'1-1',deviceWidth:414,seed:50,fingerprint:'abc12345',actions:[[0,110,200],[120,130,170]]}]};
 const build={html,catalog,version:'5.43',definitions:{'1-1':'abc12345'}};
 a(M.validateManifest(manifest,build));
 for(const edit of [m=>m.sourceHtmlSha256='c'.repeat(64),m=>m.catalogSha256='d'.repeat(64),m=>m.captures[0].stage='1-3',
  m=>m.captures[0].actions[1]=[0,125,222],m=>m.captures[0].actions[1][1]=415,m=>m.captures[0].fingerprint='stale',m=>m.captures[0].seed=51]){
  const m=structuredClone(manifest);edit(m);a.throws(()=>M.validateManifest(m,build));
 }
});

test('idle wins and normal effects do not count as a pocket grant or trigger a restriction',()=>{
 const f=base(); f.rows=[];f.idle=true;f.result='won';f.events=f.events.slice(0,1);
 f.events.push({event:'ordinary-burst-effect',tick:180,id:'unrelated'});
 const r=M.analyze(f);
 a.equal(r.idleUnexpectedPulses,0);a.equal(r.verifiedPulses,0);a.equal(r.cues[0].pulse,null);
});

const fs=require('node:fs');
const pinned=process.env.DUMSHOT_LURE_FIXTURES?JSON.parse(fs.readFileSync(process.env.DUMSHOT_LURE_FIXTURES,'utf8')):null;
test('exact public v5.43 touch receipts verify four independent routes, and idle wins do not mean unearned pulses',{skip:!pinned},()=>{
 const f=M.compare({files:pinned.files,assets:pinned.assets,manifest:JSON.parse(fs.readFileSync(pinned.native,'utf8')),integrity:true});
 a.equal(f.unrelatedStagesIdentical,513);a.equal(f.economyUnchanged,true);a.equal(f.falseBonus,false);a.match(f.voidBrowserParity,/same exact/);
 a.equal(f.pacedNativeTranscripts.length,4);
 a.deepEqual(f.scopeChanges.map(x=>[x.stage,x.before,x.after]),[['1-1','c02b7df5','097e4c73'],['1-2','f1b55fc2','fad75035']]);
 for(const r of f.pacedNativeTranscripts){
  a.equal(r.baseline.inputSha256,r.candidate.inputSha256);a.equal(r.candidate.analysis.verifiedPulses,2);
  a(r.candidate.analysis.cues.every(q=>q.cleanEvade===true&&q.linkedHits===0));
  a.deepEqual(r.candidate.analysis.cues.map(q=>q.pulse.confirmedNewDeaths),r.stage==='1-1'?[4,3]:[3,4]);
 }
 a.deepEqual(f.idle.map(r=>[r.stage,r.candidate.result,r.candidate.actualInputRows,r.candidate.analysis.idleUnexpectedPulses]),[['1-1','won',0,0],['1-2','lost',0,0]]);
});
