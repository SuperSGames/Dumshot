"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs");
const settings={id:"2-2",seed:42,duration:35,pattern:"pincer",difficulty:5};
const a=L.newDraft(settings);assert.deepEqual(a,L.newDraft(settings));
const bad=structuredClone(a);bad.obstacles.push({...bad.obstacles[0]});assert.throws(()=>L.compile(bad),/overlapping/);
const gap=structuredClone(a);gap.phases[0].end=1;assert.throws(()=>L.compile(gap),/phases/);
const unsupported=structuredClone(a);unsupported.waves[0].motion="zigzag";assert.equal(L.assess(unsupported).status,"ENGINE_UNSUPPORTED");
const r=L.search(settings,4);assert.equal(r.best.report.qualityPassed,true);assert.equal(r.best.report.idleClear,false);assert.ok(r.best.report.simpleWinRate<=.35);assert.equal(L.replay(r.best.draft,r.best.report.solution.route).result,"won");console.log("Stage Lab smoke tests passed",r.history);
