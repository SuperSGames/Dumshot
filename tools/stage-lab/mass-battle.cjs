"use strict";
// Independent design screening for regions not yet legally reachable.
// Hypothetical loadouts are NEVER growth/acquisition/local certification.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict"),{Worker,isMainThread,parentPort}=require("node:worker_threads"),P=require("./mass-production.cjs"),{repairSettings}=require("./region-batch.cjs"),{snapshot}=require("./mass-factory.cjs");
const Learning=require("./mass-learning.cjs");
const atomic=(f,o)=>{const t=f+".tmp-"+process.pid;fs.writeFileSync(t,JSON.stringify(o)+"\n");fs.renameSync(t,f);};
function sample(C,d,region){
 const state=C.blank();state.seed=d.progression.mapSeed;state.labEconomy=C.validateEconomy(d.progression.policy);
 const lv=Math.min(state.labEconomy.weaponLevelCap,1+Math.floor((region-1)/2));
 for(const h of state.hands){h.equipped="pistol";h.owned.pistol=lv;}
 return {state,build:{weapon:"pistol",level:lv,skills:{}},scope:"explicit synthetic zero-skill pistol development loadout; not attained"};
}
const digest=d=>crypto.createHash("sha256").update(JSON.stringify(d)).digest("hex");
function cameraChoice(L,C,entry,prior){
 if(!prior?.flags?.some(f=>["MONSTER_STUCK","MONSTER_OVERLAP"].includes(f))||prior.witness?.entryComplete!==false||!L.cameraEntryProposals)return null;
 if(prior.trials?.at(-1)?.recipe==="camera-entry"&&!prior.trials.at(-1).progress)return null;
 const state=sample(C,prior.draft,entry.region).state;
 const idle=Number.isInteger(prior.idle?.seed)&&prior.idle?.mode
  ?prior.idle:L.idleDeathTest(prior.draft,L.compile(prior.draft).definition,state);
 if(!["MONSTER_STUCK","MONSTER_OVERLAP"].includes(idle.reason)||!Number.isInteger(idle.seed))return null;
 const scenario={seed:idle.seed,mode:idle.mode,state},diagnosis=L.cameraEntryProposals(prior.draft,scenario,2);
 const before=diagnosis.before.witness?.tick??0,tried=new Set([digest(prior.draft),...(prior.trials??[]).map(t=>t.signature).filter(Boolean)]);
 let best=null;
 for(const proposal of diagnosis.proposals){
  const signature=digest(proposal.draft);if(tried.has(signature)||!P.preflight(L,proposal.draft).passed)continue;
  const after=L.previewCameraTrace(proposal.draft,scenario),geometry=["MONSTER_STUCK","MONSTER_OVERLAP"].includes(after.reason);
  const afterTick=after.witness?.tick??Math.round((after.seconds??0)*60);
  // Keep only candidates that clear the observed jam or delay the first
  // failure in the exact same seed, input mode, and hypothetical build.
  if(geometry&&afterTick<=before)continue;
  const score=geometry?afterTick:100000+afterTick;
  if(!best||score>best.score)best={score,draft:proposal.draft,signature,diagnostic:{seed:idle.seed,mode:idle.mode,beforeTick:before,afterTick,beforeReason:diagnosis.before.reason,afterReason:after.reason,changedEntries:proposal.changes.length}};
 }
 return best&&{draft:best.draft,settings:prior.settings,recipe:"camera-entry",context:Learning.context(entry,prior),signature:best.signature,diagnostic:best.diagnostic};
}
function screen(L,C,entry,base,prior,learning={},profiles=[]){
 if(prior?.active&&!Number.isInteger(prior.active.spawns))prior={...prior,active:{...prior.active,spawns:L.compile(prior.draft).definition.spawns.length}};
 const flags=prior?.flags??[],attempt=(prior?.attempt??0)+1;
 let draft=prior?.draft??base.draft,settings=prior?.settings??base.settings,action="REPLAY",choice=null;
 if(prior&&flags.length){
  choice=cameraChoice(L,C,entry,prior)??Learning.propose(L,P,entry,prior,learning,profiles);
  if(choice){draft=choice.draft;settings=choice.settings;action=choice.recipe==="camera-entry"?"MEASURED_CAMERA_ENTRY":"LEARNED_"+choice.recipe.toUpperCase();}
  else{const r=repairSettings(settings,flags,attempt);settings=r.settings;draft=L.draftCandidate(settings);action=r.action;}
 }
 function finish(result){
  const trials=Learning.outcome(prior,result,choice);
  if(prior&&choice&&!result.passed&&!trials.at(-1)?.progress)
   return {...prior,attempt:result.attempt,action:"RETAIN_AFTER_"+result.action,trials,
    lastRejected:{action:result.action,flags:result.flags}};
  return {...result,trials};
 }
 const shape=P.preflight(L,draft);
 if(!shape.passed)return finish({id:entry.id,displayId:entry.displayId,region:entry.region,attempt,action,settings,draft,passed:false,flags:shape.flags,scope:"structural failure"});
 const def=L.compile(draft).definition,{state,build,scope}=sample(C,draft,entry.region),idle=L.idleDeathTest(draft,def,state);
 let answer=null,route=null,source=null;
 if(idle.passed){
  // Reuse the ordinary independent growth solver; every suggested route is
  // verified by its normal complete combat gate against this exact build.
  const g=L.candidateGrowth([]).answerFor(draft,def,state);answer=g.answer;route=g.route;source=g.source;
 }
 const passed=idle.passed&&!!answer?.passed;
 return finish({id:entry.id,displayId:entry.displayId,region:entry.region,attempt,action,settings,draft,build,scope,passed,flags:passed?[]:idle.passed?(answer?.flags??["GROWTH_ANSWER_FAIL"]):[idle.reason??"IDLE_GATE_FAILED"],idle:{passed:idle.passed,reason:idle.reason,seed:idle.seed,mode:idle.mode},witness:idle.witness??answer?.witness??null,damageEvidence:answer?.damageEvidence??null,active:answer?{passed:answer.passed,hp:answer.hp,kills:answer.kills,spawns:def.spawns.length,source}:null,diagnosticRoute:passed?route:null});
}
function ordered(entries,prior){
 const groups=new Map();for(const e of entries){if(prior.get(e.id)?.passed)continue;const a=groups.get(e.region)??[];a.push(e);groups.set(e.region,a);}
 const progressStreak=e=>{let n=0;for(const t of [...(prior.get(e.id)?.trials??[])].reverse()){if(!t.progress)break;n++;}return n>0&&n<=3?1:0;};
 for(const a of groups.values())a.sort((x,y)=>progressStreak(y)-progressStreak(x)||
  (prior.get(x.id)?.attempt??0)-(prior.get(y.id)?.attempt??0)||Number(x.role==="checkpoint")-Number(y.role==="checkpoint"));
 const out=[];while([...groups.values()].some(a=>a.length))for(const a of groups.values())if(a.length)out.push(a.shift());return out;
}
function targeted(entries,prior,family="all"){
 if(!["all","geometry","active","idle","other"].includes(family))throw Error("invalid target family "+family);
 return ordered(family==="all"?entries:entries.filter(e=>{
  const row=prior.get(e.id);return row&&!row.passed&&Learning.family(row.flags)===family;
 }),prior);
}
async function run(directory,{workers=7,jobs=36,rounds=2,maxMs=120000,repairOnly=false,targetFamily="all"}={}){
 const b=snapshot(directory),entries=b.manifest.manifest.entries,base=new Map(b.rows.map(r=>[r.id,r])),out=path.join(directory,"battle"),prior=new Map();
 fs.mkdirSync(out,{recursive:true});for(const e of entries){const f=path.join(out,e.displayId+".json");if(fs.existsSync(f)){const r=JSON.parse(fs.readFileSync(f,"utf8"));assert.equal(r.id,e.id,"battle checkpoint identity mismatch");prior.set(e.id,r);}}
 const lock=path.join(out,"RUN.lock");fs.closeSync(fs.openSync(lock,"wx"));const list=Array.from({length:workers},()=>new Worker(__filename));
 const t=performance.now();let done=0;
 function live(){const flags={};for(const r of prior.values())if(!r.passed)for(const f of r.flags)flags[f]=(flags[f]??0)+1;return {scope:"synthetic zero-skill pistol stress screen; actual progression and strict certification pending",targetFamily,planned:entries.length,checked:prior.size,passed:[...prior.values()].filter(r=>r.passed).length,failed:[...prior.values()].filter(r=>!r.passed).length,certified:0,done,flags,elapsedMs:Math.round(performance.now()-t),aiCalls:0};}
 try{
  for(let round=0;round<rounds&&done<jobs&&performance.now()-t<maxMs;round++){
   const queue=targeted(entries,prior,targetFamily).filter(e=>base.get(e.id)?.draft&&(!repairOnly||prior.has(e.id))).slice(0,jobs-done);let cursor=0;
   await Promise.all(list.map(async w=>{while(cursor<queue.length&&performance.now()-t<maxMs){const entry=queue[cursor++],result=await new Promise((resolve,reject)=>{const onError=e=>{w.off("message",onMessage);reject(e);},onMessage=r=>{w.off("error",onError);resolve(r);};w.once("message",onMessage);w.once("error",onError);w.postMessage({entry,base:base.get(entry.id),prior:prior.get(entry.id),learning:Learning.learn([...prior.values()]),profiles:Learning.profileList([...prior.values()])});});assert.equal(result.id,entry.id,"battle worker response identity mismatch");prior.set(entry.id,result);atomic(path.join(out,entry.displayId+".json"),result);done++;if(done%12===0){atomic(path.join(out,"status.json"),live());atomic(path.join(out,"learning.json"),Learning.learn([...prior.values()]));}}}));
  }
  const result=live();atomic(path.join(out,"status.json"),result);atomic(path.join(out,"learning.json"),Learning.learn([...prior.values()]));return result;
 }finally{await Promise.all(list.map(w=>w.terminate()));fs.unlinkSync(lock);}
}
module.exports={sample,screen,ordered,targeted,run};
if(!isMainThread&&require.main===module){const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();parentPort.on("message",x=>{try{parentPort.postMessage(screen(L,C,x.entry,x.base,x.prior,x.learning,x.profiles));}catch(e){parentPort.postMessage({id:x.entry.id,displayId:x.entry.displayId,region:x.entry.region,attempt:(x.prior?.attempt??0)+1,settings:x.prior?.settings??x.base.settings,draft:x.prior?.draft??x.base.draft,passed:false,flags:["WORKER_EXCEPTION"],error:e.message,trials:x.prior?.trials??[]});}});}
if(isMainThread&&require.main===module){const [directory,jobs="36",workers="7",rounds="2",maxMs="120000",mode="all",targetFamily="all"]=process.argv.slice(2);run(directory,{jobs:+jobs,workers:+workers,rounds:+rounds,maxMs:+maxMs,repairOnly:mode==="repair",targetFamily}).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});}
