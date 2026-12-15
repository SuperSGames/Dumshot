"use strict";
// Learn which repair operators worked in comparable observed failures.
// No score, cache hit or historical success can certify a new stage.
const REVISION="measured-portfolio-3";
function contextOf(family,row){
 const d=row.diagnosis??{},w=row.witness;
 if(family==="crowd-or-geometry")return w?.nearby?.length?"obstacle":w?.nearEnemies?.length?(w.y>=620?"edge-crowd":"crowd"):"entry";
 const turrets=(d.sources??[]).filter(t=>t.kind==="turret");
 return !turrets.some(t=>t.visible)?"no-visible-turret":!turrets.some(t=>t.launched)?"no-launch":!turrets.some(t=>t.hits)?"no-hit":"insufficient-pressure";
}
function collect(stages,exclude){
 const stats={};
 for(const s of stages??[]){if(s.id===exclude)continue;for(const e of s.causalLearning??[]){
  if(e.revision!==REVISION||!e.context)continue;
  for(const row of e.rows??[]){
   if(!Number.isFinite(row.gain))continue;
   const key=e.family+"|"+e.context+"|"+row.kind,t=stats[key]??={attempts:0,positive:0,fullPass:0,regress:0,gain:0};
   t.attempts++;t.positive+=+(row.gain>0);t.gain+=Math.max(-1,Math.min(1,row.gain/100));
   t.fullPass+=+(row.fullPassed===true);t.regress+=+(row.regressed===true);
   t.verified=(t.verified??0)+Number(typeof row.fullPassed==="boolean");
   t.successRate=t.verified?t.fullPass/t.verified:null;
   // A strategy that repeatedly fails for the same cause is removed from the
   // normal portfolio. It can only return through an explicit future revision.
   t.discarded=t.verified>=3&&(t.successRate<.25||t.regress/t.verified>=.5);
  }
 }}
 return stats;
}
function priority(stats,family,context,kind){
 const t=stats?.[family+"|"+context+"|"+kind];
 if(!t)return 0.65; // explore unmeasured operators rather than assume failure
 if(t.discarded)return -1e6;
 return (t.positive+1)/(t.attempts+2)+2*t.fullPass/(t.attempts+2)-t.regress/(t.attempts+2)+t.gain/(t.attempts+2)*.4;
}
function choose(proposals,stats,family,context,turn,limit=5){
 const groups=new Map();
 for(const p of proposals){if(stats?.[family+"|"+context+"|"+p.kind]?.discarded)continue;const q=groups.get(p.kind)??[];q.push(p);groups.set(p.kind,q);}
 const kinds=[...groups.keys()].sort((a,b)=>priority(stats,family,context,b)-priority(stats,family,context,a)||a.localeCompare(b));
 // First test distinct mechanisms, then variants; reserve one exploration
 // slot for a lower-ranked mechanism when the portfolio exceeds the budget.
 const picked=[];
 for(const k of kinds.slice(0,Math.max(0,limit-1)))picked.push(groups.get(k).shift());
 const others=kinds.filter(k=>groups.get(k).length);
 if(others.length&&picked.length<limit){const k=others[Math.abs(turn)%others.length];picked.push(groups.get(k).shift());}
 for(const k of kinds)while(groups.get(k).length&&picked.length<limit)picked.push(groups.get(k).shift());
 return picked;
}
function score(row,family){
 if(row.passed)return 10000;
 if(row.stuck||row.overlap||row.escaped)return -100; // delaying a jam is not an improvement
 const hp=1-row.hp/Math.max(1,row.diagnosis?.maxHp??100);
 // No credit for a merely later failure; require less surviving HP or removal
 // of the actual geometry violation. A full gate always remains mandatory.
 return (family==="crowd-or-geometry"?200:0)+100*Math.max(0,Math.min(1,hp));
}
function gateFamily(flags){return (flags??[]).map(f=>/STUCK|OVERLAP|BLOCKED|SPAWN|ENTRY|CROWD/.test(f)?"geometry":/IDLE|SIMPLE_ROUTE/.test(f)?"idle":/HP|ANSWER|INPUT|ROUTE/.test(f)?"playability":f).filter((v,i,a)=>a.indexOf(v)===i);}
function hasNewCritical(before,after){const prior=new Set(gateFamily(before));return gateFamily(after).some(f=>!prior.has(f)&&["geometry","idle","playability"].includes(f));}
function repairRegressed(before,full,scenarioPassed){return !full.passed&&!scenarioPassed&&hasNewCritical(before,full.flags);}
module.exports={repairRegressed,REVISION,contextOf,collect,priority,choose,score,hasNewCritical};
