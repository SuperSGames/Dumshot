"use strict";
const assert=require("node:assert/strict"),J=require("./replay-journal.cjs"),M=require("./measurement-revision.cjs");
const source=n=>Buffer.from(n),change=n=>x=>Buffer.from(x===n?x+" modified":x);
const local=J.revision("local",source),full=J.revision("full",source),raw=J.revision("raw",source);
const localNames=new Set([...M.dependencies(),...J.dependencies("local")]),allNames=new Set([...M.dependencies(),...J.dependencies("full")]),rawNames=new Set([...M.dependencies(),...J.dependencies("raw")]);
for(const n of allNames){assert.notEqual(J.revision("full",change(n)),full,n);assert.equal(J.revision("local",change(n))===local,!localNames.has(n),n);assert.equal(J.revision("raw",change(n))===raw,!rawNames.has(n),n);}
for(const n of ["regional-growth","candidate-policy","growth-contact-repair"]){assert(!localNames.has(`tools/stage-lab/${n}.cjs`));assert(allNames.has(`tools/stage-lab/${n}.cjs`));}
for(const n of ["candidate-policy","adaptive-review","growth-interior-corridor-pilot","growth-contact-repair"])assert(!rawNames.has(`tools/stage-lab/${n}.cjs`));
for(const n of ["regional-growth","weapon-route-probe","route-recovery-pilot","crowd-policy"])assert(rawNames.has(`tools/stage-lab/${n}.cjs`));
assert.throws(()=>J.revision("unknown",source));console.log(`Scoped revision: ${localNames.size} local dependencies, ${allNames.size} full dependencies, ${rawNames.size} raw replay dependencies; every dependency perturbation tested`);
