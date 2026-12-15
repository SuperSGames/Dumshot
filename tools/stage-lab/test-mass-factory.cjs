"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),P=require("./mass-production.cjs"),F=require("./mass-factory.cjs"),B=require("./mass-battle.cjs"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
const plan=P.plan(L,{count:1}),dir=fs.mkdtempSync(path.join(os.tmpdir(),"mass-roundtrip-")),source=path.join(dir,"src");fs.mkdirSync(path.join(source,"stages"),{recursive:true});
fs.writeFileSync(path.join(source,"manifest.json"),JSON.stringify({identity:{example:true},manifest:plan}));
const e=plan.entries[0],r=P.runOne(L,{entry:e,phase:"design"});fs.writeFileSync(path.join(source,"stages",e.displayId+".json"),JSON.stringify(r));
const zip=path.join(dir,"batch.json.gz"),dst=path.join(dir,"restored");assert.equal(F.pack(source,zip).records,1);assert.equal(F.restore(zip,dst),1);assert.deepEqual(F.snapshot(source),F.snapshot(dst));assert.throws(()=>F.restore(zip,dst),/new directory/);
const q=B.sample(C,r.draft,18);assert(q.build.level>1);assert.equal(q.state.hands[0].equipped,"pistol");assert.deepEqual(q.build.skills,{});assert(q.scope.includes("zero-skill"));
const list=B.ordered([{id:"a",region:1,role:"checkpoint"},{id:"b",region:1,role:"intro"},{id:"c",region:2,role:"intro"}],new Map());assert.deepEqual(list.map(x=>x.id),["b","c","a"]);
console.log("archive/restore, synthetic loadout scope, inter-region breadth-first queue passed");
