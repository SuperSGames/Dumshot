"use strict";
const assert=require("node:assert/strict"),M=require("./mass-learning.cjs");
const prior={flags:["ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN"],idle:{passed:true},active:{passed:false,kills:20,hp:0,spawns:40}};
const choice={recipe:"relief",context:"active/regular/mixed",signature:"different"};
const next={attempt:3,passed:false,flags:["ALL_KILLS_PLAYTEST_FAILED","PLAYTEST_HP_MARGIN"],idle:{passed:true},active:{passed:false,kills:24,hp:0,spawns:40}};
assert.equal(M.outcome(prior,next,choice).at(-1).progress,true,"more kills against the same encounter should count as measured development progress");
assert.equal(M.outcome(prior,{...next,active:{...next.active,spawns:45}},choice).at(-1).progress,false,"a larger encounter cannot manufacture progress by adding targets");
assert.equal(M.outcome(prior,{...next,active:{...next.active,kills:19}},choice).at(-1).progress,false,"fewer kills cannot count as progress");
console.log("active combat progress requires more kills against the same encounter size");
