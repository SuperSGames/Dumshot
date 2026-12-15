"use strict";
// Controlled replay: same attained state, same old input path, only design
// changes. These are diagnostics, not local or full growth certification.
const fs=require("fs"),L=require("./lab-core.cjs"),M=require("./growth-contact-repair.cjs");
const [checkpoint,mode="base",out]=process.argv.slice(2);
const s=JSON.parse(fs.readFileSync(checkpoint)).stages.find(s=>s.displayId==="1-5"),{draft,evidence,growthScenario:g}=s.repairCandidate,round=Number(mode);
const d=mode==="base"?draft:mode.startsWith("contact")?M.candidate(draft,Number(mode.slice(7))):M.jointCandidate(draft,s.lastFlags,evidence,round);
if(!d)throw Error("missing repair variant");
const def=L.compile(d).definition,start=performance.now(),report=L.combatRhythm({...d,route:g.route},{...def,route:g.route},g.state,{growth:true});
const o={scope:"same acquired build and failing input: diagnostic only",mode,displayId:s.displayId,elapsedMs:Math.round(performance.now()-start),build:g.build,passed:report.passed,flags:report.flags,hp:report.hp,kills:report.kills,result:report.result,damageEvidence:report.damageEvidence};if(out)fs.writeFileSync(out,JSON.stringify(o,null,2)+"\n");console.log(JSON.stringify(o));
