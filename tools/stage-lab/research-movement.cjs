"use strict";
const fs=require("node:fs"),path=require("node:path"),{loadCore,root}=require("../stage-core.cjs");
const fields={
 speedFactor:{label:"기본 이동 속도 배율",min:.2,max:3,step:.05,value:1},
 acceleration:{label:"가속 px/s²",min:20,max:2400,step:10,value:320},
 deceleration:{label:"감속 px/s²",min:20,max:2400,step:10,value:450},
 turnRate:{label:"최대 회전 °/s",min:30,max:2160,step:15,value:720},
 stopDistance:{label:"근접 추격 정지 거리 px",min:4,max:40,step:1,value:14},
 separationGap:{label:"군집 목표 간격 px",min:12,max:60,step:1,value:27},
 separationStrength:{label:"분리 이동 한도 px/s",min:0,max:300,step:5,value:95},
 repathTicks:{label:"우회 경로 갱신 틱",min:1,max:60,step:1,value:9},
 pathMargin:{label:"장애물 우회 추가 여유 px",min:1,max:24,step:1,value:4},
 lookahead:{label:"경로 앞쪽 확인 거리 px",min:0,max:160,step:1,value:32},
 knockbackFactor:{label:"총탄 피격 밀림 배율",min:0,max:3,step:.05,value:1},
 recoveryTicks:{label:"피격 후 감속 시간 틱",min:0,max:120,step:1,value:0},
 recoverySpeed:{label:"피격 중 이동 속도 배율",min:0,max:1,step:.05,value:.5}
};
const types=["all","walker","runner","animal","clown"];
function validate(raw){if(!raw||typeof raw!=="object"||Array.isArray(raw)||!types.includes(raw.type)||Object.keys(raw).some(k=>k!=="type"&&!Object.hasOwn(fields,k)))throw Error("invalid movement profile");const p={type:raw.type};for(const [k,s] of Object.entries(fields)){const v=raw[k]??s.value;if(typeof v!=="number"||!Number.isFinite(v)||v<s.min||v>s.max||(["repathTicks","recoveryTicks"].includes(k)&&!Number.isInteger(v)))throw Error("invalid movement "+k);p[k]=v;}return p;}
function catalog(){return {types,fields,presets:{"균형":validate({type:"all"}),"무거운 추격":validate({type:"all",speedFactor:.8,acceleration:100,deceleration:220,turnRate:180,knockbackFactor:.4,recoveryTicks:18,recoverySpeed:.65}),"민첩한 추격":validate({type:"runner",speedFactor:1.15,acceleration:900,deceleration:1000,turnRate:1440,separationGap:32,lookahead:65}),"군집 간격 확대":validate({type:"all",separationGap:37,separationStrength:160,lookahead:48})}};}
const runtime="\n function labMoveProfile(g,e){const p=g.labMovement;return p&&!e.behavior?.screenPattern&&(!e.labFormation||e.labFormation.phase===\"released\")&&(p.type===\"all\"||p.type===e.type)?p:null;}\n function labMoveStat(g,e,k,v=1){const s=g.labMovementMetrics??={byType:{}};const t=s.byType[e.type]??={};t[k]=(t[k]??0)+v;}\n function labSteer(g,e,tx,ty,dt,r,p,atGoal){\n  const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy),desired=Math.atan2(dy,dx);\n  const stop=e.entryComplete&&atGoal?(e.type===\"clown\"?125:p.stopDistance):0;\n  const speedLimit=e.speed*p.speedFactor*(g.tick<(e.labRecoverUntil??0)?p.recoverySpeed:1);\n  const remaining=Math.max(0,d-stop),goal=Math.min(speedLimit,Math.sqrt(2*p.deceleration*remaining));\n  const old=e.labVelocity??0,rate=goal>old?p.acceleration:p.deceleration;\n  e.labVelocity=old+Math.max(-rate*dt,Math.min(rate*dt,goal-old));\n  const from=e.labHeading??desired;\n  e.labHeading=turnToward(from,desired,radians(p.turnRate)*dt);\n  labMoveStat(g,e,\"steeringTicks\");labMoveStat(g,e,\"speedSum\",e.labVelocity);labMoveStat(g,e,\"turnDegrees\",Math.abs(Math.atan2(Math.sin(e.labHeading-from),Math.cos(e.labHeading-from)))*180/Math.PI);\n  const m=Math.min(remaining,Math.max(0,e.labVelocity)*dt);\n  if(m<.0001)return;\n  const ox=e.x,oy=e.y,nx=ox+Math.cos(e.labHeading)*m,ny=oy+Math.sin(e.labHeading)*m;\n  if(wallHit(g,ox,oy,nx,ny,r)===Infinity&&!blocked(g,nx,ny,r)){e.x=nx;e.y=ny;}\n  else{labMoveStat(g,e,\"blockedAttempts\");e.navCheck=0; // Never tunnel; try a collision-free axis slide.\n   const choices=[[nx,oy],[ox,ny]].filter(([a,b])=>wallHit(g,ox,oy,a,b,r)===Infinity&&!blocked(g,a,b,r));\n   choices.sort((a,b)=>Math.hypot(a[0]-tx,a[1]-ty)-Math.hypot(b[0]-tx,b[1]-ty));\n   if(choices.length)[e.x,e.y]=choices[0];\n  }\n  const moved=Math.hypot(e.x-ox,e.y-oy);labMoveStat(g,e,\"travel\",moved);if(moved<m*.15)labMoveStat(g,e,\"lowMotionTicks\");\n }\n function labPair(g,u,v,baseGap,basePush,dt,kind){if([u,v].some(e=>e.labFormation&&e.labFormation.phase!==\"released\"))return null;const a=labMoveProfile(g,u),b=labMoveProfile(g,v);if(!a&&!b)return null;\n  const p=a??b,q=b??a,gap=(p.separationGap+q.separationGap)/2*(kind===\"soft\"?baseGap/27:1);\n  const dx=v.x-u.x,dy=v.y-u.y,d=Math.hypot(dx,dy);if(d>=gap)return {skip:true};\n  const strength=(p.separationStrength+q.separationStrength)/2;\n  const push=Math.min((gap-d)*.5,strength*dt)*(kind===\"soft\"?1:.5);\n  if(a)labMoveStat(g,u,\"separationPairs\");if(b)labMoveStat(g,v,\"separationPairs\");\n  return {skip:false,gap,push};\n }\n";
function instrument(html){
 const patch=(a,b)=>{const i=html.indexOf(a);if(i<0||html.indexOf(a,i+a.length)!==-1)throw Error("movement core anchor changed: "+a.slice(0,80));html=html.slice(0,i)+b+html.slice(i+a.length);};
 patch("  function moveEnemy(g,e,x,y,dt){",runtime+"\n  function moveEnemy(g,e,x,y,dt){");
 patch("const m=e.speed*dt,r=e.type===\"boss\"?24:12;","const p=labMoveProfile(g,e),m=e.speed*dt*(p?.speedFactor??1),r=e.type===\"boss\"?24:12;");
 patch("seen=new Set(),margin=r+4;","seen=new Set(),margin=r+(labMoveProfile(g,e)?.pathMargin??4);");
 patch("e.navCheck=g.tick+9+(e.bornTick%5);e.navRoute=enemyDetour(g,e,r,gx,gy);","e.navCheck=g.tick+(p?.repathTicks??9)+(p?0:e.bornTick%5);e.navRoute=enemyDetour(g,e,r,gx,gy);if(p)labMoveStat(g,e,\"repaths\");");
 patch("    const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy)||1,ox=e.x,oy=e.y,nx=e.x+dx/d*Math.min(m,d),ny=e.y+dy/d*Math.min(m,d);","    if(p){if(e.navRoute?.length){labMoveStat(g,e,\"detourTicks\");if(p.lookahead>0){for(const [ax,ay] of e.navRoute){if(Math.hypot(ax-e.x,ay-e.y)>p.lookahead||wallHit(g,e.x,e.y,ax,ay,r)!==Infinity)break;tx=ax;ty=ay;}}}labSteer(g,e,tx,ty,dt,r,p,tx===gx&&ty===gy);return;}\n    const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy)||1,ox=e.x,oy=e.y,nx=e.x+dx/d*Math.min(m,d),ny=e.y+dy/d*Math.min(m,d);");
 patch("if(!enemyMotion(g,e,dt)&&(dist>(ranged?125:14)||e.entryComplete!==true||e.x<12||e.x>402||e.y<12||e.y>668))","if(!enemyMotion(g,e,dt)&&(labMoveProfile(g,e)||dist>(ranged?125:14)||e.entryComplete!==true||e.x<12||e.x>402||e.y<12||e.y>668))");
 patch("if(d>=gap)continue;\n      if(d<.001)","const tune=labPair(g,u,v,gap,95,dt,\"soft\");if(tune?tune.skip:d>=gap)continue;\n      if(d<.001)");
 patch("const p=Math.min((gap-d)*.5,95*dt),sx=dx/d*p,sy=dy/d*p;","const p=tune?tune.push:Math.min((gap-d)*.5,95*dt),sx=dx/d*p,sy=dy/d*p;");
 patch("gap=a.type===\"tank\"||b.type===\"tank\"?24:17;if(d>=gap)continue;","gap=a.type===\"tank\"||b.type===\"tank\"?24:17;const tune=labPair(g,a,b,gap,66,dt,\"horde\");if(tune?tune.skip:d>=gap)continue;");
 patch("m=Math.min(1.1,(gap-d)*.18);moveBody","m=tune?tune.push:Math.min(1.1,(gap-d)*.18);moveBody");
 patch("kick=e.type===\"boss\"?2:e.type===\"tank\"?5:10;if(!e.behavior?.screenPattern)","kick=(e.type===\"boss\"?2:e.type===\"tank\"?5:10)*(labMoveProfile(g,e)?.knockbackFactor??1);const movement=labMoveProfile(g,e);if(movement){e.labRecoverUntil=g.tick+movement.recoveryTicks;labMoveStat(g,e,\"knockbackHits\");labMoveStat(g,e,\"requestedKnockback\",kick);}if(!e.behavior?.screenPattern)");
 return html;
}
let cached=null;
function engine(){if(!cached)cached=loadCore(instrument(fs.readFileSync(path.join(root,"index.html"),"utf8")));return cached;}
function hooks(p){return {start(g){g.labMovement=p;g.labMovementMetrics={byType:{}};},captureFrames:true,events:[]};}
module.exports={catalog,validate,instrument,engine,hooks};
