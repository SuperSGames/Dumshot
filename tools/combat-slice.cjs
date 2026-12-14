"use strict";
// A journal belongs to one immutable job. Repeat occurrences (including
// determinism checks) require independent evidence.
let current;
function begin(rows,ms=12000){
 current={rows,counts:new Map(),until:performance.now()+ms,paused:false};
}
function sample(input,run){
 if(!current)return run();
 const key=require("node:crypto").createHash("sha256").update(JSON.stringify(input)).digest("hex");
 const n=current.counts.get(key)??0;
 current.counts.set(key,n+1);
 const id=key+":"+n;
 if(Object.hasOwn(current.rows,id))return structuredClone(current.rows[id]);
 if(current.paused||performance.now()>=current.until){
  current.paused=true;
  throw Error("yield combat slice");
 }
 const result=run();
 current.rows[id]=structuredClone(result);
 return result;
}
function end(){const paused=current?.paused;current=null;return paused;}
module.exports={begin,sample,end};
