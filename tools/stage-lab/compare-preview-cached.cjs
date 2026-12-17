// Replay the shortest open paths with rewards, shops, and persisted saves from the preview engine.
// Usage: node tools/stage-lab/compare-preview-cached.cjs [index.html] [--all] [--fail-on-idle]
// RNG fixtures choose legal rolls; their occurrence rates are not estimated here.
// Each named policy is just one reachable route, not a certificate for every build.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input);
const loadedAssets=[];
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g)){
 const encoded=fs.readFileSync(p.join(assets,src));
 loadedAssets.push([src,encoded]);vm.runInThisContext(encoded.toString('utf8'));
}
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const C=new Function(engine.replace("return {playtestHasCatalog:","return {createBattle,playtestHasCatalog:")+'})();return C;')();
const nodes=C.atlasGrow(50,180,0,18).items.slice(0,24).map(v=>v.n), save=C.blank();save.seed=50;
function replay(n,state,mode,definition){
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
   if(first&&g.definition.design?.arcadeBoss?.stationary&&['1-7','1-24'].includes(n.displayId)){
    if(mode==='camp'){g.targetX=207;g.targetY=460;}
    else {const [tempo,y]=g.definition.design.previewDodgeWitness??[83,334];g.targetX=Math.floor((g.tick-first.tick)/tempo)%2?299:108;g.targetY=y;}
   }
   if(n.displayId==='1-7'&&g.stagePotion&&g.hp<g.maxHp*.78){
    const {x,y0}=g.stagePotion,y=y0+g.distance;
    if(y>=35&&y<=625&&!C.blocked(g,x,y)) {g.targetX=x;g.targetY=y;}
   }
  }
  C.step(g,C.TICK);minHp=Math.min(minHp,g.hp);if(g.trace.at(-1)?.event==="recovery-collect"||g.stagePotionDropped&&!g.stagePotion)followed=true;if(!followed)minBeforePickup=Math.min(minBeforePickup,g.hp);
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


const game=C.atlasGrow(50,180,0,18), byName=new Map(nodes.map(n=>[n.displayId,n]));
const proof=fs.readFileSync(process.env.LAB_ROWS||'release591.log','utf8').trim().split('\n').map(JSON.parse);
const size=n=>n.checkpoint?78:n.gate?68:n.displayId==='1-3'?53:[0,43,53,64][n.tier];
const states=new Map();
for(const row of proof)for(const r of row.rows){
 const s=C.blank(),last=r.ledger.at(-1)?.id;
 s.seed=50;s.cleared=r.ledger.map(x=>x.id);s.skills=r.build.skills;s.hands=r.build.hands.map(([id,lv])=>({equipped:id,owned:{pistol:1,[id]:lv}}));
 if(last){s.lastStage=last;[s.depth,s.lane]=last.split('-').map(Number);}
 const key=JSON.stringify([r.policy,s.cleared,s.skills,r.build.hands]);states.set(key,{s,policy:r.policy});
}
const opened=(s,n)=>!s.cleared.includes(n.id)&&C.selectable(s,n);
// Within this run, no outcome is reused across stage definitions or different
// initial observable engine states. All original legal pair judgments survive.
const R=require('./replay-cache.cjs');
const physical=R.store(process.env.LAB_REPLAY_CACHE||null,R.scope(html,loadedAssets,Buffer.concat([fs.readFileSync(__filename),fs.readFileSync(require.resolve('./replay-cache.cjs'))])));
let engineRuns=0, equivalentHits=0,diskHits=0;
const pairs=[];
for(const {s,policy} of states.values()){
 const open=nodes.filter(n=>opened(s,n));
 if(open.length<2)continue;
 const relevant=open.filter(n=>open.some(o=>size(n)!==size(o)&&Math.abs(n.depth-o.depth)<=4));
 if(!relevant.length)continue;
 const measured=new Map(relevant.map(n=>{
  const definition=C.stageDefinition(n.id);
  const init=C.createBattle(structuredClone(s),'stage',n,definition);
  // Stage RNG starts from depth/lane and pet RNG from the save seed. Include
  // those explicitly because generator closures aren't JSON-serializable.
  const physicalKey=JSON.stringify([n.id,n.depth,n.lane,s.seed,s.endless?.checkpointTick??0,init]);
  const cached=physical.get(physicalKey);if(cached){equivalentHits++;if(cached.where==='disk')diskHits++;return [n.id,cached.value];}
  const r=replay(n,structuredClone(s),'route',definition);
  const result={stage:n.displayId,size:size(n),victory:r.result==='won',remaining:Math.round(100*r.hp/r.max),min:Math.round(100*r.minHp/r.max),tick:r.tick,shots:r.g.trace.filter(e=>e.event==='launch'||e.event==='zone').length};
  physical.set(physicalKey,result);engineRuns++;return [n.id,result];
 }));
 for(const a of relevant)for(const b of relevant)if(size(a)<size(b)&&Math.abs(a.depth-b.depth)<=4){
  const small=measured.get(a.id),large=measured.get(b.id);
  const inverted=large.victory&&(!small.victory||large.min>=small.min+12&&large.tick<=small.tick+300);
  pairs.push({small,large,inverted,policy,after:s.cleared,skills:s.skills,kit:s.hands.map(x=>x.owned[x.equipped])});
 }
}
console.error(JSON.stringify({engineRuns,equivalentHits,diskHits}));
const inverted=pairs.filter(x=>x.inverted);console.log(JSON.stringify({matchedStates:states.size,comparisonCount:pairs.length,inversions:inverted.length,most:inverted.filter(x=>x.after.length<=2),pairs},null,2));
