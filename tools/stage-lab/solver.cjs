"use strict";
const {loadCore}=require("../stage-core.cjs");
const {simulate}=require("./route-probability.cjs");
function solverFactory(C,simulate){
 const cp=x=>JSON.parse(JSON.stringify(x)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function solve(id,definition,state,options={}){
  const width=options.width??12,step=options.step??30,budget=options.budget??18000;
  if(![8,12,20,32].includes(width)||![15,20,30,45,60].includes(step)||!Number.isInteger(budget)||budget<1000||budget>60000)throw Error("invalid search bounds");
  // Never read the authored route. Physics and scheduled enemies are the only oracle.
  const def={...definition,route:[[0,207,460]]},start=C.verificationStart(cp(state),id,def);start.labNoFX=true;
  const maxTick=Math.round((def.duration+45)*60),root={g:start,parent:null,input:null,minHp:start.hp,move:0,score:0};
  let beam=[root],expanded=0,ticks=0,depth=0,best=root,won=null,reason="EXHAUSTED",dead=0,overlapRejected=0,peakBeam=1;
  const history=[];
  function goals(g){
   if(g.tick===0)return [[207,460]];const out=[],keys=new Set(),add=(x,y)=>{x=Math.round(clamp(x,12,402));y=Math.round(clamp(y,12,668));const k=x+","+y;if(!keys.has(k)){keys.add(k);out.push([x,y]);}};
   const dist=g.stats.speed*step/60*1.3;
   add(g.x,g.y);add(g.targetX,g.targetY);
   for(let j=0;j<8;j++){const a=j*Math.PI/4;add(g.x+Math.cos(a)*dist,g.y+Math.sin(a)*dist);}
   const upcoming=def.spawns.slice(g.spawnIndex,g.spawnIndex+8).filter(z=>z[0]-g.tick<=180);
   const rear=g.enemies.filter(e=>e.y>=590).sort((a,b)=>b.y-a.y);
   for(const e of rear.slice(0,2))add(e.x,clamp(e.y-55,400,650));
   for(const e of upcoming.filter(z=>z[3]>=590).slice(0,2))add(e[2],clamp(e[3]-65,400,650));
   const next=upcoming[0];if(next)add(next[2],next[3]>=590?610:clamp(next[3]+110,130,500));
   for(const x of [60,207,354])add(x,610);
   if(g.enemies.length===0&&upcoming.length===0)add(207,420);
   for(const b of g.hostile.slice().sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y)).slice(0,2)){const m=Math.hypot(b.vx,b.vy)||1;if(Math.hypot(b.x-g.x,b.y-g.y)<180){add(g.x-b.vy/m*dist,g.y+b.vx/m*dist);add(g.x+b.vy/m*dist,g.y-b.vx/m*dist);}}
   return out;
  }
  function score(n){
   const g=n.g,remaining=g.enemies.reduce((a,e)=>a+Math.max(0,e.hp)/e.maxHp,0);
   let urgency=0,near=0;
   for(const e of g.enemies){const distance=Math.hypot(e.x-g.x,e.y-g.y);if(e.y>560){urgency+=Math.max(0,e.y-560)/200*(1+distance/130)*(e.hp/e.maxHp);}near+=Math.max(0,65-distance)/65;}
   const rear=def.spawns.slice(g.spawnIndex,g.spawnIndex+8).find(e=>e[3]>=590&&e[0]-g.tick<=160);
   const next=rear??def.spawns[g.spawnIndex];let prep=0;
   if(next&&next[0]-g.tick<=160){const y=next[3]>=590?610:clamp(next[3]+160,130,510);prep=Math.hypot(next[2]-g.x,y-g.y)/100*(1-Math.max(0,next[0]-g.tick)/180);}
   const danger=g.hostile.reduce((v,b)=>Math.max(v,Math.max(0,55-Math.hypot(b.x-g.x,b.y-g.y))/55),0);
   const clearance=Number.isFinite(g.threats.minClearance)?Math.min(40,g.threats.minClearance):40;
   const mode=options.strategy??"balanced",survival=mode==="survival"?3:1,attack=mode==="intercept"?1.6:1;
   return attack*(g.kills*110-remaining*45-urgency*23-prep*22)-survival*((g.maxHp-g.hp)*2.5+(g.maxHp-n.minHp)*1.0+(g.threats.hit+(g.threats.zoneHits||0))*12+near*5+danger*8)+(clearance*.12)-n.move*.0005;
  }
  function rank(a,b){return b.score-a.score||b.g.hp-a.g.hp||b.g.kills-a.g.kills;}
  function advance(n,target){
   const g=C.forkBattle(n.g);g.targetX=target[0];g.targetY=target[1];let hp=n.minHp,move=n.move,valid=true;
   for(let j=0;j<(n.g.tick===0?1:step)&&!g.result&&g.tick<maxTick;j++){const x=g.x,y=g.y;C.step(g,C.TICK);ticks++;move+=Math.hypot(g.x-x,g.y-y);hp=Math.min(hp,g.hp);if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12))){valid=false;break;}}
   const q={g,parent:n,input:[n.g.tick,...target],minHp:hp,move};q.score=score(q);return {q,valid};
  }
  while(beam.length&&expanded<budget&&beam[0].g.tick<maxTick&&!won){
   depth++;const pool=[];
   for(const n of beam){for(const target of goals(n.g)){if(expanded>=budget)break;expanded++;const {q,valid}=advance(n,target);if(!valid){overlapRejected++;continue;}
    if(q.g.tick>best.g.tick||q.g.tick===best.g.tick&&rank(q,best)<0)best=q;
    if(q.g.result==="won"&&(def.bossEncounter?q.g.bossKilled:!q.g.escaped&&q.g.spawnIndex===def.spawns.length&&q.g.enemies.length===0)){if(!won||rank(q,won)<0)won=q;continue;}
    if(q.g.result||(!def.survival&&!def.bossEncounter&&q.g.escaped)){dead++;continue;}pool.push(q);
   }if(expanded>=budget)break;}
   if(won){reason="FOUND";break;}
   pool.sort(rank);const groups=new Map(),selected=[];
   for(const n of pool){const g=n.g,k=[Math.floor(g.x/45),Math.floor(g.y/45),g.kills,Math.floor(g.hp/15)].join(":");if((groups.get(k)||0)>=2)continue;groups.set(k,(groups.get(k)||0)+1);selected.push(n);if(selected.length>=width)break;}
   beam=selected;peakBeam=Math.max(peakBeam,beam.length);if(depth%10===0)history.push({tick:beam[0]?.g.tick??best.g.tick,alive:beam.length,bestKills:best.g.kills,expanded});
  }
  if(!won)reason=expanded>=budget?"BUDGET_EXHAUSTED":beam.length?"TIME_LIMIT":"SEARCH_FRONTIER_EMPTY";
  const n=won??best,raw=[];for(let q=n;q?.input;q=q.parent)raw.push(q.input);raw.reverse();
  const route=[];for(const q of raw){if(!route.length||q[1]!==route.at(-1)[1]||q[2]!==route.at(-1)[2])route.push(q);}
  if(!route.length)route.push([0,207,460]);
  const proof=simulate(C,id,def,route,state),expected={result:n.g.result??"timeout",kills:n.g.kills,hp:n.g.hp,tick:n.g.tick};
  const matched=!!won&&proof.won&&proof.kills===n.g.kills&&Math.abs(proof.hp-n.g.hp)<1e-8&&proof.ticks===n.g.tick&&proof.threats.hit===n.g.threats.hit&&(proof.threats.zoneHits??0)===(n.g.threats.zoneHits??0);
  return {status:matched?"VERIFIED_CLEAR":won?"REPLAY_MISMATCH":reason,route,verified:matched,proof:won?proof:null,expected,expanded,simulatedTicks:ticks,depth,dead,overlapRejected,peakBeam,bestTick:n.g.tick,history,options:{width,step,budget,strategy:options.strategy??"balanced"},scope:"bounded beam search, exact forked combat including RNG, full spawn schedule, no authored route; independent full replay; failure is not impossibility or human difficulty proof"};
 }
 function portfolio(id,def,state,options={}){
 const level=options.level??"deep";if(!["quick","deep"].includes(level))throw Error("invalid solver level");
 const plans=level==="quick"?[{width:12,step:30,budget:18000,strategy:"balanced"}]:[{width:12,step:30,budget:24000,strategy:"balanced"},{width:20,step:20,budget:48000,strategy:"survival"},{width:20,step:30,budget:36000,strategy:"intercept"}];
 const reports=[];for(const p of plans)reports.push(solve(id,def,state,p));
 const hits=q=>q.threats.hit+(q.threats.zoneHits??0),cmp=(a,b)=>hits(a)-hits(b)||b.minHpPercent-a.minHpPercent||(b.threats.minClearance??1000)-(a.threats.minClearance??1000)||a.ticks-b.ticks||a.movement-b.movement;
 const valid=reports.filter(q=>q.verified).sort((a,b)=>cmp(a.proof,b.proof));let best=valid[0]??null,refinements=0,accepted=0;
 if(best&&level==="deep"){let route=cp(best.route),proof=best.proof;const limit=120;
 for(let i=1;i<route.length&&refinements<limit;i++){const original=route[i].slice();for(const [dt,dx,dy] of [[0,-12,0],[0,12,0],[0,0,-12],[0,0,12],[-5,0,0],[5,0,0]]){if(refinements>=limit)break;const r=cp(route),t=original[0]+dt;if(t<=r[i-1][0]||i+1<r.length&&t>=r[i+1][0]||t>=proof.ticks)continue;r[i]=[t,clamp(original[1]+dx,12,402),clamp(original[2]+dy,12,668)];const q=simulate(C,id,def,r,state);refinements++;if(q.won&&cmp(q,proof)<0){route=r;proof=q;accepted++;}}}
 best={...best,route,proof,refined:true};
 }
 return {status:best?"VERIFIED_CLEAR":"NO_CLEAR_FOUND",verified:!!best,best,attempts:reports.map(q=>({status:q.status,options:q.options,expanded:q.expanded,simulatedTicks:q.simulatedTicks,expected:q.expected,proof:q.proof})),expanded:reports.reduce((n,q)=>n+q.expanded,0),simulatedTicks:reports.reduce((n,q)=>n+q.simulatedTicks,0),refinements,accepted,scope:"Independent multi-strategy bounded search with full schedule and exact combat branches. No authored route supplied. Verified replay is existence evidence; no clear found is not impossibility; not a human superiority measurement."};
 }
 return {solve,portfolio};
}
module.exports=solverFactory(loadCore(),simulate);
