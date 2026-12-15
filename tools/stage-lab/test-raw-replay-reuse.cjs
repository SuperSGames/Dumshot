"use strict";
// Complete, exact deterministic route data survives a virtual proposal-only
// source revision; downstream certification does not. Two fresh processes.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),v8=require("node:v8"),assert=require("node:assert/strict"),{execFileSync}=require("node:child_process");
const J=require("./replay-journal.cjs"),root=path.resolve(__dirname,"../..");
function revision(mode,scope){return J.revision(scope,n=>{const b=fs.readFileSync(path.join(root,n));return mode==="policy"&&n==="tools/stage-lab/candidate-policy.cjs"?Buffer.concat([b,Buffer.from("\n// virtual proposed policy change")]):b;});}
function child(dir,mode){
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),slice=require("../combat-slice.cjs"),{simulate}=require("./route-probability.cjs");
 const b=require("./region-batches/region-1-seed-50.json"),out=[];
 const raw=revision(mode,"raw"),full=revision(mode,"full"),local=revision(mode,"local"),journal=J.open({directory:dir,revision:raw});
 for(const displayId of ["1-2","1-4"]){const d=b.stages.find(s=>s.displayId===displayId).draft,def=L.compile(d).definition,state=E.resolve(d.id,d.progression).state,start=performance.now();
  slice.begin({},600000,{},journal);let proof,telemetry;try{proof=simulate(C,d.id,def,def.route,state);telemetry=slice.status();}finally{assert(!slice.end());}
  out.push({displayId,ms:Math.round(performance.now()-start),telemetry,proof});
 }
 fs.writeFileSync(path.join(dir,mode+".bin"),v8.serialize({raw,full,local,out}));
}
if(process.argv[2]==="--child")child(process.argv[3],process.argv[4]);
else{const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dumshot-raw-proof-"));try{
 for(const mode of ["original","policy"])execFileSync(process.execPath,[__filename,"--child",dir,mode],{stdio:"inherit"});
 const a=v8.deserialize(fs.readFileSync(path.join(dir,"original.bin"))),z=v8.deserialize(fs.readFileSync(path.join(dir,"policy.bin")));
 assert.equal(a.raw,z.raw);assert.equal(a.local,z.local);assert.notEqual(a.full,z.full);assert.equal(a.out.length,z.out.length);
 for(let i=0;i<a.out.length;i++){assert.deepEqual(a.out[i].proof,z.out[i].proof);assert.equal(a.out[i].telemetry.completed,1);assert.equal(z.out[i].telemetry.diskHits,1);assert.equal(z.out[i].telemetry.completed,0);}
 const report={scope:"real exact route replays, virtual proposal-only source revision; not new generation or certification",raw:a.raw,fullChanged:true,localUnchanged:true,rows:a.out.map((x,i)=>({stage:x.displayId,coldMs:x.ms,warmMs:z.out[i].ms,won:x.proof.won,kills:x.proof.kills,diskHits:z.out[i].telemetry.diskHits}))};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));
}finally{fs.rmSync(dir,{recursive:true,force:true});}}
