"use strict";
// Exact actual-engine replay, with optional experimental in-memory navigation changes.
// Neither the live index, proof gate nor regional checkpoint is edited.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const root=path.resolve(process.env.DUMSHOT_REPO??path.resolve(__dirname,"../../.."));
const req=n=>require(path.join(root,n));
const {loadCore}=req("tools/stage-core.cjs"),L=req("tools/stage-lab/lab-core.cjs"),E=req("tools/stage-lab/economy.cjs"),P=req("tools/stage-lab/design-priors.cjs");
const raw=fs.readFileSync(path.join(root,"index.html"),"utf8");
function replace1(s,a,b){assert.equal(s.split(a).length,2,"instrumentation anchor changed: "+a.slice(0,80));return s.replace(a,b);}
function instrument(source){
 source=replace1(source,'g.distance=previous;\n   const dir=g.x>207?-1:1;', 'g.__navTrace?.("pin",null,{player:[g.x,g.y],scroll,proposedDistance:previous+scroll,blockers:g.obstacles.filter(o=>blocked({...g,distance:previous+scroll,obstacles:[o]},g.x,g.y)).map(({col,row,kind})=>({col,row,kind}))});\n   g.distance=previous;\n   const dir=g.x>207?-1:1;');
 // The original code assigned g.distance=previous before the trace; keep gameplay exact.
 source=replace1(source,'if(e.entryComplete&&(e.x<12||e.x>402||e.y<12||e.y>668)){e.entryComplete=false;', 'if(e.entryComplete&&(e.x<12||e.x>402||e.y<12||e.y>668)){g.__navTrace?.("chase-exit",e,{route:e.navRoute?.map(p=>p.slice())??[]});e.entryComplete=false;');
 source=replace1(source,'if(!e.entryComplete&&(safelyInside||Math.hypot(e.x-e.entryGoal[0],e.y-e.entryGoal[1])<=Math.max(2,m))){e.entryComplete=true;', 'if(!e.entryComplete&&(safelyInside||Math.hypot(e.x-e.entryGoal[0],e.y-e.entryGoal[1])<=Math.max(2,m))){g.__navTrace?.("entry-complete",e,{safelyInside,goal:e.entryGoal?.slice()});e.entryComplete=true;');
 source=replace1(source,'e.navRoute=enemyDetour(g,e,r,gx,gy);}', 'e.navRoute=enemyDetour(g,e,r,gx,gy);g.__navTrace?.("detour",e,{goal:[gx,gy],route:e.navRoute.map(p=>p.slice())});}');
 return source;
}
function pinSide(source){
 const a=source.indexOf("  function scrollPlayer("),z=source.indexOf("\n  }",a);
 assert(a>=0&&z>a,"scrollPlayer function anchor");
 let section=source.slice(a,z+4);
 // Preserve movement budget, exact current masks, collision and camera hold.
 // Remember the last successful escape direction during a contiguous pin.
 section=replace1(section,"const dir=g.x>207?-1:1;","const dir=g.pinSide||(g.x>207?-1:1);");
 section=replace1(section,"{g.x=x;break;}","{g.x=x;g.pinSide=sign;break;}");
 section=replace1(section,"if(!blocked(g,g.x,g.y))return scroll;","if(!blocked(g,g.x,g.y)){g.pinSide=0;return scroll;}");
 section=replace1(section,"g.distance+=scroll;return scroll;","g.distance+=scroll;g.pinSide=0;return scroll;");
 section=replace1(section,"g.y+=scroll;return scroll;","g.y+=scroll;g.pinSide=0;return scroll;");
 return source.slice(0,a)+section+source.slice(z+4);
}
function bounded(source){
 // Experimental: separate in-bounds chase graph from outside entry graph.
 source=replace1(source,'let cache=caches.get(r);','const chase=e.entryComplete===true,cacheKey=r+":"+(chase?"chase":"entry");\n    let cache=caches.get(cacheKey);');
 source=replace1(source,'if(x<-22||x>436||y<-22||y>702||blocked(g,x,y,r))continue;','if(x<-22||x>436||y<-22||y>702||(chase&&(x<12||x>402||y<12||y>668))||blocked(g,x,y,r))continue;');
 source=replace1(source,'caches.set(r,cache);','caches.set(cacheKey,cache);');
 // Ensure fallback rotation cannot cause a voluntary exit after entry.
 source=replace1(source,'if(wallHit(g,e.x,e.y,a,b,r)===Infinity&&!blocked(g,a,b,r))opts.push([a,b]);','if((!e.entryComplete||(a>=12&&a<=402&&b>=12&&b<=668))&&wallHit(g,e.x,e.y,a,b,r)===Infinity&&!blocked(g,a,b,r))opts.push([a,b]);');
 return source;
}
const outside=([x,y])=>x<12||x>402||y<12||y>668;
function run(C,d,sc){
 const def=L.compile(d).definition,state=sc.minimum?E.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:E.resolve(d.id,d.progression??{}).state;
 state.seed=sc.seed;
 const g=C.verificationStart(state,d.id,def),monitor=L.stuckMonitor(),counts={pin:0,entry:0,exit:0,chaseOutsideDetour:0,entryOutsideDetour:0},events=new Map(),last=new Map(),pinRuns=[];
 let overlap=false,firstOverlap=null,stuck=null,hold=null;
 g.labNoFX=true;
 function keep(id,row){const a=events.get(id)??[];a.push(row);if(a.length>180)a.shift();events.set(id,a);}
 g.__navTrace=(kind,e,info)=>{
  if(kind==="pin"){
   counts.pin++;
   if(!hold||hold.end!==g.tick-1){hold={start:g.tick,end:g.tick,distance:info.proposedDistance-info.scroll,first:info,last:info};pinRuns.push(hold);}
   else{hold.end=g.tick;hold.last=info;}
   return;
  }
  const base={tick:g.tick,kind,x:e.x,y:e.y,entered:e.entryComplete,bornTick:e.bornTick,player:[g.x,g.y],distance:g.distance};
  if(kind==="chase-exit")counts.exit++;
  if(kind==="entry-complete")counts.entry++;
  if(kind==="detour"){
   if(!info.route.some(outside))return;
   if(e.entryComplete)counts.chaseOutsideDetour++;else counts.entryOutsideDetour++;
  }
  keep(e.uid,{...base,...info});
 };
 while(!g.result&&g.tick<(d.duration+45)*60){
  g.targetX=sc.mode==="real-no-input"?g.x:207;g.targetY=sc.mode==="real-no-input"?g.y:460;
  C.step(g,C.TICK);
  if(!overlap){const e=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));if(e){overlap=true;firstOverlap={tick:g.tick,type:e.type??"player",x:e.x,y:e.y,bornTick:e.bornTick??null};}}
  if(g.tick%15===0)for(const e of g.enemies){if(e.hp<=0||e.behavior?.screenPattern)continue;const rows=last.get(e.uid)??[];rows.push({tick:g.tick,x:e.x,y:e.y,entered:e.entryComplete,route:e.navRoute?.map(p=>p.slice())??[],player:[g.x,g.y],distance:g.distance,blocked:C.blocked(g,e.x,e.y,e.type==="boss"?24:12)});if(rows.length>20)rows.shift();last.set(e.uid,rows);}
  if(stuck=monitor(g))break;
 }
 const result=stuck?"stuck":g.result??"timeout";
 return {summary:{tick:g.tick,result,hp:g.hp,kills:g.kills,escaped:g.escaped,overlap,firstOverlap,stuck,passed:!stuck&&!overlap&&result==="lost"&&g.hp<=0&&g.escaped===0,distance:g.distance},counts,pinRuns:pinRuns.sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,3),terminal:stuck?{events:events.get(stuck.uid)??[],samples:last.get(stuck.uid)??[]}:null};
}
const fixtures=req("tools/stage-lab/reports/lab-edge-witness-fixtures-534.json");
const batch=req("tools/stage-lab/region-batch.cjs").factory(L).init({mapSeed:50});
function generate(id){const s=batch.stages.find(x=>x.displayId===id),pr=P.select(s,0,[]),d=L.draftCandidate({...s.settings,tuning:pr.tuning,seed:s.settings.seed});const large=d.waves.find(w=>w.screenPattern);if(large&&pr.cadence&&pr.damageFactor){large.cooldown=pr.cadence;large.damageFactor=pr.damageFactor;}P.transferTiming(d,pr);return {key:"generated "+id,draft:d,scenario:{seed:1,mode:"real-no-input",minimum:false}};}
const cases=fixtures.map(({stage,...x})=>({key:"fixed "+stage,...x}));
const fixed=cases.find(x=>x.key==="fixed 1-8");
const proposed=L.cameraEntryProposals(fixed.draft,fixed.scenario,2).proposals[0];
if(proposed)cases.push({key:"fixed 1-8 entry proposal",draft:proposed.draft,scenario:fixed.scenario});
cases.push(generate("1-8"),generate("1-14"),generate("1-16"));
const variants=(process.env.LAB_NAV_VARIANTS??"baseline,bounded").split(",");
const ids=process.env.LAB_NAV_CASES?.split(",")??cases.map(c=>c.key);
const cores=Object.fromEntries(variants.map(v=>[v,loadCore(v==="bounded"?bounded(instrument(raw)):v==="pin-side"?pinSide(instrument(raw)):v==="combined"?bounded(pinSide(instrument(raw))):instrument(raw))]));
console.log(JSON.stringify({type:"start",engineHash:crypto.createHash("sha256").update(raw).digest("hex"),engine:cores[variants[0]].version,cases:ids,variants}));
for(const c of cases.filter(c=>ids.includes(c.key))){
 for(const v of variants){
  const t=performance.now(),r=run(cores[v],c.draft,c.scenario);
  if(v==="baseline"){
   const normal=L.previewIdle(c.draft,c.scenario),z=r.summary;
   assert.equal(normal.passed,z.passed,"instrumentation changed gate");
   if(!normal.passed){assert.equal(normal.result,z.result);assert.equal(normal.hp,z.hp);assert.equal(Math.round(normal.seconds*60),z.tick);assert.deepEqual(normal.stuck,z.stuck);assert.equal(normal.overlap,z.overlap);}
  }
  console.log(JSON.stringify({key:c.key,variant:v,seed:c.scenario.seed,...r,elapsedMs:Math.round(performance.now()-t)}));
 }
}
