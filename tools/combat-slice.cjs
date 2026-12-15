"use strict";
// A journal belongs to one immutable job. Repeat occurrences (including
// determinism checks) require independent evidence.
let current;
function begin(rows,ms=12000,progress=null,journal=null){
 current={rows,counts:new Map(),until:performance.now()+ms,paused:false,progress,journal,completed:0,cacheHits:0,diskHits:0,diskErrors:0,conflict:false,lastKind:null};
}
function sample(input,run,durable=false){
 if(!current)return run();
 const key=require("./stage-lab/proof-key.cjs").hash(input);
 const n=current.counts.get(key)??0;
 current.counts.set(key,n+1);
 const id=key+":"+n;
 if(Object.hasOwn(current.rows,id)){current.cacheHits++;return structuredClone(current.rows[id]);}
 current.lastKind=Array.isArray(input)?String(input[0]):"sample";
 if(durable&&current.journal&&current.progress?.id!==id){const saved=current.journal.read(id);if(saved){current.diskHits++;current.rows[id]=structuredClone(saved.value);return structuredClone(saved.value);}}
 if(current.paused||performance.now()>=current.until){
  current.paused=true;
  throw Error("yield combat slice");
 }
 const result=run(id);
 current.rows[id]=structuredClone(result);current.completed++;
 if(durable&&current.journal){const write=current.journal.write(id,result);if(write?.ioError)current.diskErrors++;if(write?.conflict){current.conflict=true;throw Error("conflicting deterministic replay evidence");}}
 return result;
}
function replay(input,create){
 return sample(input,id=>{
  const progress=current?.progress;
  if(progress?.iterator&&progress.id!==id){current.conflict=true;throw Error("replay continuation changed input");}
  const iterator=progress?.iterator??create();
  if(progress){if(!progress.iterator)progress.yields=0;progress.id=id;progress.iterator=iterator;}
  for(;;){
   const part=iterator.next();
   if(part.done){
    if(progress){delete progress.id;delete progress.iterator;delete progress.yields;}
    return part.value;
   }
   if(progress)progress.yields++;
   if(progress&&performance.now()>=current.until){
    current.paused=true;
    throw Error("yield combat slice");
   }
  }
 },true);
}
function status(){return current?{kind:current.lastKind,completed:current.completed,cacheHits:current.cacheHits,diskHits:current.diskHits,diskErrors:current.diskErrors,conflict:current.conflict,replayPending:!!current.progress?.iterator,replayYields:current.progress?.yields??0}:null;}
function end(){const paused=current?.paused;current=null;return paused;}
module.exports={begin,sample,replay,status,end};
