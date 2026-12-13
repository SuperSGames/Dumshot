"use strict";
const fs=require("node:fs"),path=require("node:path"),{loadCore,root}=require("../stage-core.cjs");
const modules={movement:require("./research-movement.cjs"),formation:require("./research-formation.cjs"),bossDesign:require("./research-boss.cjs"),barrage:require("./research-barrage.cjs"),objectDesign:require("./research-objects.cjs"),weaponDesign:require("./research-weapons.cjs"),feelDesign:require("./research-feel.cjs")};
function timelineFactory(){
 const copy=x=>JSON.parse(JSON.stringify(x)),fail=(v,m)=>{if(!v)throw Error(m)},num=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b,int=(x,a,b)=>Number.isInteger(x)&&num(x,a,b);
 const n=(label,min,max,step,value,integer=false)=>({label,min,max,step,value,integer}),en=(label,values,value)=>({label,values,value});
 const cueFields={tick:n("발사 틱",16,8100,1,180,true),windup:n("예고 틱",15,180,1,30,true),shape:en("발사 모양",["aimed","fan","radial","cross"],"fan"),aim:en("조준",["track","fixed"],"track"),angle:n("고정 각도",0,360,1,90),count:n("탄 수",1,12,1,3,true),spread:n("확산 각도",0,180,1,60),speed:n("탄속",40,450,1,100),radius:n("탄 반경",1,8,.5,4),life:n("수명 초",.25,5,.05,4),damage:n("피해 배율",.1,3,.05,.55)};
 function plan(d){return {duration:d.duration,maxTick:d.duration*60,spawns:d.spawns.map((e,i)=>({id:"s"+i,tick:e[0],type:e[1],x:e[2],y:e[3],motion:e[4]?.motion??"chase",attack:e[4]?.attack??"native"})),turrets:(d.turrets??[]).map((t,i)=>({id:"t"+i,source:t.id,kind:t.kind,startTick:t.startTick,endTick:t.endTick,col:t.col,row:t.row,fire:t.fire})),cueFields:copy(cueFields),objectPlan:require("./research-objects.cjs").plan(d)};}
 function prepare(def,raw,modules){
  fail(raw&&typeof raw==="object"&&!Array.isArray(raw)&&Object.keys(raw).every(k=>["spawns","turrets","cues","profiles","analysis"].includes(k)),"invalid timeline object");
  let d=copy(def);const sourcePlan=plan(def),limit=(d.duration+45)*60,ids=new Set(),edits=[],profiles=raw.profiles??{},compiled={},normalized={spawns:[],turrets:[],cues:[],profiles:{},analysis:require("./research-fun.cjs").validate(raw.analysis??{})};
  fail(profiles&&typeof profiles==="object"&&!Array.isArray(profiles)&&Object.keys(profiles).every(k=>["movement","formation","bossDesign","barrage","objectDesign","weaponDesign","feelDesign"].includes(k)),"invalid timeline profiles");
  for(const [i,e] of d.spawns.entries())e[5]="s"+i;
  for(const [i,t] of (d.turrets??[]).entries())t.labTimelineId="t"+i;
  const a=raw.spawns??[],b=raw.turrets??[],cs=raw.cues??[];
  fail(Array.isArray(a)&&a.length<=d.spawns.length&&Array.isArray(b)&&b.length<=(d.turrets??[]).length&&Array.isArray(cs)&&cs.length<=100,"timeline edits limit");
  for(const e of a){fail(e&&Object.keys(e).every(k=>["id","tick","x","y"].includes(k))&&/^s\d+$/.test(e.id)&&!ids.has(e.id),"invalid/duplicate spawn edit");const i=Number(e.id.slice(1)),s=d.spawns[i];fail(s&&s[5]===e.id,"unknown spawn");ids.add(e.id);const tick=e.tick??s[0],x=e.x??s[2],y=e.y??s[3];fail(int(tick,1,d.duration*60)&&num(x,-16,430)&&num(y,-16,696),"spawn edit bounds");
   if(["tank","boss"].includes(s[1]))fail(x===s[2]&&y===s[3],"boss spawn position uses existing core; edit its movement profile instead");
   else fail(x<0||x>414||y<0||y>=680,"ordinary enemies must enter from outside");
   normalized.spawns.push({id:e.id,tick,x,y});edits.push({id:e.id,kind:"spawn",before:[s[0],s[2],s[3]],after:[tick,x,y]});s[0]=tick;s[2]=x;s[3]=y;
  }
  for(const e of b){fail(e&&Object.keys(e).every(k=>["id","startTick","endTick"].includes(k))&&/^t\d+$/.test(e.id)&&!ids.has(e.id),"invalid/duplicate turret edit");const t=d.turrets[Number(e.id.slice(1))];fail(t&&t.labTimelineId===e.id,"unknown turret");ids.add(e.id);const startTick=e.startTick??t.startTick,endTick=e.endTick??t.endTick;fail(int(startTick,1,limit)&&int(endTick,startTick,limit),"turret time bounds");normalized.turrets.push({id:e.id,startTick,endTick});edits.push({id:e.id,kind:"turret",before:[t.startTick,t.endTick],after:[startTick,endTick]});t.startTick=startTick;t.endTick=endTick;}
  d.spawns.sort((a,b)=>a[0]-b[0]); // ID remains stable after sorting or formation retiming.
  if(profiles.movement!=null){compiled.movement=modules.movement.validate(profiles.movement);normalized.profiles.movement=compiled.movement;}
  for(const k of ["formation","bossDesign","barrage","objectDesign","weaponDesign","feelDesign"]){if(profiles[k]==null)continue;const exp=modules[k].prepare(d,profiles[k]);d=exp.definition;compiled[k]=exp;normalized.profiles[k]=exp.profile;}
  // Explicit attack ownership, never silently let one profile shadow another.
  for(const e of d.spawns)fail(!(e[4]?.labBossKey&&e[4]?.labBarrageKey),"same boss has both boss-design and barrage profiles; choose distinct emitters");
  fail(!compiled.objectDesign||compiled.objectDesign.profile.coopMode==="native"||!(d.turrets??[]).some(t=>t.labBarrageKey),"turret cooperation conflicts with barrage profile");
  const byId=new Map(d.spawns.map(e=>[e[5],e])),turrets=new Map((d.turrets??[]).map(t=>[t.labTimelineId,t]));
  let total=0;const seenCues=new Set();
  for(const [i,c] of cs.entries()){
   fail(c&&typeof c==="object"&&Object.keys(c).every(k=>k==="source"||Object.hasOwn(cueFields,k)),"invalid cue fields");const s=byId.get(c.source),t=turrets.get(c.source);
   fail(s&&["tank","boss"].includes(s[1])||t&&["aimed","fan","radial","cross","spiral","sweep","homing"].includes(t.fire),"cue source must be boss, tank or projectile turret");
   fail(!(s&&(s[4]?.labBossKey||s[4]?.labBarrageKey)||t?.labBarrageKey||t?.labCoopIndex!=null),"explicit cue conflicts with source attack profile");
   const q={id:"cue"+i,source:c.source};for(const [k,f] of Object.entries(cueFields)){const v=Object.hasOwn(c,k)?c[k]:f.value;fail(f.values?f.values.includes(v):num(v,f.min,f.max)&&(!f.integer||Number.isInteger(v)),"invalid cue "+k);q[k]=v;}
   const key=q.source+":"+q.tick;fail(!seenCues.has(key),"same source has duplicate fire tick");seenCues.add(key);
   fail(q.tick<=limit&&q.tick-q.windup>=(s?s[0]:t.startTick)&&(!t||q.tick<=t.endTick),"cue outside source schedule");
   total+=q.shape==="aimed"?1:q.shape==="cross"?4:q.count;fail(total<=600,"maximum 600 explicitly scheduled bullets");
   normalized.cues.push(Object.fromEntries(Object.entries(q).filter(([k])=>k!=="id")));
  }
  // Native boss finalization can defer scheduled tanks. Report actual birth, never pretend scheduled time was met.
  const planned=d.spawns.map(e=>({id:e[5],tick:e[0],type:e[1],x:e[2],y:e[3],profile:e[4]?.labBossKey?"boss":e[4]?.labBarrageKey?"barrage":e[4]?.group?.startsWith("labform-")?"formation":null}));
  for(const e of edits.filter(x=>x.kind==="spawn")){const p=byId.get(e.id);fail(p[0]===e.after[0]&&p[2]===e.after[1]&&p[3]===e.after[2],"formation overrides explicit spawn edit; use original formation timing/entry or remove overlapping edit");}
  return {definition:d,normalized,compiled,planned,turrets:(d.turrets??[]).map(t=>({id:t.labTimelineId,source:t.id,startTick:t.startTick,endTick:t.endTick})),edits,sourcePlan};
 }
 return {plan,prepare,cueFields};
}
const T=timelineFactory(),runtime="\n function labTSpawn(g,e){const m=g.labTimelineMetrics;if(!m)return;m.actualSpawns.push({id:e.labTimelineId??null,uid:e.uid,tick:e.bornTick,type:e.type});}\n function labTControlled(g,s){return !!g.labTimeline?.controlled.includes(s.labTimelineId);}\n function labTFind(g,id){const t=g.turrets.find(s=>s.labTimelineId===id&&s.hp>0);if(t){const q=turretCenter(g,t);return g.tick>=t.startTick&&g.tick<=t.endTick&&q.y>=TILE/2&&q.y<=680-TILE/2?{s:t,q,turret:true}:null;}const s=g.enemies.find(s=>s.labTimelineId===id&&s.hp>0);return s&&s.x>=12&&s.x<=402&&s.y>=12&&s.y<=668?{s,q:s,turret:false}:null;}\n function labTCues(g){\n  if(!g.labTimeline)return;const m=g.labTimelineMetrics;\n  for(const c of g.labTimeline.cues){\n   const r=m.cues[c.id];if(r.status===\"fired\"||r.status===\"cancelled\")continue;\n   if(g.tick===c.tick-c.windup){const hit=labTFind(g,c.source);if(!hit){r.status=\"cancelled\";r.reason=\"source absent or inactive at warning\";continue;}const {s,q}=hit;r.angle=c.aim===\"track\"?Math.atan2(g.y-q.y,g.x-q.x):radians(c.angle);r.warningTick=g.tick;r.status=\"warned\";r.sourceUid=s.uid??s.id;if(g.trace)g.trace.push({event:\"warning\",tick:g.tick,source:s.uid??s.id,x:q.x,y:q.y,angle:r.angle*180/Math.PI,fireTick:c.tick});}\n   if(g.tick===c.tick&&r.status===\"warned\"){const hit=labTFind(g,c.source);if(!hit){r.status=\"cancelled\";r.reason=\"source absent or inactive at fire\";continue;}const {s,q,turret}=hit,count=c.shape===\"aimed\"?1:c.shape===\"cross\"?4:c.count;let fired=0;\n    for(let i=0;i<count;i++){const a=r.angle+(c.shape===\"radial\"||c.shape===\"cross\"?i*2*Math.PI/count:count===1?0:(i/(count-1)-.5)*radians(c.spread)),dx=Math.cos(a),dy=Math.sin(a),rad=c.radius,dist=turret?(TILE/2+rad+.2)/Math.max(Math.abs(dx),Math.abs(dy)):24+rad+.2,x=q.x+dx*dist,y=q.y+dy*dist;\n     if((turret?wallHit(g,x,y,x,y,rad):wallHit(g,q.x,q.y,x,y,rad))!==Infinity){r.blocked++;continue;}\n     launchHostile(g,{x,y,vx:dx*c.speed,vy:dy*c.speed,radius:rad,life:c.life,damage:s.damage*c.damage,source:s.uid??s.id,poison:turret&&s.kind===\"toxic_turret\"?Math.max(1,Math.round(s.damage*.25)):0});fired++;\n    }\n    r.status=\"fired\";r.actualTick=g.tick;r.launched=fired;\n   }\n  }\n }\n";
function instrument(html){
 const patch=(a,b)=>{const i=html.indexOf(a);if(i<0||html.indexOf(a,i+a.length)!==-1)throw Error("timeline core anchor changed: "+a);html=html.slice(0,i)+b+html.slice(i+a.length);};
 // All profiles coexist in one core. Explicit cue ownership is checked before native or profile attacks.
 for(const k of ["movement","formation","bossDesign","barrage","objectDesign","weaponDesign","feelDesign"])html=modules[k].instrument(html);
 const attack="  function enemyAttack(g,e){";
 patch(attack,runtime+"\n"+attack+"if(labTControlled(g,e))return true;");
 const turret="function updateTurrets(g,dt){for(const t of g.turrets){const q=turretCenter(g,t);";
 patch(turret,turret+"if(labTControlled(g,t))continue;");
 patch("g.enemies.push({type,x,y,hp,maxHp:hp,speed:e.speed,","g.enemies.push({labTimelineId:fixed?.[5]??null,type,x,y,hp,maxHp:hp,speed:e.speed,");
 patch("formationY:leader?y-leader.y:0});}","formationY:leader?y-leader.y:0});labTSpawn(g,g.enemies.at(-1));}");
 patch("    for(const b of g.hostile)moveHostile(g,b,dt,oldPlayer);","    labTCues(g);for(const b of g.hostile)moveHostile(g,b,dt,oldPlayer);");
 patch("const C=(function makeCore(){","const C=(function makeCore(){\n const Math=("+require("./deterministic-math.cjs").deterministicMath.toString()+")(globalThis.Math);");
 // Non-invasive trace only: measure exact source, damage, position and collision obstruction.
 const diagnostic=String.raw`
 function labDamage(g,amount,kind,actor){
  if(g.trace){const e=actor?.uid?actor:g.enemies.find(x=>x.uid===actor?.source),t=actor?.kind?actor:g.turrets.find(x=>x.id===actor?.source);
   const category=kind==="contact"?(e?.labFormation?.phase&&e.labFormation.phase!=="released"?"formation-contact":e?.type==="tank"||e?.type==="boss"?"large-contact":"contact-"+(e?.type??"unknown")):kind==="projectile"?(t?"turret-projectile":e?.labFormation?"formation-projectile":e?.type==="tank"||e?.type==="boss"?"large-projectile":actor?.source==="clown"?"clown-projectile":"projectile-"+(e?.type??"unknown")):kind;
   g.trace.push({event:"lab-damage",tick:g.tick,category,amount:Math.min(g.hp,amount),actor:e?.uid??t?.id??actor?.source??null,enemyType:e?.type??null,group:e?.behavior?.group??null,phase:e?.labFormation?.phase??null,x:g.x,y:g.y,sourceX:e?.x??actor?.x??null,sourceY:e?.y??actor?.y??null});
  }g.hp-=amount;
 }
 function labMoveBlock(g,tx,ty){if(!g.trace)return;const dx=tx-g.x,dy=ty-g.y,d=Math.hypot(dx,dy);if(d<2)return;const m=Math.min(4,d),x=g.x+dx/d*m,y=g.y+dy/d*m;
  const hits=g.obstacles.filter(o=>maskPoint(g,o,x,y,12));if(hits.length)g.trace.push({event:"lab-move-block",tick:g.tick,x:g.x,y:g.y,tx,ty,obstacles:hits.map(o=>({col:o.col,row:o.row,kind:o.kind}))});
 }
`;
 patch("  function enemyAttack(g,e){",diagnostic+"\n  function enemyAttack(g,e){");
 const contact='g.hp-=(g.definition?.design?.balance==="horde-v1"?Math.max(2,e.damage*.3):e.damage)*st.armor;';
 if(html.split(contact).length!==3)throw Error("contact damage anchors changed");
 html=html.split(contact).join('labDamage(g,(g.definition?.design?.balance==="horde-v1"?Math.max(2,e.damage*.3):e.damage)*st.armor,"contact",e);');
 patch('g.hp-=b.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor;','labDamage(g,b.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor,"projectile",b);');
 patch('g.hp-=t.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor;','labDamage(g,t.damage*(g.definition?.design?.balance==="horde-v1"?3:1)*g.stats.armor,"turret-zone",t);');
 patch('g.hp-=z.damage*t*st.armor;','labDamage(g,z.damage*t*st.armor,"poison",z);');
 patch('movePlayerDirect(g,g.targetX,g.targetY);','movePlayerDirect(g,g.targetX,g.targetY);labMoveBlock(g,g.targetX,g.targetY);');
 return html;
}
let cached=null;function engine(){if(!cached)cached=loadCore(instrument(fs.readFileSync(path.join(root,"index.html"),"utf8")));return cached;}
function hooks(exp){
 const hs=Object.entries(exp.compiled).map(([k,v])=>modules[k].hooks(v));
 return {captureFrames:true,events:[],prepareState(s){for(const h of hs)if(h.prepareState)s=h.prepareState(s);return s;},start(g){for(const h of hs)h.start?.(g);const cues=exp.normalized.cues.map((c,i)=>({...c,id:"cue"+i}));g.labTimeline={cues,controlled:[...new Set(cues.map(c=>c.source))]};g.labTimelineMetrics={planned:exp.planned,turrets:exp.turrets,edits:exp.edits,actualSpawns:[],cues:Object.fromEntries(cues.map(c=>[c.id,{source:c.source,tick:c.tick,status:"pending",warningTick:null,actualTick:null,launched:0,blocked:0}])),profileNames:Object.keys(exp.compiled),attacks:[]};},before(g){for(const h of hs)h.before?.(g);},after(g){for(const h of hs)h.after?.(g);},finish(g){for(const h of hs)h.finish?.(g);const m=g.labTimelineMetrics;for(const c of Object.values(m.cues))if(c.status==="pending"||c.status==="warned"){c.status="not-reached";c.reason="battle ended before firing";}m.attacks=(g.trace??[]).filter(e=>["warning","dash-warning","launch","zone"].includes(e.event)).map(e=>({event:e.event,tick:e.tick,source:e.source,fireTick:e.fireTick??null,id:e.id??null}));}};
}
module.exports={plan:T.plan,prepare:(d,r)=>T.prepare(d,r,modules),cueFields:T.cueFields,instrument,engine,hooks};
