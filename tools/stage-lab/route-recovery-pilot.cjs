"use strict";
// A bounded extra recovery lane, invoked independently of the legacy three
// candidate slots. Proposals never represent passes: pilot-cohort-recheck
// runs the current production verifier and cohort diversity merge.
const fs=require("node:fs"),path=require("node:path"),{tracker}=require("./route-probability.cjs"),Q=require("./candidate-policy.cjs");
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function kindFor(stage){
 const {base,cause,idleFailure}=Q.plan(stage);
 if(!base||idleFailure||/IDLE|SIMPLE_ROUTE/.test(cause)||!(base.route?.length>1))return null;
 if(base.packBurst===true&&/ALL_KILLS_PLAYTEST_FAILED|PLAYTEST_HP_MARGIN|SPARSE_MULTI_KILLS/.test(cause))return "pack-aware";
 if(!base.packBurst&&/INPUT_SENSITIVE|PLAYTEST_HP_MARGIN/.test(cause))return "cluster-dodge";
 return null;
}
function drive(C,id,def,state,kind,profile={}){
 return require("../combat-slice.cjs").replay(["growth-visible-drive-v1",id,def,state,kind,profile],()=>driveFrames(C,id,def,state,kind,profile));
}
function* driveFrames(C,id,def,state,kind,profile={}){
 const pack=kind==="pack-aware",clear=C.visibleSegment??((g,x,y,nx,ny,r)=>C.wallHit(g,x,y,nx,ny,r)===Infinity);
 const short=state.hands.filter(h=>h.equipped==="shotgun").length,desired=profile.desired??((short===2?105:short===1?150:215)+25);
 const period=Math.max(60,Math.ceil((def.duration+25)*60/39/15)*15);
 const g=C.verificationStart(structuredClone(state),id,def),route=[[0,207,460]],metrics=tracker(C,def,g);g.labNoFX=true;
 let groups=0,bursts=0;
 while(!g.result&&g.tick<(def.duration+45)*60){
  if(g.tick>0&&g.tick%period===0){
   const live=g.enemies.filter(e=>e.hp>0&&e.x>=0&&e.x<=414&&e.y>=0&&e.y<=680);
   const targets=live.slice().sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y)).slice(0,8);
   const entered=e=>e.entered||e.behavior?.screenPattern||(g.tick-e.bornTick>=30&&e.x>=18&&e.x<=396&&e.y>=44&&e.y<=671);
   const clusters=new Map(targets.map(e=>[e,live.filter(z=>z!==e&&z.type!=="boss"&&z.type!=="tank"&&!z.behavior?.screenPattern&&entered(z)&&Math.hypot(z.x-e.x,z.y-e.y)<=112&&clear(g,e.x,e.y,z.x,z.y,0)).length]));
   const missing=Math.max(0,120-(g.burstCharge??0)),positions=[];
   for(const x of [48,105,165,207,249,309,366])for(const y of [100,185,270,355,440,525,610])positions.push([x,y]);
   positions.push([clamp(Math.round(g.x),12,402),clamp(Math.round(g.y),12,668)]);
   let best=null;
   for(const [x,y] of positions){
    if(C.blocked(g,x,y,18)||!clear(g,g.x,g.y,x,y,12))continue;
    let score=-Math.hypot(x-g.x,y-g.y)*(profile.move??(pack ? .07 : .08)),bestShot=-180;
    const reachable=Math.min(Math.max(0,g.y-y),period*C.TICK*(g.stats?.speed??180));
    if(targets.length&&def.design?.packBurst)score+=(profile.charge??(pack ? .2 : .1))*Math.min(missing,reachable*2);
    for(const e of targets){
     const dist=Math.hypot(e.x-x,e.y-y),v=90-Math.abs(dist-desired)*.45+(e.behavior?.screenPattern?12:0)+(missing<=reachable*2&&entered(e)?(profile.group??4)*Math.min(4,clusters.get(e)):0);
     if(v>bestShot&&clear(g,x,y-7,e.x,e.y-7,0))bestShot=v;
     score-=Math.max(0,(profile.near??(pack?88:100))-dist)*2.8;
    }
    if(targets.length)score+=bestShot;else score-=Math.abs(y-400)*.09;
    for(const z of g.hostile){
     const vx=z.vx,vy=z.vy,len=vx*vx+vy*vy,t=clamp(((x-z.x)*vx+(y-z.y)*vy)/Math.max(1,len),0,.75);
     score-=Math.max(0,55-Math.hypot(x-z.x-vx*t,y-z.y-vy*t))*(profile.avoid??(pack?4:6));
    }
    if(!best||score>best.score)best={x,y,score};
   }
   if(best){const prev=route.at(-1);if((prev[1]!==best.x||prev[2]!==best.y)&&route.length<40)route.push([g.tick,best.x,best.y]);}
  }
  const target=route.at(-1);g.targetX=target[1];g.targetY=target[2];const k=g.kills,c=g.burstCharge;metrics.step();
  if(g.kills-k>=2)groups++;if(c>=120&&g.burstCharge<120)bursts++;
  if(g.tick%60===0)yield;
 }
 return {route,proof:metrics.result(),groups,bursts};
}
function propose(L,C,E,stage){
 const kind=kindFor(stage),{base}=Q.plan(stage);
 if(!kind)return {kind:null,reason:"not a measured route failure"};
 if(!L.previewIdle(base).passed)return {kind,reason:"idle preview failed; route cannot repair it"};
 const def=L.compile(base).definition,state=E.resolve(base.id,base.progression??{}).state,r=drive(C,base.id,def,state,kind);
 if(!r.proof.won||r.proof.minHpPercent<25||r.route.length<2||r.route.length>40)return {kind,reason:"drive failed",proof:r.proof};
 const draft=structuredClone(base);draft.route=r.route;draft.routeStyle="custom";draft.revision=(draft.revision??1)+1;
 draft.answerPlan={version:1,method:"route-first",actions:draft.route.slice(1).map(([tick,x,y])=>({tick,x,y,intent:"visible-state tactical reposition"}))};
 const observed={},margin=L.previewMargin(draft,true,observed);
 if(margin<25)return {kind,margin,reason:"route preview failed",flags:observed.flags};
 return {kind,draft,margin,proof:r.proof,groups:r.groups,bursts:r.bursts};
}
async function run(checkpoint,directory,workers=3){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),gate=require("./lab-repair-gate.cjs");
 const b=JSON.parse(fs.readFileSync(checkpoint,"utf8")),files=[];
 fs.mkdirSync(directory,{recursive:true});
 for(const stage of b.stages.filter(s=>!s.local?.passed&&!gate.blocked(s)&&kindFor(s))){
  const start=performance.now(),row=propose(L,C,E,stage);
  console.log(JSON.stringify({id:stage.displayId,kind:row.kind,margin:row.margin,reason:row.reason,elapsedMs:Math.round(performance.now()-start),candidate:!!row.draft}));
  if(row.draft){const f=path.join(directory,"pilot-"+stage.displayId+".json");fs.writeFileSync(f,JSON.stringify(row.draft,null,2)+"\n");files.push(f);}
 }
 if(files.length)return require("./pilot-cohort-recheck.cjs").run({checkpoint,directory:path.join(directory,"cohort"),files,workers});
 return {noEligiblePassingPreview:true};
}
module.exports={kindFor,drive,propose,run};
if(require.main===module){
 const [checkpoint,directory,workers="3"]=process.argv.slice(2);
 if(!checkpoint||!directory)throw Error("usage: node route-recovery-pilot.cjs checkpoint scratch-dir [workers]");
 run(checkpoint,directory,Number(workers)).catch(e=>{console.error(e.stack);process.exitCode=1;});
}
