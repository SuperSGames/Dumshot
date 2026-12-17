// Replay legally connected shortest paths, then bounded alternatives only after failures.
// Usage: node tools/stage-lab/verify-preview-cues-wide.cjs [index.html] [--quick] [--predecessor-retries=0..8] [--fail-on-gate]
// RNG fixtures choose legal rolls; their occurrence rates are not estimated here.
// Each named policy is just one reachable route, not a certificate for every build.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict'),crypto=require('node:crypto');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const retryFlags=args.filter(x=>x.startsWith('--predecessor-retries'));
a(retryFlags.length<=1&&(!retryFlags.length||/^--predecessor-retries=[0-8]$/.test(retryFlags[0])),'use --predecessor-retries=0..8');
const retries=retryFlags.length?Number(retryFlags[0].at(-1)):4;
const probeFlags=args.filter(x=>x.startsWith('--profile-probe'));
a(probeFlags.length<=1&&(!probeFlags.length||probeFlags[0].startsWith('--profile-probe=')),'provide one --profile-probe=name list');
const {probeShopPlan,PROBE_ROTATIONS}=require('./profile-probe-plan.cjs');
const extraProfiles=new Set(['weapon','shotgun','rifle','split','skill','mixed',...PROBE_ROTATIONS]);
const requiredPressure=args.includes('--required-pressure');
const cfFlags=args.filter(x=>x.startsWith('--counterfactual'));
a(cfFlags.length<=1,'only one counterfactual at a time');
const cf=cfFlags[0]?.match(/^--counterfactual=(contact|projectile|contact,projectile):(25|50|75):(\d+)$/);
if(cfFlags.length)a(requiredPressure&&cf,'counterfactual requires read-only required pressure and a bounded damage specification');
const experiment=cf?{stage:process.env.STAGES?.trim(),kinds:cf[1].split(','),factor:Number(cf[2])/100,throughTick:Number(cf[3])}:null;

if(requiredPressure){
 a(!probeFlags.length,'required pressure cannot mix with supplemental profiles');
 a(/^\s*\d+-\d+\s*$/.test(process.env.STAGES??''),'required pressure takes exactly one STAGES target');
}
const probeProfiles=requiredPressure?['save','pistol-skills']:probeFlags.length?probeFlags[0].slice('--profile-probe='.length).split(',').map(x=>x.trim()):null;
if(probeProfiles){
 a(probeProfiles.length>=1&&probeProfiles.length<=3&&new Set(probeProfiles).size===probeProfiles.length&&(requiredPressure||probeProfiles.every(x=>extraProfiles.has(x))),'probe needs 1–3 distinct nonrequired weapon/skill policies');
 a(!process.env.PROPOSALS&&!args.some(x=>['--fail-on-gate','--fail-on-idle','--counterplay-witnesses','--movement-witnesses','--holdout-missing-radius','--alternate-growth'].includes(x)),'profile probes are read-only diagnostics, not proof gates or candidate writers');
}
const cohortScout=args.includes('--scout-transform=required-cohort');
const mobileScout=args.includes('--scout-transform=mobile-pressure');
const attribution=requiredPressure||cohortScout||args.includes('--damage-attribution');
const room=args.includes('--warning-room');
const carry=args.includes('--wave-carry');
if(carry)a(!!probeProfiles&&!experiment,'wave carry requires an unaltered read-only replay');
const carryProbe=carry?require('./wave-carry.cjs'):null;

if(room)a(!!probeProfiles,'warning room is read-only');
const roomProbe=room?require('./warning-room.cjs'):null;

if(attribution)a(!!probeProfiles||cohortScout,'damage attribution is a read-only profile diagnostic');
const damageProbe=attribution?require('./damage-attribution.cjs'):null;
const savedProbeFiles=args.filter(x=>x.startsWith('--probe-evidence=')).map(x=>x.slice('--probe-evidence='.length));
const scoutFlags=args.filter(x=>x.startsWith('--scout-transform'));
a(scoutFlags.length<=1&&(!scoutFlags.length||savedProbeFiles.length>0&&['--scout-transform=timing','--scout-transform=geometry','--scout-transform=contact-lane','--scout-transform=phase-anchor','--scout-transform=required-cohort','--scout-transform=mobile-pressure'].includes(scoutFlags[0])),'geometry and timing transforms require saved, source-bound evidence');
const scoutTransform=scoutFlags[0]?.split('=')[1]??'timing';
if(savedProbeFiles.length)a(!probeProfiles&&args.includes('--quick')&&savedProbeFiles.length<=8&&!args.includes('--alternate-growth')&&!args.includes('--holdout-missing-radius'),'saved probes require --quick and no other probing mode');
const counterplay=args.includes('--counterplay-witnesses')||!!probeProfiles||savedProbeFiles.length>0;
if(counterplay)a(!process.env.PROPOSALS,'Counterplay witnesses are read-only and cannot emit installable proposals');
const sha256=v=>crypto.createHash('sha256').update(v).digest('hex');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input),catalog=[];
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g)){
 const content=fs.readFileSync(p.join(assets,src),'utf8');catalog.push([src,sha256(content)]);vm.runInThisContext(content);
}
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const mark=(s,from,to)=>{a.equal(s.split(from).length,2,'runtime probe signature changed');return s.replace(from,to);};
let probe=mark(engine,'function launchHostile(g,b,propCue=""){','function launchHostile(g,b,propCue=""){if(g.trace&&b.heavyWarning)g.trace.push({event:"attack-emission",tick:g.tick,source:b.source,heavy:true,radius:b.radius,speed:Math.hypot(b.vx,b.vy)});');
probe=mark(probe,'event:"arcade-warning",key:e.arcadeVolley.key','event:"arcade-warning",source:e.uid,key:e.arcadeVolley.key');
if(counterplay)probe=mark(probe,'g.spawnIndex++;spawn(g,event[1],event);if(event[1]==="boss")',
 'g.spawnIndex++;spawn(g,event[1],event);if(g.trace&&g.enemies.at(-1)){g.enemies.at(-1).labSpawnIndex=g.spawnIndex-1;'+(carry?'g.enemies.at(-1).labSpawnTick=g.tick;':'')+'}if(event[1]==="boss")');
if(carry)probe=mark(probe,'for(const e of g.enemies)if(e.hp<=0){dropStagePotion(g,e);',
  'for(const e of g.enemies)if(e.hp<=0){if(g.trace&&Number.isInteger(e.labSpawnTick))g.trace.push({event:"lab-life",type:e.type,age:g.tick-e.labSpawnTick});dropStagePotion(g,e);');
if(damageProbe)probe=damageProbe.instrumentDamage(probe,experiment);
const C=new Function(probe.replace("return {playtestHasCatalog:",room?"return {createBattle,visibleSegment,playtestHasCatalog:":"return {createBattle,playtestHasCatalog:")+'})();return C;')();
const map=C.atlasGrow(50,180,0,18).items.map(v=>v.n);
const requested=process.env.STAGES?.split(',').map(x=>x.trim()).filter(Boolean);
if(requested){
 a(requested.length>0,'STAGES needs at least one display number');
 a(new Set(requested).size===requested.length,'STAGES contains duplicate display numbers');
}
const positions=requested?.map(stage=>{
 const pos=map.findIndex(n=>n.displayId===stage);a(pos>=0,'Stage unavailable in this preview: '+stage);
 a(C.stageDefinition(map[pos].id),'No authored definition for requested stage: '+stage);
 return pos;
});
if(savedProbeFiles.length)a(requested?.length===1,'saved evidence requires exactly one explicit target stage');
const regionCap=positions?.length?Math.max(1,...positions.map(pos=>map[pos].chapter)):1;
const nodes=map.filter(n=>n.chapter<=regionCap&&C.stageDefinition(n.id)),save=C.blank();save.seed=50;
if(requested)console.error(JSON.stringify({auditStages:requested,reachableMapNodes:nodes.length}));
const {inspectCombat,movementSearchStatus}=require('./combat-diagnose.cjs');
const {generateMovementRoutes}=require('./movement-route-candidates.cjs');
function replay(n,state,mode,definition){
 const deadSources=new Set();
 const g=definition?C.createBattle(state,'stage',n,definition):C.start(state,'stage',n);a(g,'Shortest path must actually be open');
 g.labNoFX=true;g.trace=[];
 const route=g.definition.route;let i=0, first=null,drift=0, minHp=g.hp, minBeforePickup=g.hp, followed=false;
 const damage=[],rooms=[];let pathNearBlocked=0;
 while(g.tick<7200&&!g.result){
  if(mode!=='idle'){
   while(route[i+1]?.[0]<=g.tick)i++;[,g.targetX,g.targetY]=route[i];
   const cue=definition?.design?.previewAvoidanceWitness;
   if(definition?.design?.pressureWitness&&g.tick>=definition.design.pressureWitness[0]&&g.tick<=definition.design.pressureWitness[0]+150){
    const [mark,sign,altY]=definition.design.pressureWitness,phase=Math.floor((g.tick-mark)/50)%3;
    const tx=Math.min(386,Math.max(28,g.targetX+sign*[34,63,20][phase])),ty=Math.min(630,Math.max(38,g.targetY+altY*[1,.3,.7][phase]));
    if(!C.blocked(g,tx,ty)){g.targetX=tx;g.targetY=ty;}
   }
   if(cue&&cue[0]>0){
     const danger=g.hostile.find(b=>{const dx=g.x-b.x,dy=g.y-b.y,speed=Math.hypot(b.vx,b.vy);return speed>0&&(dx*b.vx+dy*b.vy)/speed>0&&Math.abs(dx*b.vy-dy*b.vx)/speed<35&&Math.hypot(dx,dy)<cue[0];});
     if(danger){
       const radius=Math.hypot(danger.vx,danger.vy);
       const x=g.x+cue[1]*danger.vy/radius,y=g.y-cue[1]*danger.vx/radius;
       if(x>26&&x<388&&y>30&&y<636&&!C.blocked(g,x,y)){g.targetX=x;g.targetY=y;}
       else{const ux=2*g.x-x,uy=2*g.y-y;if(ux>26&&ux<388&&uy>30&&uy<636&&!C.blocked(g,ux,uy)){g.targetX=ux;g.targetY=uy;}}
     }
   }
   if(first&&g.definition.design?.arcadeBoss?.stationary&&g.definition.design?.previewDodgeWitness){
    if(mode==='camp'){g.targetX=207;g.targetY=460;}
    else {const [tempo,y]=g.definition.design.previewDodgeWitness??[83,334];g.targetX=Math.floor((g.tick-first.tick)/tempo)%2?299:108;g.targetY=y;}
   }
   if(n.displayId==='1-7'&&g.stagePotion&&g.hp<g.maxHp*.78){
    const {x,y0}=g.stagePotion,y=y0+g.distance;
    if(y>=35&&y<=625&&!C.blocked(g,x,y)) {g.targetX=x;g.targetY=y;}
   }
  }
  if(mode!=='idle'&&g.tick%20===0&&C.blocked(g,g.targetX,g.targetY))pathNearBlocked++;
  const lastHp=g.hp;
  const traceStart=g.trace.length;
  C.step(g,C.TICK);
  if(carryProbe&&(g.tick%60===0||g.result))rooms.push({event:'lab-carry',...carryProbe.carrySample(g)});

  if(roomProbe)for(const w of g.trace.slice(traceStart)){
   const r=roomProbe.warningRoom(w,g,(x,y)=>C.blocked(g,x,y),(x,y,tx,ty)=>C.visibleSegment(g,x,y,tx,ty,12));
   if(r&&rooms.length<240)rooms.push({event:'lab-warning-room',...r});
  }
  if(g.hp<lastHp-.5){
   const observation={tick:g.tick,x:Math.round(g.x),y:Math.round(g.y),weight:Math.round(lastHp-g.hp)};
   damage.push(observation);
   if(counterplay&&mode!=='idle'){
    const near=g.enemies.filter(e=>e.hp>0&&Number.isInteger(e.labSpawnIndex)&&Math.hypot(e.x-g.x,e.y-g.y)<=86)
      .sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y));
    if(near.length>1)g.trace.push({event:'pressure-loss',...observation,spawnIndexes:near.slice(0,5).map(e=>e.labSpawnIndex)});
   }
  }
  for(const t of g.turrets)if(t.hp<=0&&!deadSources.has(t.id)){deadSources.add(t.id);g.trace.push({event:'attack-source-removed',source:t.id,tick:g.tick});}minHp=Math.min(minHp,g.hp);if(g.trace.at(-1)?.event==="recovery-collect"||g.stagePotionDropped&&!g.stagePotion)followed=true;if(!followed)minBeforePickup=Math.min(minBeforePickup,g.hp);
  const boss=g.enemies.find(e=>e.type==='boss');
  if(boss){
   first??={tick:g.tick,x:boss.x,y:boss.y,distance:g.distance,regular:g.enemies.filter(e=>e!==boss&&!e.finaleEscort).length};
   drift=Math.max(drift,Math.hypot(boss.x-first.x,boss.y-first.y),Math.abs(g.distance-first.distance));
  }
 }
 if(rooms.length)g.trace.push(...rooms);
 return {g,result:g.result,hp:g.hp,minHp,minBeforePickup,max:g.maxHp,tick:g.tick,first,drift,
   waves:g.trace.filter(e=>['finale-support','finale-reserve'].includes(e.event)).length,
   warnings:g.trace.filter(e=>e.event==='arcade-warning').length,diagnostic:inspectCombat(g,{minHp,damage,pathNearBlocked})};
}

// Adapter: invoke the existing regional-growth runner with real preview definitions.
// Nothing in the preview or its saves is written by the lab.
const runner=require.resolve(process.env.DUMSHOT_GROWTH_RUNNER||'./preview-growth-adapter.cjs');
const factory=require(runner).factory;
const manifest={...(damageProbe?{damageProbeSha256:sha256(fs.readFileSync(require.resolve('./damage-attribution.cjs')))}:{}),htmlSha256:sha256(html),verifierSha256:sha256(fs.readFileSync(__filename)),diagnosticSha256:sha256(fs.readFileSync(require.resolve('./combat-diagnose.cjs'))),catalogSha256:sha256(JSON.stringify(catalog)),runnerSha256:sha256(fs.readFileSync(runner)),plannerSha256:sha256(fs.readFileSync(require.resolve('./predecessor-alternates.cjs')))};
const byId=new Map(nodes.map(n=>[n.id,n]));
const authored=new Map(nodes.map(n=>[n.id,C.stageDefinition(n.id)]));
const sourceHash=Object.fromEntries(nodes.map(n=>[n.id,C.fingerprint(authored.get(n.id))]));

const build=s=>({skills:s.skills,hands:s.hands.map(h=>[h.equipped,h.owned[h.equipped]])});
const drafts=nodes.map(n=>({id:n.id,gridCols:5,combatProfile:'hybrid-v2',progression:{mapSeed:50},...authored.get(n.id)}));
const run=(d,def,state,mode)=>{
 const q=replay(byId.get(d.id),structuredClone(state),mode,def);
 const pass=mode==='idle'?q.result==='lost':q.result==='won';
 return {trace:q.g.trace,diagnostic:q.diagnostic,passed:pass,result:q.result,reason:pass?null:mode==='idle'&&q.result==='won'?'IDLE_CLEAR':'REPLAY_'+String(q.result),hp:q.hp,minHp:q.minHp,minBeforePickup:q.minBeforePickup,max:q.max,tick:q.tick,shots:q.g.trace.filter(e=>e.event==='launch').length,coil:q.g.trace.filter(e=>e.event==='zone'&&e.kind==='pulse').map(e=>[e.tick,e.hit,e.blocked,e.clearance]),drops:q.g.trace.filter(e=>e.event==='recovery-drop').length,heals:q.g.trace.filter(e=>e.event==='recovery-collect').length};
};
const lab=factory(C,{key:b=>JSON.stringify(b),build},raw=>({definition:authored.get(raw.id),unsupported:[]}),
 (d,def,s)=>run(d,def,s,'idle'),(d,def,s)=>run(d,def,s,'route'),()=>drafts,{
   probeDraftRoutes:false,
   policySubset:probeProfiles??(args.includes('--quick')||args.includes('--sweep')?['save','pistol-skills']:null),
   extraPolicies:['pistol-skills',...PROBE_ROTATIONS.filter(x=>probeProfiles?.includes(x))],
   extraShopRng:(s,policy,step)=>{
    const pool=C.skills.filter(k=>(s.skills[k.id]||0)<C.cap).map(k=>k.id);
    const desired=Math.max(0,pool.indexOf(probeShopPlan(policy,step).skill));let roll=0;
    return ()=>( (desired+roll++%3)%pool.length+.25 )/pool.length;
   },
   extraPurchase:({policy,step,buy})=>{
    const {skill,side}=probeShopPlan(policy,step);
    buy('skill',skill);
    buy('weapon','pistol',side);
   },
   isSelectable:(s,n)=>C.selectable(s,byId.get(n.id)),
   replayPredecessor:(s,id,def)=>{
    a(C.selectable(s,byId.get(id)),'Preview requires the saved map branch to be open');
    const {g}=replay(byId.get(id),s,'route',def);
    // Preserve the exact preview victory contract for settlement, including road elites and escorts.
    return {mode:g.mode,node:g.node,definition:g.definition,result:g.result,earned:g.earned,kills:g.kills,time:g.time,
      settled:false,spawnIndex:g.spawnIndex,escaped:g.escaped,enemies:g.enemies,bossKilled:g.bossKilled,
      roadEliteKilled:g.roadEliteKilled,hp:g.hp,...(g.openingCoins?{openingCoins:g.openingCoins}:{})};
   }
 });
const L=require('./attack-cue-repair.cjs');
const select=requested??nodes.map(n=>n.displayId);
const useAlternates=args.includes('--alternate-growth');
const keyRow=r=>JSON.stringify([r.mode,r.policy,r.shopSeed,r.predecessors??r.route]);
const growthOptions={shortestOnly:!useAlternates,predecessorRetries:retries};
const pathSummary=({policy,mode,shopSeed,predecessors,coins,ledger})=>({policy,mode,shopSeed,predecessors,coins,
 purchases:ledger.reduce((n,q)=>n+q.purchases.length,0)});
const verifiedModes=new Set(['shortest','fallback']),terminals=new Set();
const failGate=args.includes('--fail-on-gate'),failIdle=args.includes('--fail-on-idle');
function terminal(stage,status,fields,{gateOK,idleOK}){
 a(!terminals.has(stage),'Duplicate terminal result: '+stage);terminals.add(stage);
 if(failGate&&!gateOK||failIdle&&!idleOK)process.exitCode=1;
 console.log(JSON.stringify({stage,status,terminal:true,...fields}));
}
const inject=args.includes('--holdout-missing-radius');
if(inject&&process.env.PROPOSALS)throw Error('Fault injection never emits deployable proposals');
if(process.env.PROPOSALS)for(const stage of select)
 for(const suffix of ['','.tmp'])a(!fs.existsSync(p.join(process.env.PROPOSALS,stage+'.proposal.json'+suffix)),'Use a fresh proposal directory to avoid stale evidence: '+stage);
for(const d of drafts){
 const n=byId.get(d.id);let def=authored.get(d.id);
 if(!select.includes(n.displayId))continue;
 if(inject){
  a(def.design?.arcadeBoss?.heavyRadius>0,'held-out stage must have a working original radius');
  def=structuredClone(def);delete def.design.arcadeBoss.heavyRadius;
 }
 if(savedProbeFiles.length){
   const {mergeBoundScouts}=require('./merge-probe-evidence.cjs');
   const {judgeCounterplay}=require('./counterplay-evidence.cjs');
   const {generateCounterplayCandidates}=require('./counterplay-candidates.cjs');
   const reports=savedProbeFiles.map(path=>{
    const lines=fs.readFileSync(path,'utf8').trim().split('\n').map(JSON.parse);
    const row=lines.filter(x=>x.terminal);a(row.length===1,'each evidence file requires one terminal report');return row[0];
   });
   const ctx={stage:n.displayId,base:sourceHash[d.id],manifest,damageDigest:manifest.damageProbeSha256};
   if(cohortScout)a(reports.length===1,'one required pressure capture only');
   let donor=null,contrast=null;
   if(mobileScout){
    a(reports.length===2,'target and donor required reports');
    const targetReport=reports[0],donorReport=reports[1],donorNode=nodes.find(x=>x.displayId===donorReport.stage);
    a(donorNode&&donorNode.id!==d.id&&targetReport.stage===n.displayId,'distinct target and authored donor required');
    for(const [r,base] of [[targetReport,sourceHash[d.id]],[donorReport,sourceHash[donorNode.id]]]){
     a(r.base===base&&r.status==='REQUIRED_PRESSURE_ONLY'&&r.disposition==='not-installable'&&r.failures?.length===0&&
      ['htmlSha256','catalogSha256','diagnosticSha256','runnerSha256','plannerSha256'].every(k=>r.source?.[k]===manifest[k])&&
      r.source?.damageProbeSha256===sha256(fs.readFileSync(require.resolve('./damage-attribution.cjs'))),'report does not match exact mobile pressure source');
    }
    donor=authored.get(donorNode.id);contrast=require('./motion-contrast.cjs').motionContrast(donorReport);
   }
   const evidence=cohortScout||mobileScout?null:mergeBoundScouts(reports,ctx);
   const paths=evidence||cohortScout||mobileScout?lab.buildStates(d,growthOptions):{states:[],errors:[]};
   const required=paths.states.filter(row=>verifiedModes.has(row.mode));
   const canCheck=paths.errors.length===0&&['save','pistol-skills'].every(policy=>required.some(r=>r.policy===policy));
   const strategyModule=require.resolve(scoutTransform==='geometry'?'./geometry-counterplay.cjs':scoutTransform==='contact-lane'?'./contact-lanes.cjs':scoutTransform==='phase-anchor'?'./phase-anchor.cjs':cohortScout?'./required-cohort.cjs':mobileScout?'./mobile-pressure.cjs':'./counterplay-candidates.cjs');
   const generate=scoutTransform==='geometry'?require(strategyModule).generateGeometryCounterplay:generateCounterplayCandidates;
   const windows=['contact-lane','phase-anchor'].includes(scoutTransform)?require('./contact-separated.cjs').separatedWindows(reports,{stage:n.displayId,base:sourceHash[d.id],manifest,contactDigest:sha256(fs.readFileSync(require.resolve('./damage-attribution.cjs')))}):null;
   const candidates=!canCheck?[]:cohortScout?require(strategyModule).cohortOptions(def,reports[0],ctx):mobileScout?require(strategyModule).mobilePressure(def,reports[0],donor,contrast):windows?(scoutTransform==='phase-anchor'?require(strategyModule).phaseAnchorCandidates:require(strategyModule).contactLaneCandidates)(def,windows,{limit:8}):generate({definition:def,evidence,limit:8});
   const reviewed=[];
   for(const item of candidates){
    const proof=lab.audit(d,item.definition,growthOptions);
    const rows=proof.rows.filter(r=>verifiedModes.has(r.mode));
    const phasePrefix=item.changes.sourcePrefix;
    const {liveEmissions}=require('./counterplay-evidence.cjs');
    const attackRows=phasePrefix?rows.flatMap(r=>[['active',r.answer],['idle',r.idle]].map(([mode,v])=>({policy:r.policy,mode,events:liveEmissions(v?.trace).filter(e=>e.source.startsWith(phasePrefix)&&e.warningTick>=item.changes.arena)}))):[];
    const sources=phasePrefix?[...new Set(attackRows.flatMap(r=>r.events).map(e=>e.source))]:[item.changes.turret?.id??item.changes.source];
    let gate=proof.errors.some(e=>e.mode!=='extended')?{pass:false,reason:'UNVERIFIED_GROWTH'}:
     judgeCounterplay(required,rows,sources);
    if(cohortScout&&gate.reason==='NO_OBSERVED_CHANGED_ATTACK')gate={pass:false,reason:'EARLY_RELIEF_ONLY'};
    if(gate.pass&&['geometry','contact-lane','phase-anchor','mobile-pressure'].includes(scoutTransform)&&rows.some(r=>r.answer?.diagnostic?.pathNearBlocked!==0)){
     gate={pass:false,reason:'AUTHORED_MOVEMENT_TARGETS_OBSTRUCTED'};
    }
    reviewed.push({id:item.id,changes:item.changes,gate,...(phasePrefix?{attackRows}:{}),outcomes:rows.map(r=>({policy:r.policy,active:r.answer?.result??null,idle:r.idle?.result??null,
     activeHpPct:r.answer?.diagnostic?.hpPct??null,idleHpPct:r.idle?.diagnostic?.hpPct??null,
     activeObstructedTargets:r.answer?.diagnostic?.pathNearBlocked??null,
     ...(cohortScout?{activeTick:r.answer?.tick??null,contactsBefore1820:(r.answer?.trace??[]).filter(e=>e.event==='lab-damage'&&e.kind==='contact'&&e.tick<1820).reduce((n,e)=>Math.round((n+e.hpRemoved)*100)/100,0)}:{})}))});
    if(gate.pass)break;
   }
   const report={disposition:'not-installable',scoutTransform,selected:null,checked:reviewed.length,reviewed,
    pressureWindows:evidence?.active.pressure.length??0,telegraphedAttacks:evidence?.idle.emissions.length??0,
    passedWitness:reviewed.some(r=>r.gate.pass),source:{...manifest,candidateStrategySha256:sha256(fs.readFileSync(strategyModule))},base:sourceHash[d.id],
    required:required.map(r=>({policy:r.policy,route:r.route,coins:r.coins})),pathErrors:paths.errors};
   terminal(n.displayId,'COUNTERPLAY_SCOUT_REPLAY_ONLY',report,{gateOK:false,idleOK:false});
   continue;
 }
 const baseline=lab.audit(d,def,growthOptions);
 const mandatory=baseline.rows.filter(r=>verifiedModes.has(r.mode));
 const shortest=mandatory.filter(r=>r.mode==='shortest').length;
 const recovered=mandatory.length-shortest;
 const growth={shortest,recovered,predecessorRetries:retries,policyPaths:mandatory.map(pathSummary),attempts:baseline.attempts};
 const alternates=baseline.rows.filter(r=>r.mode==='extended'&&r.answer?.result==='won'&&r.idle?.result==='lost');
 if(probeProfiles){
  const {evidenceFor,liveEmissions}=require('./counterplay-evidence.cjs');
  const outcomes=mandatory.map(row=>({policy:row.policy,shopSeed:row.shopSeed,mode:row.mode,build:row.build,coins:row.coins,
   active:row.answer?.result??null,idle:row.idle?.result??null,
   activeDiagnosis:row.answer?.diagnostic??null,idleDiagnosis:row.idle?.diagnostic??null,
   ...(damageProbe?{activeAttribution:damageProbe.summarizeDamage(row.answer?.trace??[]),idleAttribution:damageProbe.summarizeDamage(row.idle?.trace??[]),observedContactPressure:damageProbe.contactPressure(row.answer?.trace??[])}:{}),
   activePressure:row.answer?.trace?.filter(e=>e.event==='pressure-loss').sort((a,b)=>b.weight-a.weight||a.tick-b.tick).slice(0,8)??[],
   ...(roomProbe?{activeWarningRoom:row.answer?.trace?.filter(x=>x.event==='lab-warning-room').slice(-12)??[],
     idleWarningRoom:row.idle?.trace?.filter(x=>x.event==='lab-warning-room').slice(-12)??[]}:{}),
   ...(carryProbe?{activeCarry:carryProbe.waveCarry(row.answer?.trace),idleCarry:carryProbe.waveCarry(row.idle?.trace)}:{}),
   idleAttacks:liveEmissions(row.idle?.trace).slice(0,28)}));
  const evidence=evidenceFor(mandatory);
  const failures=baseline.errors.filter(e=>e.mode!=='extended').map(({policy,reason,predecessor,error})=>({policy,reason,predecessor,error}));
  terminal(n.displayId,experiment?'COUNTERFACTUAL_PRESSURE_ONLY':requiredPressure?'REQUIRED_PRESSURE_ONLY':'PROFILE_PROBE_ONLY',{disposition:'not-installable',...(experiment?{experiment}:{}),profiles:probeProfiles,source:manifest,base:sourceHash[d.id],policyPaths:growth.policyPaths,
   outcomes,failures,combinationEvidence:evidence?{pressureWindows:evidence.active.pressure.length,telegraphedAttacks:evidence.idle.emissions.length}:null,selected:null},
   {gateOK:false,idleOK:false});
  continue;
 }
 const failed=baseline.errors.filter(e=>e.mode!=='extended').map(({policy,reason,predecessor,error,missing})=>({policy,reason,predecessor,error,missing}));
 if(failed.length||!mandatory.length){
   terminal(n.displayId,'GROWTH_PATH_BLOCKED',{base:sourceHash[d.id],...growth,failed,selected:null},{gateOK:false,idleOK:false});
   continue;
 }
 const reports=baseline.rows.map(r=>({trace:r.answer?.trace??[],until:r.answer?.tick??0}));
 const issues=L.inspect(def,reports),variants=L.propose(def,issues);
 console.log(JSON.stringify({stage:n.displayId,base:sourceHash[d.id],issues,candidates:variants.length,...growth,alternate:alternates.length}));
 const qualify=[];
 for(const proposal of variants){
  const proof=lab.audit(d,proposal.definition,growthOptions);
  const byKey=new Map(proof.rows.map(r=>[keyRow(r),r]));
  let gate;
  if([...mandatory,...alternates].some(r=>!byKey.has(keyRow(r))))gate={pass:false,reason:'MISSING_PREVIOUSLY_VERIFIED_ROUTE'};
  else{
   const rows=[...mandatory,...alternates].map(r=>byKey.get(keyRow(r)));
   gate=L.verify(def,proposal,{...proof,rows},[...mandatory,...alternates]);
  }
  console.log(JSON.stringify({stage:n.displayId,id:proposal.id,...gate}));
  qualify.push({proposal,gate,proof});
 }
 const top=L.choose(qualify);
 if(top&&process.env.PROPOSALS){
  const file=p.join(process.env.PROPOSALS,n.displayId+'.proposal.json');
  const discard=({trace,...rest})=>rest;
  const rows=top.proof.rows.filter(r=>verifiedModes.has(r.mode)).map(r=>({...r,answer:discard(r.answer),idle:discard(r.idle)}));
  const result={stage:n.displayId,rawId:d.id,base:sourceHash[d.id],sourceSha256:manifest.htmlSha256,growthSource:manifest,growth,candidate:{id:top.proposal.id,pass:true,definition:top.proposal.definition,rows},evidence:top.gate};
  fs.writeFileSync(file+'.tmp',JSON.stringify(result,null,2)+'\n',{flag:'wx'});fs.renameSync(file+'.tmp',file);
 }
 const checked=top?top.proof.rows.filter(r=>verifiedModes.has(r.mode)):mandatory;
 const outcomes=checked.map(r=>({policy:r.policy,shopSeed:r.shopSeed,mode:r.mode,active:r.answer?.result??null,idle:r.idle?.result??null,
  ...(r.answer?.diagnostic&&r.answer.result!=='won'?{whyActive:r.answer.diagnostic}:{}),
  ...(r.idle?.diagnostic&&r.idle.result!=='lost'?{whyIdle:r.idle.diagnostic}:{})}));
 const idleOK=outcomes.length>0&&outcomes.every(r=>r.idle==='lost'),gateOK=idleOK&&outcomes.every(r=>r.active==='won');
 const movementSearch=movementSearchStatus(outcomes);
 if(counterplay){
  const {evidenceFor,judgeCounterplay}=require('./counterplay-evidence.cjs');
  const {generateCounterplayCandidates}=require('./counterplay-candidates.cjs');
  const evidence=evidenceFor(mandatory);
  const all=evidence?evidence.active.pressure.length&&evidence.idle.emissions.length
    ?generateCounterplayCandidates({definition:def,evidence,limit:8}):[]:[];
  const reviewed=[];
  for(const witness of all){
   const proof=lab.audit(d,witness.definition,growthOptions);
   const adjusted=(witness.definition.turrets??[]).filter(t=>{
    const before=(def.turrets??[]).find(q=>q.id===t.id);return before&&JSON.stringify(t)!==JSON.stringify(before);
   }).map(t=>t.id);
   const gate=judgeCounterplay(mandatory,proof.rows.filter(r=>verifiedModes.has(r.mode)),adjusted);
   reviewed.push({id:witness.id,changes:witness.changes,gate});
   if(gate.pass)break;
  }
  console.log(JSON.stringify({stage:n.displayId,event:'COUNTERPLAY_WITNESS_DIAGNOSTIC',
   disposition:'not-installable',tested:reviewed.length,reviewed,
   pressureWindows:evidence?.active.pressure.length??0,idleEmissions:evidence?.idle.emissions.length??0}));
 }
 if(args.includes('--movement-witnesses')&&movementSearch==='ROUTE_SEARCH_ELIGIBLE'){
  const trace=outcomes.flatMap(r=>r.whyActive?.hits??[]);
  let tested=0,qualified=null;
  try {
   const candidates=generateMovementRoutes({route:def.route,trace,limit:8,bounds:{minX:0,maxX:414,minY:0,maxY:680}});
   for(const candidate of candidates){
    const proof=lab.audit(d,{...def,route:candidate.route},growthOptions);
    const outcomesByPolicy=new Map(proof.rows.filter(r=>verifiedModes.has(r.mode)).map(r=>[keyRow(r),r]));
    const passes=mandatory.length>0&&mandatory.every(r=>{
     const p=outcomesByPolicy.get(keyRow(r));return p?.answer?.result==='won'&&p?.idle?.result==='lost';
    });
    tested++;
    if(passes){qualified={...candidate,passes:mandatory.length};break;}
   }
   console.log(JSON.stringify({stage:n.displayId,event:'MOVEMENT_WITNESS_DIAGNOSTIC',tested,qualified,disposition:'not-installable'}));
  }catch(e){console.log(JSON.stringify({stage:n.displayId,event:'MOVEMENT_WITNESS_DIAGNOSTIC',tested,qualified:null,disposition:'not-installable',error:String(e.message??e)}));}
 }
 terminal(n.displayId,gateOK?'AUDITED':'TARGET_GATE_FAILED',{selected:top?.proposal.id??null,outcomes,movementSearch},{gateOK,idleOK});
}
const missingTerminals=select.filter(stage=>!terminals.has(stage));
if(missingTerminals.length){
 console.error(JSON.stringify({status:'MISSING_TERMINAL_RESULTS',stages:missingTerminals}));
 if(failGate||failIdle)process.exitCode=1;
}
