"use strict";
const assert=require("node:assert/strict"),P=require("./input-recovery-pilot.cjs"),L=require("./lab-core.cjs");

// The retained witness fixture stays independent of the current stage status.
const fixture=require("./reports/team-cycle-007-input-source-fixture.json");
const candidate=P.sourceCandidate(L,fixture);
assert(candidate,"identified actor should receive a bounded change");
const i=fixture.base.waves.findIndex(w=>w.screenPattern&&w.tick===fixture.evidence.sources[0].bornTick&&w.type===fixture.evidence.sources[0].kind);
assert(i>=0);assert(candidate.waves[i].bulletSpeed<fixture.base.waves[i].bulletSpeed);
const normalized=structuredClone(candidate);normalized.revision=fixture.base.revision;normalized.waves[i].bulletSpeed=fixture.base.waves[i].bulletSpeed;assert.deepEqual(normalized,fixture.base);
const wrong=structuredClone(fixture);wrong.evidence.sources[0].bornTick++;assert.equal(P.sourceCandidate(L,wrong),null);
const generic=structuredClone(fixture);generic.evidence.sources[0].category="unknown";assert.equal(P.sourceCandidate(L,generic),null);
assert.deepEqual(P.shift([[0,207,460],[1,398,16],[2,20,669]],-12,6,-6),[[0,207,460],[1,402,12],[2,26,663]]);
assert.deepEqual(P.shift([[0,207,460]],6,6,-6,true),[[0,213,454]]);
console.log("Measured source-only repair rejects unknown actor; coupled shift bounds and monotonic input passed");
