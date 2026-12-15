"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),P=require("./growth-dodge-recovery-pilot.cjs"),f=require("./reports/team-cycle-008-growth-shotgun-fixture.json");
assert(!P.propose(L,C,f.draft,{...f.state,hands:f.state.hands.map(h=>({...h,equipped:"pistol"}))}).draft);
const r=P.propose(L,C,f.draft,f.state);
assert(r.draft&&r.upgradedIdleRows===12);
assert.equal(r.source.bornTick,1006);
assert.equal(L.fingerprintDraft(r.draft),"932d9680");
console.log("Measured growth dodge window reproduces stock-growth-answer candidate");
