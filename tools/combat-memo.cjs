"use strict";
// Scope caches to one loaded engine and policy. An authored route and the
// editor revision label are not read by a battle with a separate input stream.
function combatMemo(limit){
 const engines=new WeakMap();
 return (engine,id,definition,state)=>{
  const {route,design,...combat}=definition;
  if(design){
   const {revision,...rules}=design;
   combat.design=rules;
  }
  let cache=engines.get(engine);
  if(!cache){cache=new Map();engines.set(engine,cache);}
  const key=JSON.stringify([engine.version,id,combat,state]);
  let entries=cache.get(key);
  if(!entries){
   entries=new Map();cache.set(key,entries);
   if(cache.size>limit)cache.delete(cache.keys().next().value);
  }
  return (input,run)=>{
   const name=JSON.stringify(input);
   if(entries.has(name))return structuredClone(entries.get(name));
   const result=run();entries.set(name,structuredClone(result));return result;
  };
 };
}
module.exports=combatMemo;
