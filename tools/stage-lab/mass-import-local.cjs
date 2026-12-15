"use strict";
// Bridge a synthetic battle draft into a regional local candidate. Every
// route and final draft must pass the unchanged regional gates independently.
const fs=require("node:fs"),zlib=require("node:zlib"),assert=require("node:assert/strict"),P=require("./mass-production.cjs");
function recover(L,row,others=[]){
 if(!row?.passed||!row.draft)return {passed:false,reason:"no passed development battle"};
 const candidates=[{source:"authored",draft:row.draft}];
 if(row.diagnosticRoute&&JSON.stringify(row.diagnosticRoute)!==JSON.stringify(row.draft.route))
  candidates.push({source:"diagnostic-route",draft:{...row.draft,route:structuredClone(row.diagnosticRoute)}});
 let last=null;
 for(const candidate of candidates){
  const shape=P.preflight(L,candidate.draft);
  if(!shape.passed){last={passed:false,source:candidate.source,flags:shape.flags};continue;}
  let report;
  try{report=L.screenCandidate(candidate.draft,others);}catch(e){last={passed:false,source:candidate.source,error:e.message};continue;}
  if(report.passed)return {passed:true,source:candidate.source,draft:candidate.draft};
  last={passed:false,source:candidate.source,flags:report.flags};
  if(!report.flags?.some(f=>["ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN","PREAUTHORED_ANSWER_FAILED","INPUT_SENSITIVE"].includes(f)))continue;
  let repaired;
  try{repaired=L.repairLocalRoute(candidate.draft,others,report);}catch(e){last={...last,error:e.message};continue;}
  if(repaired?.report?.passed)return {passed:true,source:candidate.source+"+repair",draft:repaired.draft};
 }
 return last??{passed:false,reason:"no candidate"};
}
function recoverGrowth(L,row,state,others=[]){
 if(!row?.passed||!row.draft||!state)return {passed:false,reason:"exact attained state and passed development draft required"};
 const d={...row.draft,route:structuredClone(row.diagnosticRoute??row.draft.route)};
 if(!P.preflight(L,d).passed)return {passed:false,reason:"development layout failed structural gate"};
 const definition=L.compile(d).definition;
 let selected;
 try{selected=L.candidateGrowth([]).answerFor(d,definition,state,{suggestedRoute:row.diagnosticRoute});}
 catch(e){return {passed:false,error:e.message};}
 if(!selected.answer?.passed)return {passed:false,flags:selected.answer?.flags??["EXACT_BUILD_ANSWER_FAILED"],answer:selected.answer};
 const base={...d,route:structuredClone(selected.route)},shifts=[[0,0,-10],[0,0,10],[0,-6,6],[0,6,-6],[-6,0,0],[6,0,0],[-12,6,0],[12,-6,0]];
 const drafts=[base,...shifts.map(([dt,dx,dy])=>{
  const q=structuredClone(base);q.route=q.route.map(([t,x,y],i)=>i?[Math.max(1,t+dt),Math.max(18,Math.min(396,x+dx)),Math.max(18,Math.min(662,y+dy))]:[t,x,y]);
  q.routeStyle="custom";q.revision=(q.revision??1)+1;
  q.answerPlan={version:1,method:"route-first",actions:q.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"joint exact-build and local route"}))};
  return q;
 })];
 for(let i=0;i<drafts.length;i++){
  const q=drafts[i];
  if(!P.preflight(L,q).passed)continue;
  try{
   const exact=L.combatRhythm(q,L.compile(q).definition,state,{growth:true});
   if(!exact.passed)continue;
   const local=L.screenCandidate(q,others);
   if(local.passed)return {passed:true,source:i?"exact-build-route-shift-"+i:"exact-build-route",draft:q,answer:{passed:true,kills:exact.kills,hp:exact.hp}};
  }catch(e){continue;}
 }
 return {passed:false,reason:"no route passed both exact attained build and regional local gate",answer:selected.answer};
}
function run(archiveFile,checkpoint,output,{limit=Infinity}={}){
 assert.notEqual(require("node:path").resolve(checkpoint),require("node:path").resolve(output),"output must differ from checkpoint");
 const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(archiveFile))),b=JSON.parse(fs.readFileSync(checkpoint,"utf8"));
 const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L),rows=new Map(archive.battle.map(r=>[r.id,r]));
 R.upgradeAudit(b);
 const result={region:b.region,examined:0,adopted:[],rejected:[],scope:"independent current regional local gate; no growth, strict, or curve certification"};
 for(const stage of b.stages){
  if(result.examined>=limit)break;
  const row=rows.get(stage.id);
  if(stage.local?.passed||!row?.passed)continue;
  result.examined++;
  const others=b.stages.filter(s=>s.id!==stage.id&&s.draft).map(s=>s.draft),state=stage.repairCandidate?.growthScenario?.state;
  const candidate=state?recoverGrowth(L,row,state,others):recover(L,row,others);
  let adopted=false,error=null;
  if(candidate.passed)try{adopted=R.adoptCandidate(b,candidate.draft);}catch(e){error=e.message;}
  if(adopted)result.adopted.push({id:stage.displayId,source:candidate.source});
  else result.rejected.push({id:stage.displayId,flags:candidate.flags??candidate.answer?.flags??[],reason:error??candidate.reason??candidate.error??(candidate.passed?"regional adoption gate rejected":"exact attained-build or local gate rejected")});
 }
 fs.writeFileSync(output,JSON.stringify(b)+"\n",{flag:"wx"});
 return {...result,counts:R.summary(b).counts,output};
}
module.exports={recover,recoverGrowth,run};
if(require.main===module){const [archive,checkpoint,output]=process.argv.slice(2);if(!archive||!checkpoint||!output)throw Error("usage: mass-import-local.cjs checkpoint.json.gz regional.json new-regional.json");console.log(JSON.stringify(run(archive,checkpoint,output)));}
