"use strict";
const growthTier=require("./regional-growth.cjs").growthTier;
const band=r=>{if(!Number.isInteger(r)||r<1||r>100)throw Error("region range");return {min:100+70*(r-1),max:200+70*(r-1)};};
function target(region,displayId,count){const i=Number(displayId.split("-")[1]),b=band(region);if(!Number.isInteger(i)||i<1||i>count)throw Error("stage number");return Math.round(b.min+(b.max-b.min)*(i-1)/Math.max(1,count-1));}
function compareRanges(current,previous,older){const flags=[];
 if(previous&&Math.min(current.max,previous.max)<=Math.max(current.min,previous.min))flags.push("ADJACENT_DIFFICULTY_NO_OVERLAP");
 if(previous&&(current.min<=previous.min||current.max<=previous.max))flags.push("REGION_DIFFICULTY_NOT_RISING");
 if(older&&current.min<=older.max)flags.push("NONADJACENT_DIFFICULTY_OVERLAP");
 return flags;}
function factory(C,economy,compile){
 const cp=x=>JSON.parse(JSON.stringify(x));
 function* replay(d,def,state,keep,answer){const route=answer.filter((_,i)=>i===0||keep===100||keep===75&&i%4!==0||keep===50&&i%2===1),g=C.verificationStart(cp(state),d.id,def);let i=0,minHp=g.hp,overlap=false;g.labNoFX=true;
  while(!g.result&&g.tick<(d.duration+45)*60){while(i+1<route.length&&route[i+1][0]+(keep===100?0:12)<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];C.step(g,C.TICK);minHp=Math.min(minHp,g.hp);if(!overlap)overlap=C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12));if(g.tick%60===0)yield;}
  return {won:!overlap&&g.result==="won"&&(def.bossEncounter?g.bossKilled:g.kills===def.spawns.length&&!g.escaped),hp:Math.max(0,minHp)/g.maxHp,kills:g.kills,result:g.result??"timeout"};}
 function run(d,def,state,keep,answer=d.route){
  return require("../combat-slice.cjs").replay(["region-curve",d.id,def,state,keep,answer],
   ()=>replay(d,def,state,keep,answer));
 }
 function measure(d,states){const def=compile(d).definition,rows=[];for(const p of states)for(const keep of [50,75,100])rows.push({label:p.label,keep,...run(d,def,p.state,keep)});return {id:d.id,displayId:d.displayId,score:rows.reduce((n,q)=>n+(q.won?100*(1-q.hp):100),0)/rows.length,rows};}
 const range=rows=>({min:Math.min(...rows.map(x=>x.score)),max:Math.max(...rows.map(x=>x.score))});
 function audit(current,previous,older,pack){if(!current.length||!previous.length||!pack?.states?.length||pack.errors?.length)return {passed:false,flags:["REGION_CURVE_EVIDENCE_MISSING"]};
  const unique=new Map();for(const p of pack.states.filter(p=>growthTier(p).tier==="ordinary")){const k=economy.key(p.build);if(!unique.has(k))unique.set(k,{label:p.mode+"/"+p.policy+"/"+p.shopSeed,state:p.state});}
  const panel=[...unique.values()];if(!panel.length)return {passed:false,flags:["REGION_CURVE_EVIDENCE_MISSING"],reason:"NO_ORDINARY_GROWTH_PANEL"};const states=panel.length<=8?panel:Array.from({length:8},(_,i)=>panel[Math.round(i*(panel.length-1)/7)]);
  const measured=[current,previous,...(older.length?[older]:[])].map(ds=>ds.map(d=>measure(d,states))),ranges=measured.map(range),flags=compareRanges(ranges[0],ranges[1],ranges[2]);
  const entry=current.find(d=>d.displayId?.endsWith("-1")),ids=previous.map(d=>d.id);
  const full=pack.states.filter(p=>ids.every(id=>p.route.includes(id))),entryMeasured=entry?full.map(p=>({label:p.policy+"/"+p.shopSeed,jackpots:growthTier(p).jackpots,...run(entry,compile(entry).definition,p.state,100)})):[],entryRows=entryMeasured.filter(p=>!p.jackpots),stressEntryRows=entryMeasured.filter(p=>p.jackpots);
  if(!entryRows.length)flags.push("PREVIOUS_FULL_GROWTH_UNPROVEN");else if(entryRows.filter(x=>x.won&&x.hp>=.6).length/entryRows.length<.75)flags.push("NEXT_ENTRY_TOO_HARD_AFTER_GROWTH");
  return {passed:!flags.length,flags,ranges,entryRows,stressEntryRows,measured,scope:"same ordinary acquired builds; jackpot entry observations separate; 50/75/100% authored input retention; loss or HP depletion score, not human win rate"};}
 function initial(current,session){
  const measured=[];
  for(const d of current){
   const pack=session.buildStates(d);
   if(!pack.states.length||pack.errors.length||pack.paths.missing.length){
    return {passed:false,flags:["REGION_CURVE_EVIDENCE_MISSING"],failedId:d.id,
     missing:pack.paths.missing,errors:pack.errors};
   }
   const def=compile(d).definition,unique=new Map(),rows=[];
   const ordinary=pack.states.filter(p=>growthTier(p).tier==="ordinary");
   if(!ordinary.length)return {passed:false,flags:["REGION_CURVE_EVIDENCE_MISSING"],reason:"NO_ORDINARY_GROWTH_PANEL",failedId:d.id};
   for(const p of ordinary){
    const key=economy.key(p.build);
    if(!unique.has(key))unique.set(key,p);
   }
   const distinct=[...unique.values()];
   const panel=distinct.length<=8?distinct:Array.from({length:8},(_,i)=>distinct[Math.round(i*(distinct.length-1)/7)]);
   for(const p of panel){
    const route=session.answerFor(d,def,p.state).route;
    for(const keep of [50,75,100]){
     const proof=run(d,def,p.state,keep,route);
     rows.push({label:p.mode+"/"+p.policy+"/"+p.shopSeed,keep,...proof});
     if(keep===100&&!proof.won)return {passed:false,failedId:d.id,flags:["REGION_FULL_INPUT_FAILED"],rows};
    }
   }
   measured.push({id:d.id,displayId:d.displayId,rows,stressStatesExcluded:pack.states.length-ordinary.length,
    score:rows.reduce((sum,q)=>sum+(q.won?100*(1-q.hp):100),0)/rows.length});
  }
  return {passed:measured.length>0,flags:measured.length?[]:["REGION_CURVE_EVIDENCE_MISSING"],
   measured,ranges:measured.length?[range(measured)]:[],scope:"Measured first-region baseline from ordinary acquired builds and 50/75/100% input retention"};
 }
 return {audit,initial,measure,run};
}
module.exports={band,target,compareRanges,factory};
