// Replay the shortest open paths with rewards, shops, and persisted saves from the preview engine.
// Usage: node tools/stage-lab/audit-preview-growth.cjs [index.html] [--all] [--fail-on-idle]
// RNG fixtures choose legal rolls; their occurrence rates are not estimated here.
// Each named policy is just one reachable route, not a certificate for every build.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input);
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
 vm.runInThisContext(fs.readFileSync(p.join(assets,src),'utf8'));
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const C=new Function(engine.replace("return {playtestHasCatalog:","return {createBattle,playtestHasCatalog:")+'})();return C;')();
const nodes=C.atlasGrow(50,180,0,18).items.slice(0,24).map(v=>v.n), save=C.blank();save.seed=50;
function replay(n,state,mode,definition){
 const g=definition?C.createBattle(state,'stage',n,definition):C.start(state,'stage',n);a(g,'Shortest path must actually be open');
 g.labNoFX=true;g.trace=[];
 const route=g.definition.route;let i=0, first=null,drift=0;
 while(g.tick<7200&&!g.result){
  if(mode!=='idle'){
   while(route[i+1]?.[0]<=g.tick)i++;[,g.targetX,g.targetY]=route[i];
   const cue=definition?.design?.previewAvoidanceWitness;
   if(cue&&cue[0]>0){
     const danger=g.hostile.find(b=>{const dx=g.x-b.x,dy=g.y-b.y,speed=Math.hypot(b.vx,b.vy);return speed>0&&(dx*b.vx+dy*b.vy)/speed>0&&Math.abs(dx*b.vy-dy*b.vx)/speed<35&&Math.hypot(dx,dy)<cue[0];});
     if(danger){
       const radius=Math.hypot(danger.vx,danger.vy);
       const x=g.x+cue[1]*danger.vy/radius,y=g.y-cue[1]*danger.vx/radius;
       if(x>26&&x<388&&y>30&&y<636&&!C.blocked(g,x,y)){g.targetX=x;g.targetY=y;}
       else{const ux=2*g.x-x,uy=2*g.y-y;if(ux>26&&ux<388&&uy>30&&uy<636&&!C.blocked(g,ux,uy)){g.targetX=ux;g.targetY=uy;}}
     }
   }
   if(first&&g.definition.design?.arcadeBoss?.stationary&&n.displayId==='1-7'){
    if(mode==='camp'){g.targetX=207;g.targetY=460;}
    else {const [tempo,y]=g.definition.design.previewDodgeWitness??[83,334];g.targetX=Math.floor((g.tick-first.tick)/tempo)%2?299:108;g.targetY=y;}
   }
  }
  C.step(g,C.TICK);
  const boss=g.enemies.find(e=>e.type==='boss');
  if(boss){
   first??={tick:g.tick,x:boss.x,y:boss.y,distance:g.distance,regular:g.enemies.filter(e=>e!==boss&&!e.finaleEscort).length};
   drift=Math.max(drift,Math.hypot(boss.x-first.x,boss.y-first.y),Math.abs(g.distance-first.distance));
  }
 }
 return {g,result:g.result,hp:g.hp,max:g.maxHp,tick:g.tick,first,drift,
   waves:g.trace.filter(e=>['finale-support','finale-reserve'].includes(e.event)).length,
   warnings:g.trace.filter(e=>e.event==='arcade-warning').length};
}

// Adapter: invoke the existing regional-growth runner with real preview definitions.
// Nothing in the preview or its saves is written by the lab.
const factory=require('./regional-growth.cjs').factory;
const byId=new Map(nodes.map(n=>[n.id,n]));
const authored=new Map(nodes.map(n=>[n.id,C.stageDefinition(n.id)]));
const sourceHash=Object.fromEntries(nodes.map(n=>[n.id,C.fingerprint(authored.get(n.id))]));

const build=s=>({skills:s.skills,hands:s.hands.map(h=>[h.equipped,h.owned[h.equipped]])});
const drafts=nodes.map(n=>({id:n.id,gridCols:5,combatProfile:'hybrid-v2',progression:{mapSeed:50},...authored.get(n.id)}));
const run=(d,def,state,mode)=>{
 const q=replay(byId.get(d.id),structuredClone(state),mode,def);
 const pass=mode==='idle'?q.result==='lost':q.result==='won';
 return {passed:pass,result:q.result,reason:pass?null:mode==='idle'&&q.result==='won'?'IDLE_CLEAR':'REPLAY_'+String(q.result),hp:q.hp,max:q.max,tick:q.tick,shots:q.g.trace.filter(e=>e.event==='launch').length};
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
function slim(r){
 return {policy:r.policy,shopSeed:r.shopSeed,build:r.build,ledger:r.ledger,idle:r.idle,answer:r.answer};
}
const gates=result=>{
 const mandatory=result.rows.filter(r=>['save','pistol-skills'].includes(r.policy));
 return mandatory.length===2&&mandatory.every(r=>r.idle.result==='lost'&&r.answer.result==='won');
};
function variants(label,def){
 // Limited, deterministic playtest adjustments. The lab ranks them; it never edits the game.
 if(label==='1-7'){
  const variants=[];
  for(const [hp,damage,speed,windup,recover] of [[1.57,.34,263,[34,33],.58],[1.64,.30,272,[34,33],.54],[1.72,.33,283,[33,33],.52]])
   for(const [tempo,y] of [[83,334],[88,392]]){
    const design={...def.design,previewDodgeWitness:[tempo,y],
      arcadeBoss:{...def.design.arcadeBoss,heavyFraction:damage,heavySpeed:speed,windup,recover},
      bossSupports:{...def.design.bossSupports,bossHp:hp}};
    variants.push({id:`fixed-battery-${hp}-${tempo}`,definition:{...def,design}});
   }
  return variants;
 }
 if(['1-21','1-24'].includes(label)){
  const list=[];
  for(const [side,fraction,hp,force,rad,shift] of [[-1,.57,72,1.28,82,62],[1,.50,78,1.28,98,70],[-1,.70,86,1.48,110,78],[1,.62,85,1.38,0,0],[1,.50,82,1.17,73,-55],[-1,.65,71,1.20,94,-67]]){
   const spawns=def.spawns.slice(), candidates=def.spawns.map((r,i)=>({r,i})).filter(({r})=>r[1]==='walker'&&(side<0?r[2]<0:r[2]>414));
   const pick=candidates.sort((a,b)=>Math.abs(a.r[0]-fraction*def.duration*60)-Math.abs(b.r[0]-fraction*def.duration*60))[0];
   if(!pick)continue;
   const [tick]=pick.r, b={motion:'straight',attack:'aimed',group:'late-guard-'+tick,member:0,heading:side<0?0:180,speedFactor:1.6,
     amplitude:0,period:5,activeSeconds:1.55,windup:.74,cooldown:1.9,count:1,spread:0,bulletSpeed:205,
     radius:5,life:3.45,damageFactor:force,aimMode:'track',aimAngle:90,range:520};
   C.validateBehavior(b);spawns[pick.i]=[tick,'clown',side<0?-16:430,Math.max(140,Math.min(440,pick.r[3])),b];
   const design={...def.design,previewAvoidanceWitness:[rad,shift],mobVitals:{...def.design.mobVitals,clown:{...def.design.mobVitals?.clown,[tick]:hp}}};
   list.push({id:`late-guard-${side}-${fraction}`,definition:{...def,spawns,design}});
  }
  return list;
 }
 if(label!=='1-4'){
  const group=def.design?.encounter?.primary??def.design?.regionOneRhythm??'road';
  const sideRows=def.spawns.map((r,i)=>({r,i})).filter(({r})=>r[1]==='walker'&&(r[2]<0||r[2]>414));
  const choose=(fraction,side)=>sideRows.filter(({r})=>side<0?r[2]<0:r[2]>414)
    .sort((a,b)=>Math.abs(a.r[0]-fraction*def.duration*60)-Math.abs(b.r[0]-fraction*def.duration*60))[0];
  const large=def.spawns.findIndex(r=>r[1]==='tank');
  const result=[];
  const fractions={pincer:[.33,.75],battery:[.30,.70],dash:[.19,.57],pack:[.42,.82],finale:[.25,.57],zone:[.34,.76],barrage:[.24,.67]}[group]??[.28,.62];
  for(const [firstSide,offset,hp,damage,approach] of [[-1,0,71,1.24,0],[1,0,88,1.45,0],[-1,.12,76,1.13,0],[1,-.1,100,1.38,0],[-1,-.11,95,1.49,1],[1,.1,84,1.30,1],[-1,0,88,1.30,2],[1,0,97,1.43,2]]){
   const first=choose(fractions[0]+offset,firstSide),second=choose(fractions[1]-offset,-firstSide);
   if(!first||!second)continue;
   const spawns=def.spawns.slice(),clown={...def.design?.mobVitals?.clown};
   const slots=approach===1&&large>=0&&!def.design?.roadElite?[first,second,{r:spawns[large],i:large}]:approach===2?[second]:[first,second];
   if(large>=0&&!slots.some(q=>q.i===large))spawns[large]=spawns[large].map((v,i)=>i===4?{...v,motion:'stationary',amplitude:0}:v);
   for(const [j,{r,i}] of slots.entries()){
    const tick=r[0],side=j===1?-firstSide:firstSide,x=side<0?-16:430,y=Math.min(465,Math.max(110,(r[3]===84?255:r[3])+(approach===2?-85:approach===1?50:0)));
    const fan=(group==='battery'||group==='finale')&&j===1;
    const b={motion:'straight',attack:fan?'fan':'aimed',group:'growth-lane-'+tick,member:0,heading:side<0?0:180,speedFactor:1.75,
      amplitude:0,period:5,activeSeconds:1.3,windup:.7,cooldown:j===1?1.95:1.8,count:fan?3:1,spread:fan?32:0,bulletSpeed:190+j*13,
      radius:5,life:3.35,damageFactor:damage,aimMode:'track',aimAngle:90,range:510};
    C.validateBehavior(b);spawns[i]=[tick,'clown',x,y,b];clown[tick]=hp+j*10;
   }
   const design={...def.design,mobVitals:{...def.design?.mobVitals,clown}};
   result.push({id:`${group}-${firstSide}-${offset}-${hp}`,definition:{...def,spawns,design}});
  }
  return result;
 }
 const at=def.spawns.findIndex(r=>r[1]==='tank');
 if(at<0)return [];
 const list=[];
 for(const side of [-16,430])for(const [hp,force,speed] of [[78,1.25,202],[102,1.5,218],[125,1.72,240]]){
  const spawns=def.spawns.slice(), t=spawns[at][0], behavior={motion:'straight',attack:'aimed',
   group:'battery-flank-'+t,member:0,heading:side<0?0:180,speedFactor:1.9,amplitude:0,period:5,activeSeconds:1.35,
   windup:.65,cooldown:1.65,count:1,spread:0,bulletSpeed:speed,radius:5,life:3.2,damageFactor:force,aimMode:'track',aimAngle:90,range:550};
  C.validateBehavior(behavior);
  spawns[at]=[t,'clown',side,290,behavior];
  const design={...def.design,mobVitals:{...def.design.mobVitals,clown:{...def.design.mobVitals?.clown,[t]:hp}}};
  list.push({id:`flank-${side<0?'left':'right'}-${hp}`,definition:{...def,spawns,design}});
 }
 // A second shooter enters from the opposite flank later; it replaces a regular enemy.
 // Recombine the solo pressure passes before considering broad stat changes.
 for(const right of list.filter(v=>v.id.startsWith('flank-right')))for(const t of [903,1700]){
  const d=right.definition, i=d.spawns.findIndex(v=>v[0]===t&&v[1]==='walker');
  if(i<0)continue;
  const spawns=d.spawns.slice(), b={...spawns[at][4],group:'battery-second-'+t,heading:0};
  C.validateBehavior(b);
  spawns[i]=[t,'clown',-16,290,b];
  const design={...d.design,mobVitals:{...d.design.mobVitals,clown:{...d.design.mobVitals.clown,[t]:92}}};
  list.push({id:right.id+'-cross-'+t,definition:{...d,spawns,design}});
 }
 return list;
}
for(const d of drafts){
 const n=byId.get(d.id), target=process.env.STAGES?.split(',')??['1-4','1-7'];
 if(!args.includes('--all')&&!target.includes(n.displayId))continue;
 const def=authored.get(d.id), result=lab.audit(d,def,{shortestOnly:true});
 console.log(JSON.stringify({stage:n.displayId,revision:sourceHash[d.id],path:result.paths.shortest.map(id=>byId.get(id).displayId),flags:result.flags,errors:result.errors,rows:result.rows.map(slim)}));
 if(args.includes('--fail-on-idle')&&result.rows.some(r=>r.idle.result==='won'))process.exitCode=1;
 if(!args.includes('--sweep'))continue;
 const attempts=[];
 for(const candidate of variants(n.displayId,def)){
  const q=lab.audit({...d,route:candidate.definition.route},candidate.definition,{shortestOnly:true});
  const grew=q.rows.find(r=>r.policy==='pistol-skills')?.answer;
  const score=grew&&Number.isFinite(grew.hp)&&grew.max>0?Math.abs(grew.hp/grew.max-.48):Infinity;
  const pass=gates(q)&&q.rows.every(r=>r.answer.hp/r.answer.max>=.12)&&grew.shots>=6;
  attempts.push({id:candidate.id,pass,score,flags:q.flags,rows:q.rows.map(slim),definition:candidate.definition});
  console.log(JSON.stringify({stage:n.displayId,candidate:candidate.id,pass,score,rows:q.rows.map(slim)}));
 }
 const top=attempts.filter(q=>q.pass).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))[0];
 if(top&&process.env.PROPOSAL_OUT){const dest=process.env.PROPOSAL_OUT;fs.writeFileSync(dest+'.tmp',JSON.stringify({stage:n.displayId,rawId:d.id,base:sourceHash[d.id],candidate:top},null,2)+'\n');fs.renameSync(dest+'.tmp',dest);}
 console.log(JSON.stringify({stage:n.displayId,proposal:top?.id??null,attempts:attempts.length}));
}
