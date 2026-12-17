'use strict';
const copy=structuredClone,num=Number.isFinite;
const cues=t=>t==='warning'||t==='arcade-warning';
const shots=t=>t==='launch'||t==='zone';
const live=(e)=>e.event==='zone'?num(e.x)&&num(e.y)&&num(e.range)&&e.range>0:
 num(e.x)&&num(e.y)&&num(e.angle)&&num(e.speed)&&e.speed>0&&num(e.radius)&&e.radius>0;
const upper=(s,h)=>Math.max(1,Math.min(h,s));
const cloneSet=(d,k,v)=>({...copy(d),[k]:v});
function traceCues(events,until) {
 const launches=new Map(),removed=new Map(),pending=[];
 for(const e of events){
  if(shots(e.event)){const k=e.tick+'|'+e.source;const arr=launches.get(k)??[];arr.push(e);launches.set(k,arr);}
  else if(e.event==='attack-source-removed')removed.set(e.source,e.tick);
  else if(cues(e.event)&&e.source&&num(e.fireTick)&&num(e.tick)&&e.fireTick>e.tick)pending.push(e);
 }
 return pending.map(e=>{
  const fired=(launches.get(e.fireTick+'|'+e.source)??[]).some(live);
  const destroyed=removed.get(e.source);
  return {source:e.source,tick:e.tick,fireTick:e.fireTick,status:fired?'fired':destroyed!=null&&destroyed<=e.fireTick?'cancelled':e.fireTick>until?'incomplete':'silent'};
 });
}
function inspect(def,replays=[]) {
 const findings=[];
 const b=def.design?.arcadeBoss;
 if(b?.style==='split-lock'&&b.heavyFraction>0&&(!num(b.heavyRadius)||b.heavyRadius<=0)){
  findings.push({id:'INVALID_HEAVY_RADIUS',field:'design.arcadeBoss.heavyRadius'});
 }
 const tallies=new Map();
 for(const r of replays)for(const e of traceCues(r.trace,r.until)){
  if(!(def.turrets??[]).some(t=>t.id===e.source))continue;
  const record=tallies.get(e.source)??{fired:0,silent:0,cancelled:0,incomplete:0};
  record[e.status]++;tallies.set(e.source,record);
 }
 for(const [source,o] of tallies)
  if(o.silent>0&&!o.fired)findings.push({id:'SILENT_TURRET_WARNING',source,...o});
 return findings;
}
function propose(def,findings,{gridCols=5,tile=82.8,maxVariants=18}={}) {
 const out=[];
 for(const f of findings){
  if(f.id==='INVALID_HEAVY_RADIUS')for(const radius of [8,7,9]){
   out.push({id:f.id+':'+radius,finding:f,definition:cloneSet(def,'design',{...copy(def.design),arcadeBoss:{...copy(def.design.arcadeBoss),heavyRadius:radius}})});
  }
  if(f.id==='SILENT_TURRET_WARNING'){
   const t=def.turrets.find(q=>q.id===f.source);if(!t)continue;
   const blocked=(col,row)=>[...def.obstacles].some(([c,r,w,h])=>col>=c&&col<c+w&&row>=r&&row<r+h)&&!(col===t.col&&row===t.row);
   const point=(col,row)=>def.turrets.some(q=>q.id!==t.id&&q.col===col&&q.row===row);
   for(const [x,y] of [[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const col=t.col+x,row=t.row+y;
    if(col<0||col>=gridCols||row>-1||row<Math.min(...def.obstacles.map(o=>o[1]))-Math.ceil(tile/82.8)||blocked(col,row)||point(col,row))continue;
    const q=copy(def);q.turrets=q.turrets.map(k=>k.id===t.id?{...k,col,row}:k);
    q.obstacles=q.obstacles.map(o=>o[0]===t.col&&o[1]===t.row&&o[4]==='turret_base'?[col,row,...o.slice(2)]:o);
    out.push({id:f.id+':'+t.id+':'+x+','+y,finding:f,definition:q});
   }
  }
 }
 // Static broken geometry must be repaired before a trace change can qualify.
 const hasStatic=findings.some(f=>f.id==='INVALID_HEAVY_RADIUS');
 if(hasStatic){
  const staticFixes=out.filter(r=>r.finding.id==='INVALID_HEAVY_RADIUS'),dynamic=out.filter(r=>r.finding.id!=='INVALID_HEAVY_RADIUS');
  const both=dynamic.flatMap(r=>staticFixes.map(s=>({id:s.id+'+'+r.id,finding:r.finding,also:s.finding,
    definition:{...r.definition,design:s.definition.design}})));
  return [...staticFixes,...both].slice(0,maxVariants);
 }
 return out.slice(0,maxVariants);
}
function verify(base,proposal,proof,baselines,{minHpRatio=.12}={}) {
 const must=['save','pistol-skills'];
 if(!proof?.rows||!must.every(key=>proof.rows.some(r=>r.policy===key)))return {pass:false,reason:'MISSING_REAL_LOADOUT'};
 if(proof.rows.some(r=>r.answer?.result!=='won'||r.idle?.result!=='lost'||r.answer.hp/r.answer.max<minHpRatio))return {pass:false,reason:'REACHABILITY_OR_MARGIN'};
 const turns=proof.rows.flatMap(r=>r.answer?.trace??[]);
 const traces=proof.rows.map(r=>({trace:r.answer?.trace??[],until:r.answer?.tick??0}));
 const after=inspect(proposal.definition,traces);
 if(after.some(f=>f.id==='INVALID_HEAVY_RADIUS'||f.id===proposal.finding.id&&f.source===proposal.finding.source))return {pass:false,reason:'UNREPAIRED'};
 const missing=turns.filter(e=>e.event==='attack-emission'&&e.heavy===true&&(!num(e.radius)||e.radius<=0));
 if(missing.length)return {pass:false,reason:'INVALID_OBSERVED_PROJECTILE'};
 if(proposal.also&&!turns.some(e=>e.event==='attack-emission'&&e.heavy===true&&num(e.radius)&&e.radius>0))
  return {pass:false,reason:'NO_OBSERVED_SECOND_REPAIR'};
 const actual=proposal.finding.source
  ?turns.filter(e=>shots(e.event)&&e.source===proposal.finding.source&&live(e)).length
  :turns.filter(e=>e.event==='attack-emission'&&e.heavy===true&&num(e.radius)&&e.radius>0&&num(e.speed)&&e.speed>0).length;
 if(!actual)return {pass:false,reason:'NO_OBSERVED_ATTACK'};
 const lost=proof.rows.filter((r,i)=>r.answer.minHp<(baselines[i]?.answer?.minHp??r.answer.minHp)-2).length;
 // Localized repairs, calibrated on genuine stock and shop paths, are preferred.
 const radius=proposal.definition.design?.arcadeBoss?.heavyRadius??0;
 return {pass:true,score:[lost,actual,-Math.abs(radius-8)],measuredAttacks:actual};
}
function choose(reports) {
 return reports.filter(r=>r.gate.pass).sort((a,b)=>{
  for(let i=0;i<a.gate.score.length;i++)if(a.gate.score[i]!==b.gate.score[i])return b.gate.score[i]-a.gate.score[i];
  return a.proposal.id.localeCompare(b.proposal.id);
 })[0]??null;
}
module.exports={traceCues,inspect,propose,verify,choose};
