"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs");
const batch=require("./region-batches/region-1-seed-50.json"),d=batch.stages.find(s=>s.displayId==="1-2").draft;
const witness={x:207,y:30};
assert(L.previewStatic(d,witness).won,"the measured safe corner must remain a real diagnostic");
assert(L.previewIdle(d).passed,"no-input death remains mandatory");
assert.throws(()=>L.assess(d,{audit(){throw Error("reached growth audit after static advisory");}}),/reached growth audit after static advisory/);
console.log("region 1 safe corner is advisory while no-input death remains mandatory");
