"use strict";
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const root=process.argv[2]??path.resolve(__dirname,"../../..");
const req=n=>require(path.join(root,n));
const {loadCore}=req("tools/stage-core.cjs"),L=req("tools/stage-lab/lab-core.cjs"),E=req("tools/stage-lab/economy.cjs");
const raw=fs.readFileSync(path.join(root,"index.html"),"utf8"),needle="g.enemies.push({type,x,y,hp,maxHp:hp,";
assert.equal(raw.split(needle).length,2,"instrumentation location changed");
const html=raw.replace(needle,`g.__spawnOracle?.({index:g.spawnIndex-1,scheduledTick:fixed?.[0],tick:g.tick,type,x,y,distance:g.distance,nominalDistance:stageDistance(g.definition,g.tick),actualBlocked:blocked(g,x,y,12),nominalBlocked:blocked({...g,distance:stageDistance(g.definition,g.tick)},x,y,12),actualBlockers:g.obstacles.filter(o=>blocked({...g,obstacles:[o]},x,y,12)).map(({col,row,kind})=>({col,row,kind}))});`+needle);
const C=loadCore(html),baselineCore=loadCore();
const fixture=req("tools/stage-lab/reports/lab-edge-witness-fixtures-534.json");
function oracle(d,scenario){
 const def=L.compile(d).definition,state=scenario.minimum?E.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save").state:E.resolve(d.id,d.progression??{}).state;state.seed=scenario.seed;
 const g=C.verificationStart(state,d.id,def),monitor=L.stuckMonitor(),camera={distances:[g.distance],births:[],firstOverlap:null,terminalStuck:null,maxDrift:0};
 g.labNoFX=true;g.__spawnOracle=b=>{if(!["tank","boss"].includes(b.type)&&!def.spawns[b.index]?.[4]?.screenPattern)camera.births.push(b);};
 let cursor=0,stuck=null;
 function witness(e){const index=e.uid?Number(e.uid.split("-")[1])-1:null;return {tick:g.tick,type:e.type??"player",x:e.x,y:e.y,bornTick:e.bornTick??null,distance:g.distance,nominalDistance:C.stageDistance(def,g.tick),actualBlockers:g.obstacles.filter(o=>C.blocked({...g,obstacles:[o]},e.x,e.y,e.type==="boss"?24:12)).map(({col,row,kind})=>({col,row,kind})),birth:camera.births.find(b=>b.index===index&&b.tick===e.bornTick)??null};}
 while(!g.result&&g.tick<(d.duration+45)*60){
   if(scenario.route){while(scenario.route[cursor+1]?.[0]<=g.tick)cursor++;[,g.targetX,g.targetY]=scenario.route[cursor];}
   else {g.targetX=scenario.mode==="real-no-input"?g.x:207;g.targetY=scenario.mode==="real-no-input"?g.y:460;}
   C.step(g,C.TICK);camera.distances.push(g.distance);camera.maxDrift=Math.max(camera.maxDrift,C.stageDistance(def,g.tick)-g.distance);
   if(!camera.firstOverlap){const e=C.blocked(g,g.x,g.y)?g:g.enemies.find(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));if(e)camera.firstOverlap=witness(e);}
   if(stuck=monitor(g)){const e=g.enemies.find(e=>e.uid===stuck.uid);if(e)camera.terminalStuck={...witness(e),reason:stuck.reason};break;}
 }
 return {camera,stuck,seconds:g.tick/60,hp:g.hp,kills:g.kills,escaped:g.escaped,result:stuck?"stuck":g.result??"timeout"};
}
function compare(trace,p){
 const a=trace.camera,b=p.camera;assert.deepEqual(a.births,b.births,"exact spawn oracle differs");assert.deepEqual(a.distances,b.distances);assert.equal(a.maxDrift,b.maxDrift);
 for(const k of ["firstOverlap","terminalStuck"]){if(!b[k]){assert.equal(a[k],null);continue;}for(const x of Object.keys(b[k]))assert.deepEqual(a[k][x],b[k][x],k+"."+x);}
 for(const k of ["stuck","seconds","hp","kills","escaped","result"])assert.deepEqual(trace[k],p[k],"trace changed outcome "+k);
}
function invariant(d,proposal){
 const q=proposal.draft,b=L.compile(d),a=L.compile(q);assert.deepEqual(a.unsupported,b.unsupported);
 const normalized=x=>{const z=structuredClone(x);delete z.revision;z.waves.forEach(w=>{if(w.entries)w.entries=w.entries.map(([t])=>[t]);});return z;};
 assert.deepEqual(normalized(q),normalized(d),"non-entry fields changed");
 const canon=x=>{const z=structuredClone(x);delete z.design.revision;z.spawns=z.spawns.map(([t,type,x,y,...b])=>[t,type,...b]);return z;};
 assert.deepEqual(canon(a.definition),canon(b.definition),"compiled timing/enemy config changed");
 const actualChanges=[];for(let i=0;i<b.definition.spawns.length;i++){const x=b.definition.spawns[i],y=a.definition.spawns[i];if(x[2]!==y[2]||x[3]!==y[3])actualChanges.push({eventIndex:i,tick:x[0],type:x[1],from:x.slice(2,4),to:y.slice(2,4)});}
 assert.deepEqual(actualChanges,proposal.changes.map(({reasons,...x})=>x),"unrecorded changed compiled entries");
 assert(L.spawnQuality(a.definition).passed);assert(L.densityQuality(q,a.definition).passed);
}
for(const {stage,draft,scenario} of fixture){
 const source=structuredClone(draft),p=L.cameraEntryProposals(draft,scenario,4);
 assert.deepEqual(draft,source,"input mutated");
 compare(p.before,oracle(draft,scenario));
 assert.deepEqual(Object.fromEntries(Object.entries(p.before).filter(([k])=>k!=="camera")),L.previewIdle(draft,scenario),"trace altered existing gate result");
 for(const proposal of p.proposals)invariant(draft,proposal);
 let changedReplay=null;
 if(p.proposals.length){
  const q=p.proposals[0].draft,t=L.previewCameraTrace(q,scenario);compare(t,oracle(q,scenario));changedReplay={result:t.result,reason:t.reason,hp:t.hp,passed:t.passed,witnessTick:t.witness?.tick,drift:t.camera.maxDrift};
 }
 console.log(JSON.stringify({stage,baseline:{result:p.before.result,reason:p.before.reason,hp:p.before.hp,births:p.before.camera.births.length,drift:p.before.camera.maxDrift,firstOverlap:p.before.camera.firstOverlap?.tick,terminalStuck:p.before.camera.terminalStuck?.tick},conflicts:p.conflicts.map(x=>x.birth.index),proposals:p.proposals.length,changedReplay}));
}
