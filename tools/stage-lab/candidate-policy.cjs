"use strict";
const {createHash}=require("node:crypto");
const revision="candidate-policy-1";
function fingerprint(d){
 const {revision,...content}=d;
 return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
function plan(stage){
 const flags=stage.lastFlags??[];
 const detail=stage.history?.findLast(h=>h.flags?.some(f=>flags.includes(f)))?.detail??{};
 const saved=stage.repairCandidate;
 const witness=saved?.witness??detail.witness;
 const evidence=saved?.evidence??detail.evidence;
 const cause=flags.slice().sort().join("|")||"initial";
 const context=witness?.nearby?.length?"obstacle":witness?.nearEnemies?.length?"crowd":evidence?.sources?.[0]?.category??"unknown";
 return {flags,cause,context,witness,evidence,base:saved?.draft??stage.seedCandidate??stage.draft??stage.prototype?.draft};
}
function record(stage,choice,passed){
 const stats=stage.repairStats??={};
 const row=stats[choice.key]??={attempts:0,wins:0};
 row.attempts++;
 if(passed)row.wins++;
 row.rate=row.wins/row.attempts;
 row.retired=row.attempts>=3&&row.rate<.25;
 stage.triedCandidates=[...(stage.triedCandidates??[]),choice.hash].slice(-100);
 stage.lastChoice={...choice,passed};
}
function propose(L,stage,variant,others,preflight){
 const {flags,cause,context,witness,evidence,base}=plan(stage);
 const turn=(stage.totalAttempts??0)+stage.attempts;
 const tried=new Set(stage.triedCandidates);
 const prior=base&&fingerprint(base);
 const failures=[];
 for(let pass=0;pass<3;pass++){
  const round=variant+3*pass;
  const targeted=base&&flags.length&&pass<2;
  const strategy=pass===2?"redesign-"+variant:targeted?"source-"+variant:base&&!flags.length&&!round?"seed":"layout-"+variant;
  const key=[revision,cause,context,strategy].join("/");
  const stats=stage.repairStats?.[key];
  if(stats?.retired)continue;
  try{
   let draft;
   if(targeted)draft=L.repairCombatCandidate?.(base,flags,round,witness,evidence);
   else if(strategy==="seed")draft=structuredClone(base);
   else draft=L.draftCandidate({...stage.settings,seed:((stage.settings.seed??42)+104729*round+7919*turn)%2147483648});
   if(!draft)continue;
   const hash=fingerprint(draft);
   if(tried.has(hash)||(flags.length&&hash===prior))continue;
   const check=preflight(draft);
   if(!check.passed){failures.push(...check.flags);continue;}
   const similarity=Math.max(0,...L.similarities(draft,others).map(x=>x.score));
   if(similarity>=.85){failures.push("DUPLICATE");continue;}
   const rate=stats?(stats.wins+1)/(stats.attempts+2):.5;
   return {draft,hash,key,strategy,variant,score:rate+1-similarity+Number(!!targeted||strategy==="seed")};
  }catch(error){failures.push("INVALID_LAYOUT");}
 }
 return {flags:[...new Set(failures.length?failures:["NO_NEW_CANDIDATE"])]};
}
function choose(rows){
 return rows.filter(x=>x?.draft).sort((a,b)=>b.score-a.score||a.variant-b.variant)[0];
}
module.exports={propose,choose,record,plan,revision};
