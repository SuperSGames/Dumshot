"use strict";
// Independent, read-only diagnosis. Never clears a hold or certifies a stage.
const fs=require("node:fs"),path=require("node:path");
const batchFile=path.join(__dirname,"../region-batches/region-1-seed-42.json");
const read=()=>JSON.parse(fs.readFileSync(batchFile,"utf8"));
const relevant=s=>s.labRepairGate?.hold?.flags?.some(f=>/MONSTER_(STUCK|OVERLAP)/.test(f));
const list=b=>b.stages.filter(relevant).map(s=>({id:s.id,display:s.displayId,token:s.labRepairGate.hold.token}));
const cp=x=>JSON.parse(JSON.stringify(x));
function replay(C,L,d,definition,state,seed,mode,diagnose=false){
 const g=C.verificationStart({...cp(state),seed},d.id,definition);g.labNoFX=true;if(diagnose)g.trace=[];
 const monitor=L.stuckMonitor(),limit=(d.duration+45)*60;let cursor=0,overlap=null,stuck=null;
 while(!g.result&&g.tick<limit){
  if(mode==="authored"){while(cursor+1<d.route.length&&d.route[cursor+1][0]<=g.tick)cursor++;g.targetX=d.route[cursor][1];g.targetY=d.route[cursor][2];}
  else{g.targetX=mode==="real-no-input"?g.x:207;g.targetY=mode==="real-no-input"?g.y:460;}
  C.step(g,C.TICK);
  const e=g.enemies.find(e=>e.hp>0&&C.blocked(g,e.x,e.y,e.type==="boss"?24:12));
  if(e&&!overlap)overlap={tick:g.tick,type:e.type,x:e.x,y:e.y};
  stuck=monitor(g);
  if(stuck){const e=g.enemies.find(e=>e.uid===stuck.uid);if(e)stuck={...stuck,player:{x:g.x,y:g.y},entryComplete:e.entryComplete,navRoute:e.navRoute??[],nearEnemies:g.enemies.filter(z=>z!==e&&z.hp>0&&Math.hypot(z.x-e.x,z.y-e.y)<45).map(z=>({x:z.x,y:z.y,type:z.type,bornTick:z.bornTick})).slice(0,8),nearby:g.obstacles.map(o=>{const q=C.obstacleRect(g,o);return {col:o.col,row:o.row,kind:o.kind,distance:Math.hypot(Math.max(q.x-e.x,0,e.x-q.x-q.w),Math.max(q.y-e.y,0,e.y-q.y-q.h))};}).filter(o=>o.distance<=48)};break;}
 }
 let evidence;
 if(diagnose&&(!g.result||(mode!=="authored"&&g.result!=="lost"))){
  const launches=new Map(),sources={};
  for(const event of g.trace){
   if(event.event==="launch"){
    launches.set(event.id,event.source);
    (sources[event.source]??={shots:0,hits:0}).shots++;
   }else if(event.event==="hit"&&launches.has(event.id)){
    const q=sources[launches.get(event.id)];q.hits++;q.lastHit=event.tick;
   }
  }
  evidence={player:[g.x,g.y],loadout:d.loadout,sources,
   survivors:g.enemies.filter(e=>e.hp>0).map(({uid,type,hp,x,y,bornTick,entryComplete,behavior})=>({uid,type,hp,x,y,bornTick,entryComplete,pattern:behavior?.screenPattern})),
   turrets:g.turrets.map(({id,hp,col,row})=>({id,hp,col,row}))};
 }
 return {evidence,seed,mode,result:stuck?"stuck":g.result??"timeout",ticks:g.tick,spawned:g.spawnIndex??null,kills:g.kills,escaped:g.escaped,hp:g.hp,stuck,overlap};
}
function main(){
 const b=read();if(process.argv.includes("--list")){console.log(JSON.stringify(list(b)));return;}
 const id=process.argv[2],out=process.argv[3];if(!out)throw Error("usage: crowd-replay.cjs stage-id output.json");
 const s=b.stages.find(x=>x.id===id&&relevant(x));if(!s)throw Error("no matching held stage "+id);
 const C=require("../../stage-core.cjs").loadCore(),L=require("../lab-core.cjs"),E=require("../economy.cjs");
 const hold=s.labRepairGate.hold,d=hold.candidate;
 const result={runId:process.env.GITHUB_RUN_ID??null,sha:process.env.GITHUB_SHA??null,version:C.version,sourceAudit:b.auditRevision,sourceSteps:b.steps,id,display:s.displayId,token:hold.token,startedAt:new Date().toISOString(),rows:[],complete:false,passed:false};
 const save=()=>{fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out+".tmp",JSON.stringify(result,null,2)+"\n");fs.renameSync(out+".tmp",out);};
 save();try{
  if(!d||!Array.isArray(d.route)||!d.route.length)throw Error("held candidate or authored route missing");
  const built=L.compile(d);if(built.unsupported.length)throw Error("unsupported candidate "+built.unsupported.join(","));
  const primary=E.resolve(d.id,d.progression??{}),minimum=E.resolve(d.id,{...(d.progression??{}),endlessRuns:[]},"boss","save");
  if(E.key(primary.build)!==E.key(d.loadout))throw Error("held candidate loadout proof mismatch");
  const variants=[["primary",primary.state],["minimum",minimum.state]];
  result.fingerprint=C.fingerprint(built.definition);
  result.expected=variants.reduce((n,[,st])=>n+new Set([st.seed,42,12345,289971689,314159265,987654321].filter(Number.isInteger)).size*3,0);save();
  // First report authored and actual no-input behavior, then exhaust remaining seeds.
  for(const [build,st] of variants)for(const seed of new Set([st.seed,42,12345,289971689,314159265,987654321].filter(Number.isInteger)))for(const mode of ["real-no-input","authored","fixed-origin"]){
   const started=Date.now(),row={build,...replay(C,L,d,built.definition,st,seed,mode),ms:Date.now()-started};result.rows.push(row);save();console.log("CROWD_REPLAY "+JSON.stringify(row));
  }
  result.complete=result.rows.length===result.expected;
  result.stuck=result.rows.filter(r=>r.stuck).length;result.overlap=result.rows.filter(r=>r.overlap).length;result.timeouts=result.rows.filter(r=>r.result==="timeout").length;result.escaped=result.rows.filter(r=>r.escaped>0).length;
  result.passed=result.complete&&!result.stuck&&!result.overlap&&!result.timeouts&&!result.escaped;
 }catch(e){result.error=String(e.stack||e);process.exitCode=1;}finally{result.finishedAt=new Date().toISOString();save();console.log("CROWD_DIAGNOSIS "+JSON.stringify({...result,rows:undefined}));}
}
if(require.main===module)main();
module.exports={list,replay};
