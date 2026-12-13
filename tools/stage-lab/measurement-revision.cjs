"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const root=path.resolve(__dirname,"../..");
const digest=x=>crypto.createHash("sha256").update(x).digest("hex");
function dependencies(){
 const prefix="tools/stage-lab/";
 const names=fs.readdirSync(__dirname).filter(n=>n.endsWith(".cjs")&&(n.startsWith("research-")||["lab-core.cjs","game-bridge.cjs","deterministic-math.cjs","measurement-revision.cjs"].includes(n))).sort();
 if(!names.includes("deterministic-math.cjs")||!names.includes("research-timeline.cjs")||!names.includes("research-v3.cjs"))throw Error("incomplete measurement dependencies");
 return ["index.html","tools/stage-core.cjs","tools/verify-stages.cjs","tools/combat-memo.cjs",prefix+"STAGE_DESIGN_SPEC.md",...names.map(n=>prefix+n)];
}
function revision(functions,readFile=n=>fs.readFileSync(path.join(root,n))){
 return digest(JSON.stringify(["measurement-revision-v2",process.version,process.versions.v8,process.arch,functions,...dependencies().map(n=>[n,digest(readFile(n))])]));
}
module.exports={dependencies,revision};
