"use strict";
const assert=require("node:assert/strict"),P=require("./pin-pressure-recovery-pilot.cjs"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),f=require("./reports/team-cycle-007-pin-fixture.json");
assert(!P.propose(L,C,E,{...f.stage,lastFlags:["INPUT_SENSITIVE"]},f.plan).draft);
const r=P.propose(L,C,E,f.stage,f.plan);
assert(r.draft,"measured geometry/pressure chain should reproduce the qualified candidate");
assert.equal(r.trials[0].reason,"IDLE_CLEAR");
assert(r.margin>=25);
assert.equal(L.fingerprintDraft(r.draft),f.fingerprint);
console.log("Measured pin/idle/route chain reproduces actual qualified candidate fingerprint");
