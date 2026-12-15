"use strict";
// Candidate-only measured interior-blocker recovery. Unlike edge-only repair,
// use a proven chase witness, preserve pressure and population, and test the
// actual acquired weapon build. Local + regional production proof still required.
function propose(L,d,state,route,witness,maxTrials=14){
 const near=witness?.nearby?.find(n=>n.kind&&d.obstacles.some(o=>o.kind===n.kind&&o.col===n.col&&o.row===n.row));
 if(!near||witness.reason!=="CHASE_STUCK")return {reason:"no interior chase blocker witness",trials:[]};
 const i=d.obstacles.findIndex(o=>o.kind===near.kind&&o.col===near.col&&o.row===near.row),trials=[];
 const options=[];for(const dx of [-1,1,-2,2,-3,3])for(const dy of [0,-1,1,-2,2,-3,3,-4,4])if(near.col+dx>=0&&near.col+dx<=4)options.push([dx,dy]);options.sort((a,b)=>Math.abs(a[0])+Math.abs(a[1])-Math.abs(b[0])-Math.abs(b[1]));
 for(const [dx,dy] of options){
  const q=structuredClone(d);q.obstacles[i].col+=dx;q.obstacles[i].row+=dy;q.revision=(q.revision??1)+1;
  let b;try{b=L.compile(q);if(b.unsupported.length||!L.spawnQuality(b.definition).passed||!L.densityQuality(q,b.definition).passed)continue;}catch{continue;}
  const tested=L.combatRhythm({...q,route},{...b.definition,route},state,{growth:true});
  const row={dx,dy,passed:tested.passed,flags:tested.flags,hp:tested.hp,kills:tested.kills,witness:tested.witness};trials.push(row);
  // A complete clear with only a low-HP margin can benefit from a newly
  // searched route; do not reject geometry repair just because the old route was fragile.
  if(tested.passed||tested.flags?.length===1&&tested.flags[0]==="PLAYTEST_HP_MARGIN"){
   const stock=L.candidateGrowth([]).answerFor(q,b.definition,state);row.stock={passed:stock.answer.passed,flags:stock.answer.flags,hp:stock.answer.hp,kills:stock.answer.kills};
   if(stock.answer.passed&&L.basicGate(q,b).passed)return {draft:q,source:near,trials,stockRoute:stock.route};
  }
  if(trials.length>=maxTrials)break;
 }
 return {reason:"bounded interior repair did not produce a stock-confirmed candidate",source:near,trials};
}
module.exports={propose};
