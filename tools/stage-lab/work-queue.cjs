"use strict";
// Explicit bounded work units for the lab coordinator. A stage is no longer
// the only schedulable unit: cheap preflight and repair experiments can be
// queued independently and deduplicated before combat verification.
function create(){const q=[],seen=new Set();return {push(job){if(!job?.id||!job.kind)throw Error("work unit requires id/kind");const k=job.id+":"+job.kind+":"+(job.variant??0)+":"+(job.retry??0)+":"+(job.slice??0);if(seen.has(k))return false;seen.add(k);q.push({...job,key:k});return true;},take(limit=1){return q.splice(0,limit)},get size(){return q.length},snapshot(){return q.map(x=>({...x}));}}}
if(require.main===module){const assert=require("node:assert/strict"),q=create();assert.equal(q.push({id:"1-2",kind:"preflight"}),true);assert.equal(q.push({id:"1-2",kind:"preflight"}),false);q.push({id:"1-2",kind:"repair",variant:1});assert.equal(q.take(1).length,1);assert.equal(q.size,1);console.log("Work queue regression passed");}
module.exports={create};
