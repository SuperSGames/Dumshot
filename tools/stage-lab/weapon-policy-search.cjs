"use strict";
// A bounded counterfactual screening panel, NOT acquisition/certification.
// Same global policy for every witness, even when witnesses were attained
// under different policies. A candidate must preserve all measured controls.
const cp=structuredClone;
const round=x=>Math.round(x*1000)/1000;
function hypotheses(policy,witnesses,{limit=8,starter="pistol"}={}){
 const failed=witnesses.filter(w=>w.role==="failure");
 const ids=[...new Set(failed.flatMap(w=>[w.scenario.build?.left,w.scenario.build?.right]))].filter(id=>id&&id!==starter&&policy.weaponStats[id]);
 // Rank by number of distinct failing builds, then deterministic ID.
 ids.sort((a,b)=>failed.filter(w=>[w.scenario.build.left,w.scenario.build.right].includes(b)).length-failed.filter(w=>[w.scenario.build.left,w.scenario.build.right].includes(a)).length||a.localeCompare(b));
 const changes=[];
 for(const id of ids.slice(0,3))for(const [field,factor] of [["delay",.85],["damage",1.2]])changes.push({ids:[id],field,factor});
 if(ids.length>1)for(const [field,factor] of [["delay",.85],["damage",1.2]])changes.push({ids:ids.slice(0,3),field,factor});
 // Multi-projectile weapons can exchange wasted pellets for focused hit
 // probability; this is diagnostic, never a prescribed balancing change.
 for(const id of ids.slice(0,3))if(policy.weaponStats[id].count>1&&policy.weaponStats[id].spread>0)changes.push({ids:[id],field:"spread",factor:.75});
 return [{name:"baseline",changes:[]},...changes.slice(0,Math.max(0,Math.min(16,limit))).map(c=>({name:c.ids.join("+")+":"+c.field+":"+c.factor,changes:[c]}))];
}
function apply(C,policy,h){
 const p=cp(policy);for(const c of h.changes)for(const id of c.ids)p.weaponStats[id][c.field]=round(p.weaponStats[id][c.field]*c.factor);
 return C.validateEconomy(p);
}
function search(C,policy,witnesses,replay,options={}){
 if(!witnesses.length||!witnesses.some(w=>w.role==="failure")||!witnesses.some(w=>w.role==="control"))throw Error("require failure and passing control witnesses");
 if(new Set(witnesses.map(w=>w.id)).size!==witnesses.length||witnesses.some(w=>!["control","failure"].includes(w.role)||!w.scenario?.state||!w.scenario?.route||!w.scenario?.build))throw Error("invalid exact witnesses");
 const trials=[];
 const ordered=[...witnesses.filter(w=>w.role==="failure"),...witnesses.filter(w=>w.role==="control")];
 const proposed=hypotheses(policy,witnesses,options),picked=options.onlyNames?proposed.filter(h=>h.name==="baseline"||options.onlyNames.includes(h.name)):proposed;
 if(options.onlyNames?.some(name=>!picked.some(h=>h.name===name)))throw Error("unknown trial name");
 for(const h of picked){
  const p=apply(C,policy,h),rows=[];
  for(const w of ordered){
   const state=cp(w.scenario.state);state.labEconomy=cp(p);
   const out=replay(w,state);if(!out||typeof out.passed!=="boolean"||!Number.isFinite(out.kills)||!Number.isFinite(out.hp))throw Error("invalid replay result");
   rows.push({id:w.id,role:w.role,passed:out.passed,kills:out.kills,hp:out.hp,flags:out.flags??[],...(out.recovery?{recovery:out.recovery}:{})});
   if(options.fast&&h.name!=="baseline"&&!out.passed)break;
  }
  const complete=rows.length===witnesses.length,retained=complete&&rows.filter(r=>r.role==="control").every(r=>r.passed),fixed=rows.filter(r=>r.role==="failure"&&r.passed).length;
  trials.push({name:h.name,changes:h.changes,rows,complete,retained,fixed,eligible:retained&&fixed===witnesses.filter(w=>w.role==="failure").length});
 }
 const baseline=trials[0],ranked=trials.slice(1).filter(r=>r.eligible).sort((a,b)=>Math.min(...b.rows.map(r=>r.hp))-Math.min(...a.rows.map(r=>r.hp)));
 // If a supposed passing control cannot be replayed under the baseline,
 // the panel cannot support a policy recommendation.
 const selected=baseline.retained&&!baseline.eligible?ranked[0]??null:null;
 return {experimentalOnly:true,scope:"exact-state counterfactual"+(options.allowRouteRecovery?" with independently replayed bounded route recovery":" with fixed route")+"; no actual acquisition, idle, full-cohort or certification proof",baselineControlsPassed:baseline.retained,trials,selected:selected?{name:selected.name,policy:apply(C,policy,selected)}:null};
}
// Production laboratory entry point: run a manifest of exact acquired
// witnesses with the existing independent growth gate. This never installs
// a candidate or changes a checkpoint.
function runExactPanel(L,C,policy,witnesses,options={}){
 const session=L.candidateGrowth([]),definitions=new Map(witnesses.map(w=>[w.id,L.compile(w.draft).definition]));
 return search(C,policy,witnesses,(w,state)=>{
  const def=definitions.get(w.id),r=session.repairWitness(w.draft,def,state,w.scenario.route);
  if(!r)throw Error("invalid exact witness route");
  const a=r.answer;
  if(!a.passed&&options.allowRouteRecovery){
   const dodge=require("./growth-contact-repair.cjs").anticipateDodge({route:w.scenario.route,flags:a.flags,evidence:a.damageEvidence},1);
   if(dodge){const check=session.repairWitness(w.draft,def,state,dodge);if(check?.answer.passed)return {...check.answer,recovery:"anticipate-dodge"};}
  }
  return a;
 },options);
}
module.exports={hypotheses,apply,search,runExactPanel};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path"),[manifest,output]=process.argv.slice(2);
 if(!manifest||!output||path.resolve(manifest)===path.resolve(output))throw Error("usage: weapon-policy-search.cjs witness-manifest.json new-report.json");
 const m=JSON.parse(fs.readFileSync(manifest)),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),started=performance.now();
 const result=runExactPanel(L,C,m.policy,m.witnesses,m.options);result.elapsedMs=Math.round(performance.now()-started);
 fs.writeFileSync(output,JSON.stringify(result,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify({scope:result.scope,selected:result.selected?.name??null,elapsedMs:result.elapsedMs}));
}
