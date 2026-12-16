'use strict';
/* Native cue evidence. Does not write saves, modify gameplay or certify clears. */
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),crypto=require('node:crypto');
const AB=require('./phase-feel-ab.cjs');
const STAGES=Object.freeze(['1-1','1-2']), SEED=50, HORIZON=4100;
const terminalKinds=new Set(['hit','blocked','offscreen','expired']);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hash=x=>sha(JSON.stringify(x));
const round=x=>Number(x.toFixed(4));
const deg=d=>((d%360)+540)%360-180;
const sameAngle=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(deg(a-b))<.25;
const rays=x=>Array.isArray(x?.rays)?x.rays:[];
function analyze({cues,events,trace,rows=[],terminal=[],idle=false}){
 const terminalIds=new Set(terminal),ends=new Map(trace.filter(t=>terminalKinds.has(t.event)).map(t=>[t.id,t]));
 const output=[];
 const registered=new Set(cues.map(x=>x.id));
 for(const q of cues){
  const e=events.filter(t=>t.id===q.id),of=k=>e.filter(t=>t.event===k);
  const [tell]=of('tell'),[fire]=of('fire'),[dodge]=of('dodge'),pulses=of('pulse'),[pulse]=pulses;
  const launch=fire?trace.filter(t=>t.event==='launch'&&Number.isInteger(t.id)&&t.id>0&&t.source===q.source&&t.tick===fire.tick):[];
  const hits=new Set(),availableRays=new Set;
  for(const preview of rays(tell)){
   const atFire=rays(fire).find((x,i)=>!availableRays.has(i)&&sameAngle(x.angle*180/Math.PI,preview.angle*180/Math.PI));
   if(!atFire)continue;
   const fireIndex=rays(fire).indexOf(atFire);
   const match=launch.find(t=>!hits.has(t.id)&&sameAngle(t.angle,atFire.angle*180/Math.PI)&&Math.hypot(t.x-atFire.x,t.y-atFire.y)<=1.5);
   if(match){hits.add(match.id);availableRays.add(fireIndex);}
  }
  const launchIds=[...hits],unmatchedRays=rays(tell).length-launchIds.length;
  const linkedHits=launchIds.filter(id=>ends.get(id)?.event==='hit'&&(!ends.get(id).who||ends.get(id).who==='player')).length;
  const unresolved=launchIds.filter(id=>!ends.has(id));
  const linkedLiveAtEnd=unresolved.filter(id=>terminalIds.has(id)).length;
  const moved=tell&&dodge&&Array.isArray(tell.target)&&!idle?rows.filter(([t,x,y])=>t>=tell.tick&&t<dodge.tick&&Math.hypot(x-tell.target[0],y-tell.target[1])>=28):[];
  const input=moved.length?{firstTick:moved[0][0],lastTick:moved.at(-1)[0],changes:moved.length}:null;
  const reasons=[];
  if(!tell)reasons.push('no-tell');
  if(['tell','fire','dodge'].some(k=>of(k).length>1))reasons.push('duplicate-cue-event');
  if(!fire||!tell||fire.tick!==tell.fireTick||fire.tick<=tell.tick||!launchIds.length||unmatchedRays>0)reasons.push('unlinked-warning-shots');
  if(!dodge||!fire||dodge.tick<fire.tick||dodge.tick-fire.tick>43||!Number.isFinite(dodge.till)||dodge.till<dodge.tick)reasons.push('no-valid-dodge-window');
  if(!input)reasons.push('no-real-target-change');
  if(dodge&&((dodge.displacement??0)<34||(dodge.positionClearance??0)<31))reasons.push('missed-clearance-threshold');
  const dodged=reasons.length===0;
  const cleanEvade=!dodged?null:linkedHits>0?false:unresolved.length?null:true;
  let pulseReport=null;
  if(pulse){
   const target=Array.isArray(pulse.targets)?pulse.targets:[];
   const damaging=target.filter(t=>typeof t?.id==='string'&&Number.isFinite(t.was)&&Number.isFinite(t.hp)&&t.was>0&&t.hp<t.was&&t.hp>=0);
   const deaths=damaging.filter(t=>t.hp===0).length;
   const cause=[...reasons];
   if(pulses.length!==1)cause.push('duplicate-pulse');
   if(!dodge||pulse.tick<dodge.tick||pulse.tick>dodge.till)cause.push('outside-earned-window');
   if(target.length!==pulse.count||target.length<3||target.length>6||new Set(target.map(t=>t?.id)).size!==target.length
     ||target.some(t=>!t||typeof t?.id!=='string'||!t.id)||damaging.length<2||deaths!==pulse.kills||!Number.isInteger(pulse.diffKills)||pulse.diffKills<pulse.kills||!pulse.combatFx)cause.push('uncorroborated-damage-or-effect');
   pulseReport={tick:pulse.tick,reportedCount:pulse.count,reportedKills:pulse.kills,hpAffected:damaging.length,confirmedNewDeaths:deaths,
    corroborated:!cause.length,reasons:cause,overflowRawEvents:pulses.length-1};
  }
  output.push({id:q.id,source:q.source,tellTick:tell?.tick??null,fireTick:fire?.tick??null,expectedFireTick:tell?.fireTick??null,
   drawableRays:rays(tell).length,fireRays:rays(fire).length,nativeLaunches:launch.length,launchIds,unmatchedRays,
   linkedHits,linkedLiveAtEnd,unresolvedWithoutTerminal:unresolved.length-linkedLiveAtEnd,dodgeTick:dodge?.tick??null,
   windowEnd:dodge?.till??null,input,displacement:dodge?.displacement??null,clearance:dodge?.positionClearance??null,cleanEvade,windowCorroborated:dodged,pulse:pulseReport});
 }
 const stray=events.filter(x=>x.event==='pulse'&&!registered.has(x.id)).length;
 return {cues:output,verifiedPulses:output.filter(c=>c.pulse?.corroborated).length,
  rawPulses:events.filter(x=>x.event==='pulse').length,strayPulses:stray,idleUnexpectedPulses:idle?events.filter(x=>x.event==='pulse').length:0};
}

function validateManifest(m,build){
 a(m?.captureType==='native-field-touch-v1'&&m.sourceVersion===build.version&&m.sourceHtmlSha256===build.html&&m.catalogSha256===build.catalog,'Native capture does not match exact HTML/catalog/version');
 a(Array.isArray(m.captures)&&m.captures.length>0&&m.captures.length<=4,'Expected one to four stage/device traces');
 const seen=new Set();
 for(const r of m.captures){
  a(STAGES.includes(r.stage)&&r.seed===SEED&&[320,414].includes(r.deviceWidth)&&r.fingerprint===build.definitions[r.stage],'Unsupported or fingerprint-mismatched captured stage/device/seed');
  const id=r.stage+':'+r.deviceWidth;a(!seen.has(id),'Duplicate captured stage/device');seen.add(id);
  a(Array.isArray(r.actions)&&r.actions.length>0&&r.actions.length<=400&&r.actions[0]?.[0]===0,'Missing native target rows or tick-0 entry');
  let last=-1;
  for(const row of r.actions){
   a(Array.isArray(row)&&row.length===3,'Malformed native target row');
   const [t,x,y]=row;
   a(Number.isInteger(t)&&t>last&&t<HORIZON&&Number.isFinite(x)&&x>=0&&x<=414&&Number.isFinite(y)&&y>=0&&y<=680,'Invalid or non-monotonic native target row');
   last=t;
  }
 }
 return m;
}
function build(file,assets){
 const html=fs.readFileSync(file,'utf8'),catalog=AB.acquire(AB.catalogNames(html),assets);
 const C=AB.core(html,catalog),publicCatalog=catalog.map(({name,sha256})=>({name,sha256}));
 a(['5.42','5.43'].includes(C.version),'Opt-in v5.43 lure comparison requires v5.42 or v5.43');
 if(C.version==='5.43')a(typeof C.lureLanes==='function'&&html.includes('function lureReport(g,e){g.rhythmTrace?.push')&&html.includes('for(const line of rays){ctx.moveTo(line.x,line.y);ctx.lineTo(line.toX,line.toY);'),'Unrecognized native lure hook / renderer contract');
 return {C,file,catalog:hash(publicCatalog),catalogFiles:publicCatalog,html:sha(html),version:C.version,
  definitions:Object.fromEntries(STAGES.map(x=>{a(C.stageData[x]);return [x,C.fingerprint(C.stageData[x])];}))};
}
function run(B,stage,rows,{observed=true,limit=HORIZON}={}){
 const {C}=B,s=C.blank();s.seed=SEED;
 const map=C.atlasGrow(s.seed,12).items,requested=map.find(x=>x.n.displayId===stage)?.n;
 a(requested,'Missing authorised stage '+stage);
 if(stage==='1-2')s.cleared=[map.find(x=>x.n.displayId==='1-1').n.id];
 a(C.selectable(s,requested),'Expected stock stage access');
 const g=C.start(s,'stage',requested);a(g&&g.node.displayId===stage);a.deepEqual(g.hands.map(w=>w.id),['pistol','pistol']);
 const exactCues=g.definition.design.lureBeats??[],states=[],events=[];
 g.trace=[];if(observed)g.rhythmTrace=[];
 const serial=h=>[h.tick,h.result,h.hp,h.x,h.y,h.targetX,h.targetY,h.kills,h.earned,h.distance,h.projectileId,h.lureState,h.trace,
   h.enemies.map(e=>[e.uid,e.type,e.hp,e.x,e.y]),h.shots.map(b=>[b.x,b.y,b.life,b.damage]),h.hostile.map(b=>[b.id,b.x,b.y,b.life]),
   h.turrets.map(t=>[t.id,t.x,t.y,t.hp,t.warning]),h.obstacles.map(o=>[o.kind,o.col,o.row])];
 let next=0,eventsAt=0,ordinaryBurstFx=0,digest=crypto.createHash('sha256');
 while(!g.result&&g.tick<limit){
  if(next<rows.length&&rows[next][0]<=g.tick){
   const [t,x,y]=rows[next++];a.equal(t,g.tick,'Missing input tick in replay');g.targetX=x;g.targetY=y;
  }
  const before=g.kills,priorFx=g.fxId;
  C.step(g,C.TICK);
  if(observed)for(const f of g.fx)if(f.id>priorFx&&f.kind==='death'&&f.size===210&&f.life===.28)ordinaryBurstFx++;
  if(observed)for(;eventsAt<g.rhythmTrace.length;eventsAt++){
   const e=g.rhythmTrace[eventsAt],l=g.lureState?.[e.id],base={...e};
   if(e.event==='tell'||e.event==='fire'){base.rays=(l?.rays??[]).map(r=>({...r}));if(e.event==='tell')base.target=[l?.tx,l?.ty];}
   if(e.event==='dodge'&&l){
    base.displacement=round(Math.hypot(e.x-l.x,e.y-l.y));
    base.positionClearance=round(Math.min(...l.rays.map(r=>C.segmentClearance(r.x-e.x,r.y-(e.y-7),r.toX-e.x,r.toY-(e.y-7),0))));
   }
   if(e.event==='pulse'){
    base.diffKills=g.kills-before;
    base.combatFx=g.fx.some(f=>f.id>priorFx&&f.kind==='death'&&f.size===228&&Math.hypot(f.x-e.x,f.y+12-e.y)<.01);
   }
   events.push(base);
  }
  if(g.tick%120===0){digest.update(JSON.stringify(serial(g))+'\\n');states.push([g.tick,g.kills,round(g.hp)]);}
 }
 digest.update(JSON.stringify(serial(g)));
 const terminal=g.hostile.filter(x=>!x.ended&&x.life>0).map(x=>x.id);
 const logged=observed?analyze({cues:exactCues,events,trace:g.trace,rows,terminal,idle:rows.length===0}):null;
 return {fingerprint:C.fingerprint(g.definition),result:g.result??'timed-out',tick:g.tick,hp:round(g.hp),kills:g.kills,earned:g.earned,
  lureBeatsConfigured:exactCues.length,ordinaryBurstFx,ordinaryBarrelBlasts:g.barrelBlasts??0,actualInputRows:next,policy:rows.length?'same-target-capture':'void-no-target-writes',
  inputSha256:hash(rows),stateSha256:digest.digest('hex'),states,analysis:logged,events};
}
function normalizedNative(x){return [x.result,x.tick,round(x.hp),x.kills,x.earned];}
function compare({files,assets,manifest,integrity=false}){
 a(files?.length===2&&assets?.length,'Supply exact old/current HTML and catalog asset roots');
 const old=build(files[0],assets),now=build(files[1],assets);
 a(old.version==='5.42'&&now.version==='5.43','Expected pair v5.42 then v5.43');
 a.equal(old.catalog,now.catalog,'Catalog bytes differ');validateManifest(manifest,now);
 const oldData=old.C.stageData,nextData=now.C.stageData;
 a.deepEqual(Object.keys(oldData).sort(),Object.keys(nextData).sort(),'Stage keys changed');
 const protectedCount=Object.keys(oldData).filter(k=>!STAGES.includes(k)).length;
 for(const k of Object.keys(oldData))if(!STAGES.includes(k))a.equal(hash(oldData[k]),hash(nextData[k]),'Unrelated stage changed '+k);
 a.equal(hash(old.C.economyPolicy),hash(now.C.economyPolicy),'Shared economy changed');
 const tracks=[];
 for(const r of manifest.captures){
  const v={stage:r.stage,width:r.deviceWidth,baseline:run(old,r.stage,r.actions),candidate:run(now,r.stage,r.actions)};
  a.equal(v.baseline.inputSha256,v.candidate.inputSha256);
  a(r.native,'Missing browser-native end witness');
  a.deepEqual(normalizedNative(v.candidate),normalizedNative(r.native),'Replay does not match tested original field target acceptance '+r.stage+'/'+r.deviceWidth);
  if(integrity){
   a.equal(v.baseline.stateSha256,run(old,r.stage,r.actions,{observed:false}).stateSha256,'Baseline observation changed state');
   a.equal(v.candidate.stateSha256,run(now,r.stage,r.actions,{observed:false}).stateSha256,'Candidate observation changed state');
  }
  tracks.push(v);
 }
 const idle=STAGES.map(stage=>({stage,baseline:run(old,stage,[]),candidate:run(now,stage,[])}));
 if(manifest.idleNative!==undefined){
  a(Array.isArray(manifest.idleNative)&&manifest.idleNative.length===STAGES.length,'Invalid browser void control');
  for(const row of idle){
   const receipt=manifest.idleNative.find(x=>x.stage===row.stage);
   a(receipt&&receipt.seed===SEED&&Array.isArray(receipt.actions)&&receipt.actions.length===0&&receipt.fingerprint===now.definitions[row.stage],'Invalid browser void provenance');
   a.deepEqual(normalizedNative(row.candidate),normalizedNative(receipt.native),'No-touch field/replay mismatch '+row.stage);
   a.equal(row.candidate.analysis.rawPulses,receipt.native.events.filter(x=>x.event==='pulse').length,'No-touch event mismatch '+row.stage);
  }
 }
 const falseBonus=idle.flatMap(r=>[r.baseline,r.candidate]).some(x=>x.analysis.idleUnexpectedPulses>0);
 return {scope:'native shot/movement/pulse evidence; no pass/fail on won/lost and no stage certification',
  source:[old,now].map(({html,version,catalogFiles})=>({html,version,catalogFiles})),scopeChanges:STAGES.map(stage=>({stage,before:old.definitions[stage],after:now.definitions[stage],authoredRouteSame:hash(oldData[stage].route)===hash(nextData[stage].route)})),
  unrelatedStagesIdentical:protectedCount,economyUnchanged:true,pacedNativeTranscripts:tracks,idle,voidBrowserParity:manifest.idleNative?'same exact no-touch end states/events':'not captured',falseBonus,parity:integrity?'observed/control native exact digest':'not-run'};
}
function main(argv){
 const files=argv.splice(0,2),assets=[],flags=new Set();let manifest=null;
 while(argv.length){
  const name=argv.shift();
  if(name==='--assets'){a(argv[0]&&!argv[0].startsWith('--'));assets.push(argv.shift());}
  else if(name==='--native'){a(argv[0]&&!argv[0].startsWith('--')&&!manifest);manifest=JSON.parse(fs.readFileSync(argv.shift(),'utf8'));}
  else{a(['--verify','--json'].includes(name)&&!flags.has(name),'Unknown or duplicate flag '+name);flags.add(name);}
 }
 a(manifest,'Use --native from the exact native browser receipt. Not an adaptive aim/bot claim');
 const started=process.hrtime.bigint(),out=compare({files,assets:[...assets,path.resolve(__dirname,'../..')],manifest,integrity:flags.has('--verify')});
 out.elapsedWallSeconds=Number(process.hrtime.bigint()-started)/1e9;
 if(!flags.has('--json'))for(const r of [...out.pacedNativeTranscripts,...out.idle])for(const k of ['baseline','candidate']){
  const {events,states,...q}=r[k];r[k]=q;
 }
 console.log(JSON.stringify(out,null,2));if(out.falseBonus)process.exitCode=1; // only unearned pulse, never idle win
}
if(require.main===module)try{main(process.argv.slice(2));}catch(err){console.error(err.message);process.exitCode=1;}
module.exports={analyze,validateManifest,build,run,compare,main};
