"use strict";
const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function context(flags){return [...flags].sort().join("+")||"PASS";}
function gateValue(r){return (r.qualityReasons?.length??0)*100+(r.winCount===0?30:Math.max(0,2-(r.winCount??0))*10)+(r.qualityReasons?.includes("FRAGILE_CLEAR")?Math.max(0,50-(r.bestHp??0))*.2:0);}
function update(db,parent,child){
 if(!parent||!Number.isFinite(child.score)||!Number.isFinite(parent.score))return;
 const k=context(parent.qualityReasons??[]),p=db[k]??={revision:0,actions:{},stalled:0,mode:"explore",best:null};
 const key=child.action.replace(/^meta:/,""),a=p.actions[key]??={n:0,wins:0,regressions:0,reward:0,preferred:1};
 const improvement=gateValue(parent)-gateValue(child),delta=clamp((child.score-parent.score)/100000,-1,1),passed=child.qualityReasons.length===0;
 const reward=clamp(improvement/40+delta+(passed?2:0),-3,3);
 a.n++;a.wins+=+(reward>0);a.regressions+=+(reward<0);a.reward+=reward;
 if(reward>0){p.stalled=0;if(!p.best||reward>p.best.reward)p.best={action:key,reward};}
 else p.stalled++;
 // A poor repair is weakened/replaced; a promising but insufficient repair is extrapolated.
 if(child.action.startsWith("meta:")){if(reward<0)a.preferred=clamp(a.preferred*.8,.5,1.5);else if(!passed)a.preferred=clamp(a.preferred*1.1,.5,1.5);}
 p.mode=p.stalled>=4?"switch":p.best?"exploit":"explore";p.revision++;
}
function rank(db,flags,action){const p=db[context(flags)],a=p?.actions[action.replace(/^meta:/,"")];if(!a)return p?.mode==="switch"?1:0;const mean=a.reward/(a.n+2),explore=.25*Math.sqrt(Math.log(2+(p?.revision??0))/(1+a.n));return mean+explore-(p.mode==="switch"&&a.n>=3&&a.wins===0?2:0);}
function interpolate(a,b,t){
 if(typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)){
  const v=a+(b-a)*t;
  // Stay inside the validated endpoints, preserve integer fields.
  return Number.isInteger(a)&&Number.isInteger(b)?Math.round(v):Math.round(v*1000)/1000;
 }
 if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length)return a.map((x,i)=>interpolate(x,b[i],t));
 if(a&&b&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)))return Object.fromEntries(Object.keys(a).map(k=>[k,interpolate(a[k],b[k],t)]));
 return copy(t<.5?a:b);
}
function variants(db,flags,parent,proposals){
 const p=db[context(flags)];if(!p||p.revision<2)return [];
 const ranked=proposals.slice().sort((a,b)=>rank(db,flags,b.action)-rank(db,flags,a.action));
 const result=[];for(const q of ranked.slice(0,p.mode==="switch"?2:1)){
  // Generate new repair strength from measured strategy performance, not a fixed list of candidates.
  const a=p.actions[q.action],factor=a?.preferred??(p.mode==="switch"?.5:.75),t=clamp(factor,.25,.9);
  if(q.action.startsWith("rebuild-")||q.action.includes("rhythm")||q.action==="alternate")continue;
  const design=interpolate(parent,q.design,t);
  if(JSON.stringify(design)===JSON.stringify(parent)||JSON.stringify(design)===JSON.stringify(q.design))continue;
  result.push({design,action:"meta:"+q.action,reason:"랩 정책 자동 개정 · "+p.mode+" · 강도 "+t,changes:[{field:"policy.repairStrength",to:t}],meta:true});
 }
 return result;
}
module.exports={context,update,rank,variants};
