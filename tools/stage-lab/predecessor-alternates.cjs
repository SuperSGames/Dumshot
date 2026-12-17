'use strict';
const assert=require('node:assert/strict');
function findPath(start,target,links,stem=[],{avoid=new Set(),skip=new Set()}={}){
 const prefix=stem.length?stem.slice():[start];
 if(avoid.has(start)||avoid.has(target)||prefix.some(id=>avoid.has(id)))return null;
 const visited=new Set(prefix),work=[prefix];
 for(let i=0;i<work.length;i++){
  const row=work[i],id=row.at(-1);
  if(id===target)return row.slice(0,-1);
  for(const next of links(id)){
   if(visited.has(next)||avoid.has(next)||i===0&&skip.has(next))continue;
   visited.add(next);work.push([...row,next]);
  }
 }
 return null;
}
// Alternate plans are not evidence. Only the same real replay/shop callback can verify them.
function retry({initial,retries=0,plan,attempt}){
 assert(Number.isInteger(retries)&&retries>=0&&retries<=8,'max 0-8 predecessor retries');
 const attempts=[],seen=new Set(),key=JSON.stringify;
 const viable=p=>p!==null&&!seen.has(key(p));
 let route=initial,value;
 while(route!==null&&attempts.length<=retries){
  seen.add(key(route));value=attempt(route);
  attempts.push({mode:attempts.length?'fallback':'shortest',route:route.slice(),ok:value.ok,predecessor:value.ok?null:value.predecessor??null,...(value.error?{error:value.error}:{})});
  if(value.ok||value.fatal||attempts.length>retries)break;
  const failed=attempts.map(r=>r.predecessor).filter(Boolean);
  const avoidance=[new Set(failed),...Array.from(new Set(failed.reverse()),id=>new Set([id]))];
  route=null;
  for(const avoid of avoidance){const p=plan([],{avoid});if(viable(p)){route=p;break;}}
  if(route!==null)continue;
  for(const r of attempts.slice().reverse()){
   const last=r.predecessor?r.route.indexOf(r.predecessor):r.route.length;
   // Only diverging before the exact failure can change its real inputs.
   for(let i=last;i>0;i--){
    const stem=r.route.slice(0,i);
    const skip=new Set(attempts.filter(a=>stem.every((id,j)=>a.route[j]===id)).map(a=>a.route[i]).filter(Boolean));
    const p=plan(stem,{skip});if(viable(p)){route=p;break;}
   }
   if(route!==null)break;
  }
 }
 return {attempts,value};
}
module.exports={findPath,retry};
