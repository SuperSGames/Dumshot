'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
// Only remove well-formed overlay blocks produced by the guarded composer.
// The runtime start object still includes the complete evaluated definition.
// Any other source edit, including reads of globals, must change the scope.
function stableEngine(src){
 const pattern=/^  \/\/ Growth Lab selected candidates; install only onto matching verified preview input\.\n((?:  if\(labPreviewMode&&labPreviewFingerprints\["[0-9]+-[0-4]"\]==="[a-f0-9]{8}"&&fingerprint\(stageData\["[0-9]+-[0-4]"\]\)==="[a-f0-9]{8}"\)\{\n   const next=\{\.\.\.stageData\["[0-9]+-[0-4]"\],\.\.\. ([^\n]+)\};\n   stageData\["[0-9]+-[0-4]"\]=next;labPreviewFingerprints\["[0-9]+-[0-4]"\]=fingerprint\(next\);\n  }\n)+)/gm;
 return src.replace(pattern,(whole)=>{
  for(const line of whole.split('\n').filter(l=>l.startsWith('   const next='))){
   const data=line.slice(line.indexOf('... ')+4,-2);let d;
   try{d=JSON.parse(data);}catch{return whole;}
   if(!d||Array.isArray(d)||Object.keys(d).some(k=>!['spawns','design','route','turrets','obstacles','bossEncounter'].includes(k)))return whole;
  }
  return '';
 }).replace(/^  const version="[0-9]+\.[0-9]+";$/m,'  const version="lab-cache";');
}
function scope(html,assets,recipe){
 const ordered=assets.map(([name,data])=>[name,sha(data)]);
 return sha(JSON.stringify([sha(stableEngine(html)),ordered,sha(recipe)]));
}
function store(dir,scopeId){
 if(!/^[a-f0-9]{64}$/.test(scopeId))throw Error('bad cache scope');
 const local=new Map(),work=dir?p.join(dir,scopeId):null;
 if(work)fs.mkdirSync(work,{recursive:true});
 const file=k=>p.join(work,sha(k)+'.json');
 function get(k){
  if(local.has(k))return {value:local.get(k),where:'memory'};
  if(!work)return null;
  try{
   const r=JSON.parse(fs.readFileSync(file(k),'utf8'));
   if(r.scope!==scopeId||r.key!==sha(k)||r.digest!==sha(JSON.stringify(r.value)))return null;
   if(!r.value||typeof r.value.stage!=='string'||typeof r.value.victory!=='boolean'||!['size','tick','min','remaining','shots'].every(x=>Number.isFinite(r.value[x])))return null;
   local.set(k,r.value);return {value:r.value,where:'disk'};
  }catch{return null;}
 }
 function set(k,v){
  local.set(k,v);
  if(!work)return;
  const dest=file(k),tmp=dest+'.'+process.pid+'.'+crypto.randomBytes(6).toString('hex')+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify({scope:scopeId,key:sha(k),digest:sha(JSON.stringify(v)),value:v}),{flag:'wx'});
  fs.renameSync(tmp,dest);
 }
 return {get,set};
}
module.exports={stableEngine,scope,store};
