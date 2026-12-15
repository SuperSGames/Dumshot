"use strict";
const assert=require("node:assert/strict"),{classify}=require("./crowd-policy.cjs");
const base={samples:175,overlapSamples:0,chainSamples:17,maxOverlapRun:0,maxChainRun:11};
assert.deepEqual(classify(base).flags,[]);assert.deepEqual(classify(base).advisories,["TEMPORARY_PURSUIT_CHAIN"]);
assert(classify({...base,maxChainRun:16}).flags.includes("CROWD_SINGLE_FILE"));assert(classify({...base,chainSamples:32}).flags.includes("CROWD_SINGLE_FILE"));
assert(classify({...base,maxOverlapRun:4}).flags.includes("CROWD_OVERLAP"));assert(classify({...base,overlapSamples:22}).flags.includes("CROWD_OVERLAP"));
console.log("Transient pursuit advisory; chronic single file and overlap still rejected");
