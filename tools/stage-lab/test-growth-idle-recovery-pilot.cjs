"use strict";
const assert=require("node:assert/strict"),P=require("./growth-idle-recovery-pilot.cjs"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),e=require("./reports/team-cycle-008-growth-1-5-evidence.json"),f=require("./reports/team-cycle-008-growth-idle-fixture.json");
assert(!P.propose(L,C,f.draft,{...e.rows[0],idle:{reason:"MONSTER_STUCK"}}).draft);
const r=P.propose(L,C,f.draft,e.rows[0]);
assert(r.draft&&r.idleRows===12&&r.margin>=25);
assert.equal(r.source.bornTick,1047);
assert.equal(L.fingerprintDraft(r.draft),f.expectedFingerprint);
console.log("Exact upgraded idle failure independently attributed and candidate fingerprint reproduced");
