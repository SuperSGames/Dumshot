"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),zlib=require("node:zlib");
const L=require("./lab-core.cjs"),P=require("./mass-production.cjs");
const b=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+"/reports/team-cycle-026-region-1-growth-failure23.json.gz")));
const stage=b.stages.find(s=>s.displayId==="1-11"),d=structuredClone(stage.repairCandidate.draft),state=stage.repairCandidate.growthScenario.state;
for(let i=0;i<d.waves.length;i++){
 const w=d.waves[i];
 if(w.count>1){w.count=Math.round(w.count*.5)+(i===13?4:0);w.entries=w.entries.slice(0,w.count);}
 else if(w.type==="tank")w.damageFactor=.3;
}
const ordinary=L.densityQuality(d,L.compile(d).definition);
assert(ordinary.flags.includes("DENSITY_TOO_FEW_ENEMIES"));
d.criteria.minEnemyRate=2;
const density=L.densityQuality(d,L.compile(d).definition);
assert.equal(density.minimumEnemies,76);
assert(P.preflight(L,d).passed);
const exact=L.combatRhythm(d,L.compile(d).definition,state,{growth:true});
assert(exact.passed,"attained shotgun 2/2 must clear the easier encounter");
assert.equal(exact.kills,77);
const current=require("./region-batches/region-1-seed-50.json"),saved=current.stages.find(s=>s.displayId==="1-11");
assert(saved.local?.passed,"repaired stage must be kept in the regional checkpoint");
assert.equal(saved.draft.criteria.minEnemyRate,2);
const peers=current.stages.filter(s=>s.id!==saved.id&&s.draft).map(s=>s.draft);
assert(L.screenCandidate(saved.draft,peers).passed,"the easier layout must pass the full local screen");
assert(L.combatRhythm(saved.draft,L.compile(saved.draft).definition,state,{growth:true}).passed,
 "the same saved local draft must clear the exact acquired build");
const later=current.stages.find(s=>s.displayId==="1-22"),laterState=require("./reports/team-cycle-029-stage-1-22-acquired.json").state;
assert(later.local?.passed,"second acquired-build repair must be kept in the checkpoint");
assert(L.screenCandidate(later.draft,current.stages.filter(s=>s.id!==later.id&&s.draft).map(s=>s.draft)).passed);
const laterAnswer=L.combatRhythm(later.draft,L.compile(later.draft).definition,laterState,{growth:true});
assert(laterAnswer.passed,"1-22 must clear the exact acquired shotgun 4/3 build");
assert.equal(laterAnswer.kills,104);
const earlier=current.stages.find(s=>s.displayId==="1-8"),earlierState=require("./reports/team-cycle-029-stage-1-8-acquired.json").state;
assert(earlier.local?.passed,"earlier acquired-build repair must be kept in the checkpoint");
assert(L.screenCandidate(earlier.draft,current.stages.filter(s=>s.id!==earlier.id&&s.draft).map(s=>s.draft)).passed);
const earlierAnswer=L.combatRhythm(earlier.draft,L.compile(earlier.draft).definition,earlierState,{growth:true});
assert(earlierAnswer.passed,"1-8 must clear the exact acquired shotgun 1/1 build");
assert.equal(earlierAnswer.kills,76);
const next=current.stages.find(s=>s.displayId==="1-23"),nextState=require("./reports/team-cycle-029-stage-1-23-acquired.json").state;
assert(next.local?.passed,"third acquired-build repair must be kept in the checkpoint");
assert(L.screenCandidate(next.draft,current.stages.filter(s=>s.id!==next.id&&s.draft).map(s=>s.draft)).passed);
const nextAnswer=L.combatRhythm(next.draft,L.compile(next.draft).definition,nextState,{growth:true});
assert(nextAnswer.passed,"1-23 must clear the exact acquired shotgun 5/5 build");
assert.equal(nextAnswer.kills,121);
console.log("region 1-11 easier encounter keeps density and attained-build combat gates");
