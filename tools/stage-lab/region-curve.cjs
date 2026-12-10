"use strict";
const band=r=>{if(!Number.isInteger(r)||r<1||r>100)throw Error("region range");return {min:100+70*(r-1),max:200+70*(r-1)};};
function target(region,displayId,count){const i=Number(displayId.split("-")[1]),b=band(region);if(!Number.isInteger(i)||i<1||i>count)throw Error("stage number");return Math.round(b.min+(b.max-b.min)*(i-1)/Math.max(1,count-1));}
function compareRanges(current,previous,older){const flags=[];
 if(previous&&Math.min(current.max,previous.max)<=Math.max(current.min,previous.min))flags.push("ADJACENT_DIFFICULTY_NO_OVERLAP");
 if(previous&&(current.min<=previous.min||current.max<=previous.max))flags.push("REGION_DIFFICULTY_NOT_RISING");
 if(older&&current.min<=older.max)flags.push("NONADJACENT_DIFFICULTY_OVERLAP");
 return flags;}
function factory(C,economy,compile){
 const cp=x=>JSON.parse(JSON.stringify(x));
 function run(d,def,state,keep){const route=d.route.filter((_,i)=>i===0||keep===100||keep===75&&i%4!==0||keep===50&&i%2===1),g=C.verificationStart(cp(state),d.id,def);let i=0,minHp=g.hp;
  while(!g.result&&g.tick<(d.duration+45)*60){while(i+1<route.length&&route[i+1][0]+(keep===100?0:12)<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];C.step(g,C.TICK);minHp=Math.min(minHp,g.hp);}
  return {won:g.result==="won"&&g.kills===def.spawns.length&&!g.escaped,hp:Math.max(0,minHp)/g.maxHp,kills:g.kills,result:g.result??"timeout"};}
 function measure(d,states){const def=compile(d).definition,rows=[];for(const p of states)for(const keep of [50,75,100])rows.push({label:p.label,keep,...run(d,def,p.state,keep)});return {id:d.id,displayId:d.displayId,score:rows.reduce((n,q)=>n+(q.won?100*(1-q.hp):100),0)/rows.length,rows};}
 const range=rows=>({min:Math.min(...rows.map(x=>x.score)),max:Math.max(...rows.map(x=>x.score))});
 function audit(current,previous,older,pack){if(!current.length||!previous.length||!pack?.states?.length||pack.errors?.length)return {passed:false,flags:["REGION_CURVE_EVIDENCE_MISSING"]};
  const unique=new Map();for(const p of pack.states){const k=economy.key(p.build);if(!unique.has(k))unique.set(k,{label:p.mode+"/"+p.policy+"/"+p.shopSeed,state:p.state});}
  const panel=[...unique.values()],states=panel.length<=8?panel:Array.from({length:8},(_,i)=>panel[Math.round(i*(panel.length-1)/7)]);
  const measured=[current,previous,...(older.length?[older]:[])].map(ds=>ds.map(d=>measure(d,states))),ranges=measured.map(range),flags=compareRanges(ranges[0],ranges[1],ranges[2]);
  const entry=current.find(d=>d.displayId?.endsWith("-1")),ids=previous.map(d=>d.id);
  const full=pack.states.filter(p=>ids.every(id=>p.route.includes(id))),entryRows=entry?full.map(p=>({label:p.policy+"/"+p.shopSeed,...run(entry,compile(entry).definition,p.state,100)})):[];
  if(!entryRows.length)flags.push("PREVIOUS_FULL_GROWTH_UNPROVEN");else if(entryRows.filter(x=>x.won&&x.hp>=.6).length/entryRows.length<.75)flags.push("NEXT_ENTRY_TOO_HARD_AFTER_GROWTH");
  return {passed:!flags.length,flags,ranges,entryRows,measured,scope:"same real acquired builds; 50/75/100% authored input retention; loss or HP depletion score, not human win rate"};}
 return {audit,measure,run};
}
module.exports={band,target,compareRanges,factory};
