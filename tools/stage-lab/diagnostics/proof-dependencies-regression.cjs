"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=process.argv[2]??path.resolve(__dirname,"../../..");
const J=require(path.resolve(root,"tools/stage-lab/replay-journal.cjs"));
const baseline=J.revision(),original=fs.readFileSync;
const required=["tools/stage-lab/experience.cjs","tools/stage-lab/design-audit.cjs"];
const alreadyBound=["tools/stage-lab/regional-growth.cjs","tools/stage-lab/precision.cjs","tools/stage-lab/region-curve.cjs","tools/stage-lab/economy.cjs","tools/stage-lab/route-probability.cjs","tools/stage-lab/weapon-route-probe.cjs","tools/verify-stages.cjs","index.html"];
const nonsemantic=["tools/stage-lab/region-parallel.cjs","tools/stage-lab/diagnostics/camera-drift-audit.cjs"];
function mutate(rel){
 let visited=0;
 fs.readFileSync=(f,...rest)=>{const b=original(f,...rest);if(path.resolve(String(f))!==path.resolve(root,rel))return b;
  visited++;return Buffer.concat([Buffer.from(b),Buffer.from("\n// virtual audit mutation; not a source edit\n")]);};
 try{return {changed:J.revision()!==baseline,hashed:visited};}
 finally{fs.readFileSync=original;}
}
const result=Object.fromEntries([...required,...alreadyBound,...nonsemantic].map(f=>[f,mutate(f)]));
console.log(JSON.stringify(result,null,2));
for(const f of alreadyBound)assert(result[f].changed,`known proof dependency not included: ${f}`);
for(const f of nonsemantic)assert(!result[f].changed,`standalone scheduler/diagnostic now bound: ${f}`);
for(const f of required)assert(result[f].changed&&result[f].hashed===1,`missing or duplicate deployed proof dependency: ${f}`);
