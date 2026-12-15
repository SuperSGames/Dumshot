"use strict";
// Adaptive review lane: one measured experiment per dispatch; no blind reset of the 15-failure gate.
const {createHash}=require("node:crypto");
const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const {LIMIT}=require("./lab-repair-gate.cjs");
const POLICY="causal-review-3";
function available(s,b){
 const p=s.labAdaptive;
 return !p?.escalation||p.audit!==b.auditRevision||p.policy!==POLICY||p.token!==s.labRepairGate?.hold?.token;
}
function score(r){
 if(r?.passed)return 10000;
 const flags=r?.flags??[],idle=[r?.basic?.primary,r?.basic?.minimum].filter(x=>x&&x.passed===false);
 const pressure=idle.length?Math.min(...idle.map(x=>Number.isFinite(x.hp)?clamp(1-x.hp/Math.max(1,x.diagnosis?.maxHp??100),0,1):0))*40:0;
 return -flags.length*100-(flags.some(f=>/STUCK|OVERLAP/.test(f))?300:flags.some(f=>/IDLE_CLEAR|IDLE_SURVIVED/.test(f))?200:0)+pressure;
}
function family(flags){if(flags.some(f=>/STUCK|OVERLAP/.test(f)))return "movement";if(flags.some(f=>/IDLE|SIMPLE_ROUTE/.test(f)))return "pressure";if(flags.some(f=>/INPUT|HP_MARGIN|ANSWER|ALL_KILLS|PRECISION|RHYTHM/.test(f)))return "dodge";return "design";}
// Turn a gate label plus measured witness into an actionable cause.  The old
// review record only kept flags, which made later rounds choose from a broad
// family and repeat unrelated repairs.  Keep this small, deterministic
// diagnosis in the checkpoint so the next round can explain and reuse it.
function diagnosis(report, flags){
 const evidence=report?.evidence??{}, w=report?.witness??{};
 const source=Object.entries(evidence.damageByCause??{}).sort((a,b)=>(b[1]?.amount??0)-(a[1]?.amount??0))[0];
 let cause=source?.[0]??null;
 if(!cause&&w.nearEnemies?.length)cause="crowd-pressure";
 if(!cause&&w.stuck)cause="navigation-stall";
 if(!cause&&flags.some(f=>/IDLE_TIMEOUT|IDLE_SURVIVED/.test(f)))cause="idle-survivor";
 if(!cause&&flags.some(f=>/SIMPLE_ROUTE|INPUT/.test(f)))cause="input-window";
 return {family:family(flags),cause:cause??"unattributed",flags:[...flags],sourceDamage:source?{kind:source[0],amount:source[1]?.amount??0,count:source[1]?.count??0}:null,witness:w?{tick:w.tick,x:w.x,y:w.y,stuck:w.stuck,nearby:w.nearby,nearEnemies:w.nearEnemies?.length??0}:null};
}
function createPolicy(s){const hold=s.labRepairGate.hold;return {token:hold.token,revision:0,baseline:null,best:null,history:[],seen:[],stats:{},last:null};}
function fingerprint(L,d){const b=L.compile(d);if(b.unsupported?.length)throw Error(b.unsupported.join(","));return createHash("sha256").update(JSON.stringify([b.definition,d.route,d.loadout,d.progression])).digest("hex");}
function compactIdle(x){return x?{passed:x.passed,seed:x.seed,mode:x.mode,result:x.result,hp:x.hp,seconds:x.seconds,reason:x.reason,witness:x.witness,stuck:x.stuck,overlap:x.overlap,escaped:x.escaped}:null;}
function compact(r){return {basic:{primary:compactIdle(r.basic?.primary),minimum:compactIdle(r.basic?.minimum)},passed:r.passed===true,flags:r.flags??[],fingerprint:r.baseline?.fingerprint??null,simpleWinRate:r.simpleWinRate??null,portfolioDeferred:!!r.portfolioDeferred,witness:r.basic?.primary?.witness??r.basic?.minimum?.witness??r.basic?.rhythm?.witness??r.basic?.minimumRhythm?.witness??null,evidence:r.basic?.rhythm?.damageEvidence??r.basic?.minimumRhythm?.damageEvidence??null};}
function proposal(L,s,base,kind,n,report,repairSettings){
 if(kind==="target-source")return L.repairCombatCandidate?.(base,report.flags,n,report.witness,report.evidence);
 if(kind==="relocate-crowd"&&report.witness){let q=copy(base);for(const [i,e] of [report.witness,...(report.witness.nearEnemies??[]).slice(0,3)].entries())q=L.repairCombatCandidate?.(q,report.flags,n+i,e)??q;return q;}
 if(kind==="pressure-window"){const q=copy(base);for(const [i,t] of (q.turrets??[]).entries()){if(i%3!==n%3)continue;t.cooldown=clamp(t.cooldown*(.92-.03*(n%4)),1.9,8);t.startTick=Math.max(60,t.startTick+(n%3-1)*48);t.endTick=Math.max(t.endTick??0,(q.duration+25)*60);}q.revision=(q.revision??1)+1;return q;}
 if(kind==="dodge-window"){const q=copy(base);const w=q.waves?.find(x=>x.screenPattern);if(w){if(n%3===0)w.cooldown=clamp((w.cooldown??3)*(1.1+.05*(n%4)),1.5,8);else if(n%3===1)w.bulletSpeed=clamp((w.bulletSpeed??95)*.9,75,150);else w.damageFactor=clamp((w.damageFactor??.55)*.9,.1,1.25);}else return L.repairCombatCandidate?.(base,report.flags,n,report.witness,report.evidence);q.revision=(q.revision??1)+1;return q;}
 if(kind==="rebuild-policy"){const q=repairSettings(s.settings,report.flags,n+15).settings;q.seed=((q.seed??42)+104729*(n+1))%2147483648;q.attempt=((q.attempt??0)+n)%100;return L.draftCandidate(q);}
 return null;
}
function review(L,b,s,repairSettings){
 const h=s.labRepairGate.hold,p=s.labAdaptive?.token===h.token&&s.labAdaptive.audit===b.auditRevision?s.labAdaptive:createPolicy(s);p.audit=b.auditRevision;s.labAdaptive=p;
 if(!available(s,b))return {passed:false,error:p.escalation};
 if(p.policy!==POLICY){delete p.escalation;p.policy=POLICY;}
 const others=b.stages.filter(q=>q!==s&&q.draft).map(q=>q.draft),original=h.candidate??s.seedCandidate??s.repairCandidate?.draft;
 const n=p.revision++;let kind="replay-original",d=null,r=null,key=null,err=null,preverified=null;
 try{
  const base=p.best?.draft??original??L.draftCandidate(s.settings);
  const previous=p.best?.report??{flags:h.flags??s.lastFlags,witness:h.evidence?.witness,evidence:h.evidence?.evidence};
  const f=family(previous.flags),choices=f==="movement"?["target-source","relocate-crowd","rebuild-policy"]:f==="pressure"?["target-source","pressure-window","rebuild-policy"]:f==="dodge"?["target-source","dodge-window","rebuild-policy"]:["target-source","rebuild-policy"];
  // Reuse an exact replay only when the engine revision changed. Then prioritize underexplored effective strategies.
  const pending=s.reviewCandidate;
  if(pending)delete s.reviewCandidate;
  if(pending?.token===h.token&&pending.draft?.id===s.id&&
     pending.draft.progression?.mapSeed===b.mapSeed&&
     pending.fingerprint===fingerprint(L,pending.draft)&&!p.seen.includes(pending.fingerprint)){
   // Accept only the proposed input. Recompute every gate with current peers.
   d=copy(pending.draft);kind="recheck-"+pending.strategy;
  }else if(n===0){d=base;}else{
   // Diagnose the current failure, not the historical hold label. For idle failures
   // replay the exact failed seed/input and compare real damage sources.
   // Probe a route once per distinct layout after idle and placement checks.
   if(f==="dodge"&&L.repairLocalRoute&&!p.routes?.includes(fingerprint(L,base))){
    (p.routes??=[]).push(fingerprint(L,base));
    const route=L.repairLocalRoute(base,others);
    if(route.repaired){d=route.draft;kind="verified-route";preverified=route.report;}
   }
   if(f==="pressure"&&typeof L.measuredRepair==="function"&&n%3!==0){
    const baseline=L.screenCandidate(base,others);
    const result=L.measuredRepair(base,baseline,others,p.measured??[],n,{},p.measuredTried??[]);
    if(result?.learning){p.measured=[...(p.measured??[]),result.learning].slice(-30);p.measuredTried=[...(p.measuredTried??[]),...(result.learning.tried??[]).map(key=>({scenario:result.learning.scenario,key}))].slice(-500);}
    if(result?.improved&&result.draft&&result.report){const fp=fingerprint(L,result.draft);if(!p.seen.includes(fp)){d=result.draft;key=fp;kind="measured-"+(result.learning?.selected??"pressure");preverified=result.report;}}
   }
   const rank=k=>{const t=p.stats[k]??{count:0,reward:0};return t.reward/(t.count+1)+2/Math.sqrt(1+t.count);};
   const order=choices.slice().sort((x,y)=>rank(y)-rank(x));
   if(n%4===0&&!p.stats["rebuild-policy"])order.unshift("rebuild-policy");
   if(!d)for(const k of [...new Set(order)]){
    if((p.stats[k]?.count??0)>=LIMIT)continue;
    for(let i=0;i<3&&(p.stats[k]?.count??0)<LIMIT;i++){try{const q=proposal(L,s,base,k,n+i,previous,repairSettings);if(!q)continue;const fp=fingerprint(L,q);if(p.seen.includes(fp))continue;d=q;key=fp;kind=k;break;}catch(e){if(e.message==="yield combat slice")throw e;const stat=p.stats[k]??={count:0,reward:0};stat.count++;stat.reward-=1;}}if(d)break;}
  }
  if(!d){
   p.escalation="No novel proposal within repair limit: "+previous.flags.join(",");
   throw Error(p.escalation);
  }
  key=key??fingerprint(L,d);if(p.seen.includes(key))throw Error("Duplicate experiment");
  p.seen.push(key); // exact definition identity, retained across checkpoints
  const full=preverified??L.screenCandidate(d,others);r=compact(full);
  if(n===0)p.baseline=r;
  const reward=(score(r)-score(previous))/100;
  const observed=diagnosis(r, r.flags??[]);
  const stat=p.stats[kind]??={count:0,reward:0};stat.count++;stat.reward+=clamp(reward,-10,10);
  if(!p.best||score(r)>score(p.best.report))p.best={draft:copy(d),report:r};
  p.last={kind,revision:p.revision,flags:r.flags,diagnosis:observed,passed:r.passed,reward,at:new Date().toISOString()};
  p.history.push(p.last);if(p.history.length>60)p.history.shift();
  return {passed:r.passed,draft:d,report:r,basic:full.basic??null,kind,revision:p.revision};
 }catch(e){if(e.message==="yield combat slice")throw e;err=String(e.message||e);p.last={kind,revision:p.revision,error:err,at:new Date().toISOString()};p.history.push(p.last);if(p.history.length>60)p.history.shift();return {passed:false,error:err,kind,revision:p.revision};}
}
function targets(b){return b.stages.filter(s=>s.labRepairGate?.hold&&!s.local?.passed&&available(s,b)).sort((a,z)=>(a.labAdaptive?.revision??0)-(z.labAdaptive?.revision??0)).map(s=>s.id);}
function mix(normal,reviews,limit){const ids=[];let i=0,j=0;while(ids.length<limit&&(i<normal.length||j<reviews.length)){if(j<reviews.length)ids.push(reviews[j++]);for(let k=0;k<2&&i<normal.length&&ids.length<limit;k++)ids.push(normal[i++]);}return ids;}
if(require.main===module){
 const assert=require("node:assert/strict"),s={id:"1",settings:{seed:1},lastFlags:["IDLE_CLEAR"],labRepairGate:{hold:{token:"t",flags:["IDLE_CLEAR"],candidate:{id:"1",v:0,turrets:[]}}}},b={stages:[s]};
 const L={compile:d=>({definition:d}),screenCandidate:d=>({passed:d.v===2,flags:d.v===2?[]:["IDLE_CLEAR"],baseline:{fingerprint:"x"}}),repairCombatCandidate:(d,f,n)=>({...d,v:2}),draftCandidate:q=>({id:"1",v:q.seed,turrets:[]})};
 const repairSettings=(q)=>({settings:q});
 assert.equal(review(L,b,s,repairSettings).passed,false);assert.equal(s.labAdaptive.revision,1);assert.equal(review(L,b,s,repairSettings).passed,true);assert.equal(s.labAdaptive.revision,2);assert.equal(s.labRepairGate.hold.token,"t");assert.equal(s.labAdaptive.seen.length,2);assert.deepEqual(mix(["a","b","c"],["r","s"],4),["r","a","b","s"]);assert.deepEqual(targets(b),["1"]);
 const t={id:"2",settings:{seed:2},lastFlags:["MONSTER_STUCK"],labRepairGate:{hold:{token:"t2",flags:["MONSTER_STUCK"],candidate:{id:"2",v:0,turrets:[]}}}},b2={stages:[t]};
 let measured=0;const P={...L,screenCandidate:d=>({passed:d.v===3,flags:d.v===3?[]:["IDLE_SURVIVED"],baseline:{fingerprint:"z"},basic:{primary:{passed:d.v===3,hp:d.v===3?0:15,seed:42,mode:"real-no-input"}}}),measuredRepair:(d,r)=>{measured++;const draft={...d,v:3};return {improved:true,draft,report:P.screenCandidate(draft),learning:{selected:"actual-hit-pressure",tried:["a"],scenario:"seed42"}};}};
 assert.equal(review(P,b2,t,repairSettings).passed,false);assert.equal(t.labAdaptive.best.report.flags[0],"IDLE_SURVIVED");assert.equal(review(P,b2,t,repairSettings).passed,true);assert.equal(measured,1);assert.equal(t.labAdaptive.last.kind,"measured-actual-hit-pressure");assert.equal(t.labRepairGate.hold.token,"t2");
 const exhausted={id:"e",settings:{seed:1},labRepairGate:{hold:{token:"e",candidate:{v:0},flags:["IDLE_CLEAR"]}}},batch={stages:[]};
 batch.stages.push(exhausted);
 const failing={...L,screenCandidate:()=>({passed:false,flags:["IDLE_CLEAR"]}),repairCombatCandidate:()=>null};
 for(let i=0;i<LIMIT+3;i++)review(failing,batch,exhausted,repairSettings);
 assert.equal(exhausted.labAdaptive.stats["rebuild-policy"].count,LIMIT);
 assert.deepEqual(targets(batch),[]);
 assert.ok(exhausted.labRepairGate.hold);
 batch.auditRevision="new-engine";assert.deepEqual(targets(batch),["e"]);
 const proposed={id:"p",v:2,progression:{mapSeed:42}};
 const pending={id:"p",labRepairGate:{hold:{token:"p",candidate:{id:"p",v:0},flags:["IDLE_SURVIVED"]}},
   reviewCandidate:{token:"p",fingerprint:fingerprint(L,proposed),draft:proposed,strategy:"probe"}};
 const peers={stages:[pending],mapSeed:42};
 const check=review({...L,screenCandidate:()=>({passed:false,flags:["INPUT_SENSITIVE"]})},peers,pending,repairSettings);
 assert.equal(check.kind,"recheck-probe");
 assert.equal(check.passed,false);
 assert.equal(pending.reviewCandidate,undefined);
 assert.ok(pending.labRepairGate.hold);
 console.log("Adaptive review regression passed");
}
module.exports={review,targets,mix,family,diagnosis,fingerprint,POLICY};
