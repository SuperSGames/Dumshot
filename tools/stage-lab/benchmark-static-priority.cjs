"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),P=require("./precision.cjs"),E=require("./economy.cjs");
const d=require("./region-batches/region-1-seed-50.json").stages.find(s=>s.displayId==="1-1").draft,def=L.compile(d).definition,state=E.resolve(d.id,d.progression??{}).state;
const start=performance.now();let oldWitness,oldRows=0;
old:for(const x of [24,69,138,207,276,345,390])for(const y of [30,115,205,295,385,475,565,655]){oldRows++;const r=P.inspectStatic(d.id,def,state,x,y);if(r.won){oldWitness={x,y,...r};break old;}}
const oldMs=Math.round(performance.now()-start),t=performance.now(),next=P.scanStatic(d.id,def,state,{stopOnClear:true}),newMs=Math.round(performance.now()-t);
assert(oldWitness);assert(!next.passed);assert.deepEqual(next.witness,oldWitness);
console.log(JSON.stringify({scope:"actual 1-1 static failure, not full strict",before:{rows:oldRows,ms:oldMs},after:{rows:next.rows.length,ms:newMs},sameWitness:true,witness:next.witness}));
