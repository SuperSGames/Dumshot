"use strict";
const assert=require("node:assert/strict"),{deterministicMath}=require("./deterministic-math.cjs"),D=deterministicMath(Math);
for(let i=-400;i<=400;i++){const x=i/17,y=(i+1)/19;for(const [k,a,b] of [["sin",D.sin(x),Math.sin(x)],["cos",D.cos(x),Math.cos(x)],["atan2",D.atan2(y,x),Math.atan2(y,x)],["hypot",D.hypot(x,y),Math.hypot(x,y)],["asin",D.asin(i/400),Math.asin(i/400)]])assert.ok(Math.abs(a-b)<1e-11,k+" "+i+" "+a+" "+b);}
assert.equal(D.atan2(0,-1),Math.PI);assert.equal(D.atan2(-1,0),-Math.PI/2);
console.log("Deterministic Lab math numeric accuracy checked.");
