'use strict';
const a=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {contactLaneCandidates}=require('./contact-lanes.cjs');
function phaseAnchorCandidates(d,w,{limit=8}={}){
 a(Number.isInteger(limit)&&limit>=0&&limit<=12,'phase anchor limit 0–12');
 if(!limit||!Number.isFinite(d?.duration)||!Array.isArray(d?.spawns)||!Array.isArray(w?.pairs))return [];
 const arena=Math.min(d.duration*60,...d.spawns.filter(r=>r[1]==='boss').map(r=>r[0]));
 if(!Number.isSafeInteger(arena)||arena<600||arena>6500)return [];
 const lanes=contactLaneCandidates(d,w,{limit:12}), variants=[];
 for(const lane of lanes){
  const match=/^enemy-(\d+)-(\d+)-\d+$/.exec(lane.changes.source??'');
  if(!match)continue;
  const authoredIndex=+match[1]-1, tick=+match[2];
  const row=d.spawns[authoredIndex], b=row?.[4];
  if(!row||row[0]!==tick||tick>=arena-150||row[1]!=='tank'||!b?.screenPattern||b.motion!=='stationary'||
    !['aimed','fan'].includes(b.attack)||!(b.windup>=.65&&b.windup<=2)||
    typeof b.group!=='string'||d.spawns.filter(r=>r[4]?.group===b.group).length!==1)continue;
  for(const offset of [12,54]){
   const def=structuredClone(lane.definition), late=arena+offset;
   const [copy]=def.spawns.splice(authoredIndex,1);copy[0]=late;
   const i=def.spawns.findIndex(r=>r[0]>late), placed=i<0?def.spawns.length:i;
   def.spawns.splice(placed,0,copy);
   const keepStart=Math.min(def.duration*60,...def.spawns.filter(r=>r[1]==='boss').map(r=>r[0]));
   if(keepStart!==arena)continue;
   const id='phase-anchor-'+createHash('sha256').update(JSON.stringify([lane.id,tick,late])).digest('hex').slice(0,12);
   variants.push({id,definition:def,changes:{...lane.changes,sourcePrefix:'enemy-'+(placed+1)+'-'+late+'-',authoredIndex,arena,late}});
   if(variants.length>=limit)return variants;
  }
 }
 return variants;
}
module.exports={phaseAnchorCandidates};
