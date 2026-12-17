// Replay the shortest open paths with rewards, shops, and persisted saves from the preview engine.
// Usage: node tools/stage-lab/verify-preview-cues-wide.cjs [index.html] [--all] [--fail-on-idle]
// RNG fixtures choose legal rolls; their occurrence rates are not estimated here.
// Each named policy is just one reachable route, not a certificate for every build.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input);
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
 vm.runInThisContext(fs.readFileSync(p.join(assets,src),'utf8'));
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const mark=(s,from,to)=>{a.equal(s.split(from).length,2,'runtime probe signature changed');return s.replace(from,to);};
let probe=mark(engine,'function launchHostile(g,b,propCue=""){','function launchHostile(g,b,propCue=""){if(g.trace&&b.heavyWarning)g.trace.push({event:"attack-emission",tick:g.tick,source:b.source,heavy:true,radius:b.radius,speed:Math.hypot(b.vx,b.vy)});');
probe=mark(probe,'event:"arcade-warning",key:e.arcadeVolley.key','event:"arcade-warning",source:e.uid,key:e.arcadeVolley.key');
const C=new Function(probe.replace("return {playtestHasCatalog:","return {createBattle,playtestHasCatalog:")+'})();return C;')();
const map=C.atlasGrow(50,180,0,18).items.map(v=>v.n);
const requested=process.env.STAGES?.split(',').filter(Boolean);
const positions=requested?.map(stage=>{const pos=map.findIndex(n=>n.displayId===stage);a(pos>=0,'Stage unavailable in this preview: '+stage);return pos;});
const regionCap=positions?.length?Math.max(1,...positions.map(pos=>map[pos].chapter)):1;
const nodes=map.filter(n=>n.chapter<=regionCap&&C.stageDefinition(n.id)),save=C.blank();save.seed=50;
if(requested)console.error(JSON.stringify({auditStages:requested,reachableMapNodes:nodes.length}));
function replay(n,state,mode,definition){
 const deadSources=new Set();
 const g=definition?C.createBattle(state,'stage',n,definition):C.start(state,'stage',n);a(g,'Shortest path must actually be open');
 g.labNoFX=true;g.trace=[];
 const route=g.definition.route;let i=0, first=null,drift=0, minHp=g.hp, minBeforePickup=g.hp, followed=false;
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
  C.step(g,C.TICK);for(const t of g.turrets)if(t.hp<=0&&!deadSources.has(t.id)){deadSources.add(t.id);g.trace.push({event:'attack-source-removed',source:t.id,tick:g.tick});}minHp=Math.min(minHp,g.hp);if(g.trace.at(-1)?.event==="recovery-collect"||g.stagePotionDropped&&!g.stagePotion)followed=true;if(!followed)minBeforePickup=Math.min(minBeforePickup,g.hp);
  const boss=g.enemies.find(e=>e.type==='boss');
  if(boss){
   first??={tick:g.tick,x:boss.x,y:boss.y,distance:g.distance,regular:g.enemies.filter(e=>e!==boss&&!e.finaleEscort).length};
   drift=Math.max(drift,Math.hypot(boss.x-first.x,boss.y-first.y),Math.abs(g.distance-first.distance));
  }
 }
 return {g,result:g.result,hp:g.hp,minHp,minBeforePickup,max:g.maxHp,tick:g.tick,first,drift,
   waves:g.trace.filter(e=>['finale-support','finale-reserve'].includes(e.event)).length,
   warnings:g.trace.filter(e=>e.event==='arcade-warning').length};
}

// Adapter: invoke the existing regional-growth runner with real preview definitions.
// Nothing in the preview or its saves is written by the lab.
const factory=require(process.env.DUMSHOT_GROWTH_RUNNER||'./preview-growth-adapter.cjs').factory;
const byId=new Map(nodes.map(n=>[n.id,n]));
const authored=new Map(nodes.map(n=>[n.id,C.stageDefinition(n.id)]));
const sourceHash=Object.fromEntries(nodes.map(n=>[n.id,C.fingerprint(authored.get(n.id))]));

const build=s=>({skills:s.skills,hands:s.hands.map(h=>[h.equipped,h.owned[h.equipped]])});
const drafts=nodes.map(n=>({id:n.id,gridCols:5,combatProfile:'hybrid-v2',progression:{mapSeed:50},...authored.get(n.id)}));
const run=(d,def,state,mode)=>{
 const q=replay(byId.get(d.id),structuredClone(state),mode,def);
 const pass=mode==='idle'?q.result==='lost':q.result==='won';
 return {trace:q.g.trace,passed:pass,result:q.result,reason:pass?null:mode==='idle'&&q.result==='won'?'IDLE_CLEAR':'REPLAY_'+String(q.result),hp:q.hp,minHp:q.minHp,minBeforePickup:q.minBeforePickup,max:q.max,tick:q.tick,shots:q.g.trace.filter(e=>e.event==='launch').length,coil:q.g.trace.filter(e=>e.event==='zone'&&e.kind==='pulse').map(e=>[e.tick,e.hit,e.blocked,e.clearance]),drops:q.g.trace.filter(e=>e.event==='recovery-drop').length,heals:q.g.trace.filter(e=>e.event==='recovery-collect').length};
};
const lab=factory(C,{key:b=>JSON.stringify(b),build},raw=>({definition:authored.get(raw.id),unsupported:[]}),
 (d,def,s)=>run(d,def,s,'idle'),(d,def,s)=>run(d,def,s,'route'),()=>drafts,{
   probeDraftRoutes:false,
   policySubset:args.includes('--quick')||args.includes('--sweep')?['save','pistol-skills']:null,
   extraPolicies:['pistol-skills'],
   extraShopRng:(s,policy,step)=>{
    const pool=C.skills.filter(k=>(s.skills[k.id]||0)<C.cap).map(k=>k.id);
    const desired=Math.max(0,pool.indexOf(step%2?'rapid':'power'));let roll=0;
    return ()=>( (desired+roll++%3)%pool.length+.25 )/pool.length;
   },
   extraPurchase:({step,buy})=>{
    buy('skill',step%2?'rapid':'power');
    buy('weapon','pistol',step%2);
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
const L=require('./attack-cue-repair.cjs'),crypto=require('node:crypto');
const select=requested??nodes.map(n=>n.displayId);
const useAlternates=args.includes('--alternate-growth');
const keyRow=r=>JSON.stringify([r.mode,r.policy,r.shopSeed,r.route]);
const sha=crypto.createHash('sha256').update(html).digest('hex');
const inject=args.includes('--holdout-missing-radius');
if(inject&&process.env.PROPOSALS)throw Error('Fault injection never emits deployable proposals');
for(const d of drafts){
 const n=byId.get(d.id);let def=authored.get(d.id);
 if(!select.includes(n.displayId))continue;
 if(inject){
  a(def.design?.arcadeBoss?.heavyRadius>0,'held-out stage must have a working original radius');
  def=structuredClone(def);delete def.design.arcadeBoss.heavyRadius;
 }
 const baseline=lab.audit(d,def,{shortestOnly:!useAlternates});
 const mandatory=baseline.rows.filter(r=>r.mode==='shortest');
 const alternates=baseline.rows.filter(r=>r.mode!=='shortest'&&r.answer?.result==='won'&&r.idle?.result==='lost');
 const failed=baseline.errors.filter(e=>e.mode!=='extended').map(({policy,reason,predecessor,error,missing})=>({policy,reason,predecessor,error,missing}));
 if(failed.length||!mandatory.length){
   console.log(JSON.stringify({stage:n.displayId,base:sourceHash[d.id],status:'GROWTH_PATH_BLOCKED',shortest:mandatory.length,failed,selected:null}));
   continue;
 }
 const reports=baseline.rows.map(r=>({trace:r.answer?.trace??[],until:r.answer?.tick??0}));
 const issues=L.inspect(def,reports),variants=L.propose(def,issues);
 console.log(JSON.stringify({stage:n.displayId,base:sourceHash[d.id],issues,candidates:variants.length,shortest:mandatory.length,alternate:alternates.length}));
 const qualify=[];
 for(const proposal of variants){
  const proof=lab.audit(d,proposal.definition,{shortestOnly:!useAlternates});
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
  const rows=top.proof.rows.filter(r=>r.mode==='shortest').map(r=>({...r,answer:discard(r.answer),idle:discard(r.idle)}));
  const result={stage:n.displayId,rawId:d.id,base:sourceHash[d.id],sourceSha256:sha,candidate:{id:top.proposal.id,pass:true,definition:top.proposal.definition,rows},evidence:top.gate};
  fs.writeFileSync(file+'.tmp',JSON.stringify(result,null,2)+'\n');fs.renameSync(file+'.tmp',file);
 }
 console.log(JSON.stringify({stage:n.displayId,selected:top?.proposal.id??null}));
}
