"use strict";
// Diagnostic upper-build sweep for synthetic mass screens. A pass here is
// evidence of loadout sensitivity, never legal acquisition or certification.
const fs=require("node:fs"),zlib=require("node:zlib"),B=require("./mass-battle.cjs");
const skillIds=["power","rapid","multi","health","armor"];
function diagnose(L,C,row,maxTier=3){
 if(row.passed||!row.idle?.passed||!row.active)throw Error("active failed battle required");
 const d=row.draft,definition=L.compile(d).definition,base=B.sample(C,d,row.region),scenarios=[];
 for(let tier=1;tier<=maxTier;tier++){
  const state=structuredClone(base.state);
  state.skills=Object.fromEntries(skillIds.map(id=>[id,tier]));
  const result=L.combatRhythm(d,definition,state,{growth:true});
  const idle=result.passed?L.idleDeathTest(d,definition,state):null;
  const scenario={tier,activePassed:result.passed,idlePassed:idle?.passed??null,passed:result.passed&&idle?.passed===true,
   kills:result.kills,hp:result.hp,seconds:result.seconds,flags:result.flags,...(idle?{idleReason:idle.reason}:{})};
  scenarios.push(scenario);
  if(scenario.passed)break;
 }
 return {id:row.id,displayId:row.displayId,region:row.region,level:base.build.level,
  baseline:{kills:row.active.kills,hp:row.active.hp,flags:row.flags},spawns:definition.spawns.length,
  skillIds,scenarios,firstActivePassTier:scenarios.find(x=>x.activePassed)?.tier??null,
  firstJointPassTier:scenarios.find(x=>x.passed)?.tier??null,
  scope:"hypothetical authored-route active and idle sensitivity; no acquisition, growth, strict, or curve proof"};
}
function run(archiveFile,output){
 const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(archiveFile)));
 const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
 const rows=archive.battle.filter(r=>!r.passed&&r.idle?.passed&&r.active)
  .sort((a,b)=>a.region-b.region||a.displayId.localeCompare(b.displayId,undefined,{numeric:true}));
 const results=[];
 for(const row of rows){results.push(diagnose(L,C,row));if(results.length%25===0)console.log(JSON.stringify({checked:results.length,total:rows.length,activeSensitive:results.filter(x=>x.firstActivePassTier!==null).length,jointSensitive:results.filter(x=>x.firstJointPassTier!==null).length}));}
 const summary={checked:results.length,firstActiveTier:Object.fromEntries([1,2,3].map(t=>[t,results.filter(x=>x.firstActivePassTier===t).length])),
  firstJointTier:Object.fromEntries([1,2,3].map(t=>[t,results.filter(x=>x.firstJointPassTier===t).length])),
  activeSensitive:results.filter(x=>x.firstActivePassTier!==null).length,
  jointSensitive:results.filter(x=>x.firstJointPassTier!==null).length,
  idleConflict:results.filter(x=>x.firstActivePassTier!==null&&x.firstJointPassTier===null).length,
  activeUnresolved:results.filter(x=>x.firstActivePassTier===null).length};
 const report={schema:2,archive:require("node:path").basename(archiveFile),skillIds,scope:"hypothetical authored-route active and idle sensitivity only; original 506 battle pass count unchanged",summary,results};
 fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
 return summary;
}
module.exports={skillIds,diagnose,run};
if(require.main===module){const [archive,output]=process.argv.slice(2);if(!archive||!output)throw Error("usage: mass-build-sensitivity.cjs checkpoint.json.gz report.json");console.log(JSON.stringify(run(archive,output)));}
