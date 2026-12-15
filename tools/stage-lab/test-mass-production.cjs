"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),P=require("./mass-production.cjs");
const p=P.plan(L,{seed:50,count:500});assert.equal(p.actual,506);assert.equal(p.regions.length,18);assert.equal(p.nextRegion,19);assert.equal(new Set(p.entries.map(e=>e.id)).size,506);
const e=p.entries[0],real=P.runOne(L,{entry:e,phase:"design"});assert.equal(real.state,"PREFLIGHT");assert.equal(real.proof,null);assert(real.draft.waves.length>1);
const dup=P.runOne(L,{entry:e,phase:"design",knownSignatures:[real.signature]});assert.equal(dup.state,"REPAIR");assert.deepEqual(dup.flags,["DUPLICATE"]);
const fixed=P.runOne(L,{entry:e,phase:"design",previous:dup});assert.equal(fixed.attempt,2);assert.notEqual(fixed.settings.routeStyle,dup.settings.routeStyle);
const row={...real,id:p.entries[1].id,displayId:p.entries[1].displayId},rows=new Map([[real.id,real],[row.id,row]]),saved=[];P.reconcile(p,rows,r=>saved.push(r));assert.equal(row.state,"REPAIR");assert.equal(row.proof,null);assert.equal(saved.length,1);
const s=P.summary(p,rows);assert.equal(s.counts.certified,0);assert.equal(s.counts.pending,504);assert.equal(s.aiCalls,0);
console.log(JSON.stringify({planned:p.actual,regions:p.regions.length,structuralProof:real.state,duplicateRejected:true,repairRound:fixed.attempt,certified:s.counts.certified}));
