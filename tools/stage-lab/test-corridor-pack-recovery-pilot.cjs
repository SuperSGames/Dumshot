"use strict";
const assert=require("node:assert/strict"),P=require("./corridor-pack-recovery-pilot.cjs"),L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore(),E=require("./economy.cjs"),f=require("./reports/team-cycle-007-corridor-fixture.json");
assert(!P.propose(L,C,E,{...f.stage,lastFlags:["INPUT_SENSITIVE"]}).draft);
const r=P.propose(L,C,E,f.stage);
assert(r.draft,"measured geometry + route candidate must reproduce");
assert(r.margin>=25);
assert.equal(L.fingerprintDraft(r.draft),f.fingerprint);
console.log("Measured corridor and pack route reproduce actual qualified candidate fingerprint");
