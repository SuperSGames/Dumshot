"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs");
for(const tier of [1,2,3])assert.equal(L.simpleRouteLimit({id:"2-1",tier,criteria:{maxSimpleWinRate:.35}}),1);
console.log("Simple moving wins no longer trigger automatic difficulty escalation, including bosses");
