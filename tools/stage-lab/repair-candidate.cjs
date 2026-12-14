"use strict";
// Target internal ids only. Never switch the on-disk regional phase.
async function main([list,region="1",seed="42",workers="3"]){
 const ids=[...new Set(list?.split(",").filter(Boolean))];
 if(!ids.length||![region,seed].every(x=>/^\d+$/.test(x)))throw Error("expected ids region seed workers");
 const pool=require("./region-parallel.cjs").create(Number(workers));
 try{
  const result=await pool.step(Number(region),Number(seed),ids.length,ids);
  console.log(JSON.stringify({requested:ids.length,accepted:result.steps,counts:result.summary.counts}));
 }finally{await pool.close();}
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
