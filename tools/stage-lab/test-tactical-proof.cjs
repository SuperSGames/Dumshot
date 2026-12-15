"use strict";
// Real engine proof equivalence: preview scoring uses the actual recorded
// drive, whereas certification remains an independent authored-route audit.
const assert=require("node:assert/strict"),fs=require("node:fs");
const C=require("../stage-core.cjs").loadCore(),L=require("./lab-core.cjs"),E=require("./economy.cjs");
const {simulate}=require("./route-probability.cjs"),{factory}=require("./weapon-route-probe.cjs");
const samples=[...require("./reports/throughput-534-drafts.json").filter(x=>x.stage==="1-16"),...require("./reports/fresh-50-v7-drafts.json").filter(x=>["1-3","1-14"].includes(x.stage))];
const rows=[];for(const [i,{stage,draft}]of samples.entries()){
 const d=L.compile(draft).definition,state=E.resolve(draft.id,draft.progression??{}).state;
 const start=performance.now();let independentCalls=0;
 const probe=factory(C,(...args)=>{independentCalls++;return simulate(...args);});
 const got=probe.probe(draft.id,d,state,{force:true,tacticalOnly:true,start:i===1?5:4,limit:1});
 const driveMs=Math.round(performance.now()-start);assert.equal(independentCalls,0);assert.equal(got.rows.length,1);
 const row=got.rows[0],then=performance.now(),proof=simulate(C,draft.id,d,row.route,state),replayMs=Math.round(performance.now()-then);
 assert.deepEqual(row.proof,proof,`${stage}: tactical metrics differed from independent authored replay`);
 rows.push({stage,variant:row.name,driveMs,replayMs,won:proof.won,routeActions:row.route.length-1,equal:true});console.log(JSON.stringify(rows.at(-1)));
}
const result={scope:"Three actual tactical preview drives: full metrics equal independent replay, preview avoids redundant replay only. Not final stage certification.",engine:C.version,rows,driveMs:rows.reduce((n,r)=>n+r.driveMs,0),avoidedReplayMs:rows.reduce((n,r)=>n+r.replayMs,0)};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result));
