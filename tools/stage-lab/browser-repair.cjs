"use strict";
const fs=require("node:fs"),path=require("node:path"),B=require("./game-bridge.cjs"),S=require("./representative-stages.cjs"),A=require("./adaptive-balance.cjs"),R=require("./research-v3.cjs").factory({}),M=require("./learning-memory.cjs");
const clone=x=>JSON.parse(JSON.stringify(x)),policies=["authored","horizontal","orbit","cutback","vertical","edge","idle"];
// This identical replay function executes in Node and native Chrome. No loosened HP tolerance.
function replay(C,bridge,route,policy,trace=false,current=null){
 const g=current??bridge.start(),frames=[],initialTick=g.tick;let i=0;
 const r=x=>Math.round((x??0)*1e6)/1e6;
 const frame=()=>[g.tick,r(g.hp),r(g.x),r(g.y),r(g.pet?.x),r(g.pet?.y),r(g.pet?.hp),g.kills,g.spawnIndex,g.enemies.length,g.shots.length,g.hostile.length,r(g.enemies.reduce((n,e)=>n+e.x+e.y+e.hp,0)),r(g.hostile.reduce((n,b)=>n+b.x+b.y,0))];
 if(trace)frames.push(frame());
 while(!g.result){while(i+1<route.length&&route[i+1][0]<=g.tick)i++;g.targetX=policy==="idle"?g.x:route[i][1];g.targetY=policy==="idle"?g.y:route[i][2];bridge.step(g,C.TICK);if(trace)frames.push(frame());}
 const q=bridge.report(g);return {initialTick,result:q.result,ticks:q.ticks,hp:q.hp,kills:q.kills,escaped:q.escaped,frames};
}
function differences(a,b){return ["result","ticks","kills","escaped","hp"].filter(k=>k==="hp"?(!Number.isFinite(a.hp)||!Number.isFinite(b.hp)||Math.abs(a.hp-b.hp)>.0051):a[k]!==b[k]);}
function divergence(a,b){const n=Math.min(a.length,b.length);for(let i=0;i<n;i++)if(a[i].some((x,j)=>Math.abs(x-b[i][j])>1e-4))return {tick:a[i][0],fields:a[i].map((x,j)=>Math.abs(x-b[i][j])<=1e-4?null:["tick","hp","x","y","petX","petY","petHP","kills","spawn","enemies","shots","hostile","enemyState","bulletState"][j]).filter(Boolean),node:a[i],browser:b[i]};return a.length===b.length?null:{tick:n,fields:["length"]};}
function candidates(pack,at){
 const ws=pack.draft.waves.map((w,i)=>({w,i})).filter(x=>!x.w.screenPattern&&Array.isArray(x.w.entries)&&x.w.entries.length&&x.w.tick<=at+60).sort((a,b)=>Math.abs(a.w.tick-at)-Math.abs(b.w.tick-at));
 const out=[];for(const delta of [1,-1,3,-3,6,-6]){const target=ws[0];if(!target)break;const d=clone(pack.draft),w=d.waves[target.i];if(w.entries.some(e=>e[0]+delta<1||e[0]+delta>d.duration*60))continue;w.entries=w.entries.map(e=>[e[0]+delta,...e.slice(1)]);w.tick=w.entries[0][0];out.push({draft:d,timeline:clone(pack.timeline),action:"wave-tick:"+target.i+":"+delta});}
 return out;
}
function memory(key){const dir=process.env.LAB_LEARNING_DIR;if(!dir)return {records:[],save:()=>{}};const f=path.join(dir,key+".json");let db;try{db=JSON.parse(fs.readFileSync(f,"utf8"));}catch{db={schema:1,key,actions:{},frontier:[],observations:[]};}db.browser??={records:[]};return {records:db.browser.records,save(row){db.browser.records=[...db.browser.records.filter(x=>x.id!==row.id),row].slice(-100);fs.mkdirSync(dir,{recursive:true});const tmp=f+".browser.tmp";fs.writeFileSync(tmp,JSON.stringify(db));fs.renameSync(tmp,f);this.records=db.browser.records;}};}
function stageFor(s,pack,ev,action){return {...s,draft:pack.draft,timeline:pack.timeline,pack,best:ev.best,idle:ev.idle,runs:ev.runs,winCount:ev.winCount,easiest:ev.easiest,playbacks:ev.playbacks,flags:[],browserRepair:action};}
async function verify({browser,page,post,list,packs,playbacks,errors,output}){
 const stages=list.stages.map(s=>({...s,draft:packs[s.key].draft,timeline:packs[s.key].timeline,pack:packs[s.key],playbacks:playbacks[s.key]}));
 const chrome=browser.version(),verified=[],failures=[],bare=await browser.newPage();
 async function open(pack){const q=await post("gamepreview",{pack});await page.goto("http://127.0.0.1:8882"+q.url);await page.locator("#stage").waitFor({timeout:45000});}
 const routes=pack=>policies.map(policy=>({policy,route:R.makeRoute(pack.draft,policy)}));
 async function browserRuns(pack){await open(pack);return page.evaluate(({source,routes})=>{const f=new Function("return ("+source+")")();return routes.map(q=>({policy:q.policy,...f(C,labBridge,q.route,q.policy)}));},{source:replay.toString(),routes:routes(pack)});}
 async function diagnose(pack,s,mismatch){
  const q=routes(pack).find(x=>x.policy===mismatch.policy),code=B.buildRuntime(pack),{C,labBridge}=new Function(code+";return {C,labBridge};")();
  const node=replay(C,labBridge,q.route,q.policy,true);
  const chromeBare=await bare.evaluate(({code,source,q})=>{const runtime=new Function(code+";return {C,labBridge};")(),f=new Function("return ("+source+")")();return f(runtime.C,runtime.labBridge,q.route,q.policy,true);},{code,source:replay.toString(),q});
  const preview=await page.evaluate(({source,q})=>new Function("return ("+source+")")()(C,labBridge,q.route,q.policy,true),{source:replay.toString(),q});
  const d={kind:differences(node,chromeBare).length?"RUNTIME_DIVERGENCE":differences(chromeBare,preview).length?"PREVIEW_DIVERGENCE":"REPORT_DIVERGENCE",policy:q.policy,fields:differences(mismatch.expected,mismatch.actual),first:divergence(node.frames,preview.frames),bareFirst:divergence(node.frames,chromeBare.frames)};
  console.log("BROWSER_DIAGNOSIS "+JSON.stringify({key:s.key,...d}));return d;
 }
 async function compare(pack,s){const actual=await browserRuns(pack),expected=s.runs;return actual.map(a=>({policy:a.policy,expected:expected.find(x=>x.policy===a.policy),actual:a})).filter(x=>!x.expected||differences(x.expected,x.actual).length);}
 async function live(pack,s){await open(pack);const route=R.makeRoute(pack.draft,s.best.policy);
  // Start and pause within one native event-loop turn: no uncontrolled input ticks.
  await page.evaluate(()=>labBridge.armTestStart());await page.locator("#stage").click();await page.locator("#field").waitFor({timeout:45000});await page.locator("#pause").click();await page.locator("#resume").waitFor({timeout:10000});await page.evaluate(()=>{if(labBridge.game.tick!==0)throw Error("test start gate failed");labBridge.releaseTestStart();});
  const r=await page.evaluate(({source,route,policy})=>new Function("return ("+source+")")()(C,labBridge,route,policy,false,labBridge.game),{source:replay.toString(),route,policy:s.best.policy});
  await page.locator("#resume").click();await page.locator("#packRetry").waitFor({timeout:10000});
  if(await page.evaluate(()=>localStorage.getItem("dumshot-v010"))!==null)throw Error("live save modified");
  if(r.initialTick!==0||differences(r,s.best).length)throw Error("native UI mismatch "+JSON.stringify(r));return r;
 }
 try{
  for(let i=0;i<stages.length;i++){
   let s=stages[i],pack=s.pack;const mem=memory(s.key);const recipe=S.recipes.find(r=>r.key===s.key);
   try{
    let bad=await compare(pack,s);
    if(bad.length){const diag=await diagnose(pack,s,bad[0]);mem.save({id:M.digest([chrome,pack.digest,"baseline"]),chrome,pack:pack.digest,action:"baseline",passed:false,diagnosis:diag,fields:bad.map(x=>({policy:x.policy,fields:differences(x.expected,x.actual)}))});
     // Never repair a runtime mismatch by changing expected HP, rounding tolerances, or skipping a route.
     const known=mem.records.filter(x=>x.chrome===chrome&&x.engine===pack.engineRevision&&x.passed&&x.design).map(x=>({...x.design,action:"learned:"+x.action}));
     const fresh=[],options=[]; // Runtime/preview/report mismatch is a Lab defect, never a reason to mutate the stage.
     for(const d of options){
      const id=M.digest([chrome,pack.engineRevision,d.draft,d.timeline]);
      if(mem.records.some(x=>x.id===id&&!x.passed))continue;
      let trial;
      try{const ev=S.evaluate(recipe,d);ev.featureOK=S.active(s.key,ev.best.feature);ev.diversityWarnings=0;
       const flags=A.diagnose(ev,s.key==="boss"?1:2);
       if(flags.length){mem.save({id,chrome,engine:pack.engineRevision,action:d.action,passed:false,flags});continue;}
       const p=B.makePack(d.draft,d.timeline,"minimum");trial=stageFor(s,p,ev,d.action);
       const trialSet=stages.map((x,j)=>clone(j===i?trial:x));if(!trialSet.every(x=>Array.isArray(x.playbacks)))throw Error("diversity playback missing");
       for(const x of trialSet)x.flags=x.flags.filter(f=>!f.startsWith("SIMILAR_TO_"));
       const div=S.finalize(trialSet);if(!div.sampleQualityReady){mem.save({id,chrome,engine:pack.engineRevision,action:d.action,passed:false,flags:["DIVERSITY_OR_QUALITY"]});continue;}
       const mismatches=await compare(p,trial);
       if(mismatches.length){mem.save({id,chrome,engine:pack.engineRevision,action:d.action,passed:false,flags:["BROWSER_PARITY"],fields:mismatches.map(x=>({policy:x.policy,fields:differences(x.expected,x.actual)}))});continue;}
       await live(p,trial);mem.save({id,chrome,engine:pack.engineRevision,action:d.action,passed:true,design:{draft:p.draft,timeline:p.timeline}});s=trial;pack=p;stages[i]=trial;bad=[];console.log("BROWSER_REPAIR "+JSON.stringify({key:s.key,action:d.action,hp:s.best.hp,winCount:s.winCount}));break;
      }catch(e){mem.save({id,chrome,engine:pack.engineRevision,action:d.action,passed:false,flags:["REPAIR_ERROR"],error:String(e.message)});}
     }
    }
    if(bad.length)throw Error("LAB_RUNTIME_BLOCKER (stage unchanged): "+bad.map(x=>x.policy+":"+differences(x.expected,x.actual)).join(", "));
    if(s.flags.length)throw Error("engine quality flags: "+s.flags.join(","));
    const r=await live(pack,s);verified.push(s.key);console.log("BROWSER_STAGE "+JSON.stringify({key:s.key,result:r.result,ticks:r.ticks,hp:r.hp,kills:r.kills,escaped:r.escaped,allRoutes:7,repair:s.browserRepair??null}));
   }catch(e){failures.push({key:s.key,error:String(e.message)});console.log("BROWSER_FAILURE "+JSON.stringify(failures.at(-1)));}
  }
  const final=S.finalize(stages.map(x=>clone(x)));if(output){fs.mkdirSync(output,{recursive:true});for(const s of stages)fs.writeFileSync(path.join(output,s.key+".json"),JSON.stringify(s.pack,null,2));fs.writeFileSync(path.join(output,"report.json"),JSON.stringify({...S.list(final),browserVerified:verified,browserFailures:failures,certified:false},null,2));}
  if(failures.length||errors.length||!final.sampleQualityReady)throw Error(JSON.stringify({failures,errors,quality:final.sampleQualityReady}));
  return {verified,stages};
 }finally{await bare.close();}
}
module.exports={verify,replay,differences,divergence,candidates};
