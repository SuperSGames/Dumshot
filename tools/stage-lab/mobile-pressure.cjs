'use strict';
const {createHash}=require('node:crypto');
const a=require('node:assert/strict');
const parseKey=key=>/^enemy-(\d+)-(\d+)(?:-\d+)?$/.exec(key??'');
function mobilePressure(target,baseline,donor,contrast,{limit=8}={}){
 a(Number.isInteger(limit)&&limit>=0&&limit<=12,'mobile pressure limit 0–12');
 if(!limit||baseline?.status!=='REQUIRED_PRESSURE_ONLY'||baseline.disposition!=='not-installable'||
   contrast?.reason!=='OBSERVED_PAIRED_CONTRAST'||contrast.disposition!=='diagnostic-only')return [];
 const stock=baseline.outcomes?.find(x=>x.policy==='save'&&x.active==='lost');
 const camp=baseline.outcomes?.find(x=>x.policy==='pistol-skills'&&x.idle==='won');
 if(!stock||!camp)return [];
 const hits=(camp.idleAttribution?.sources??[]).filter(s=>s.kind==='projectile'&&s.hpRemoved>=24).sort((a,b)=>b.hpRemoved-a.hpRemoved);
 const current=hits.map(x=>parseKey(x.source)).find(q=>{
  const r=target.spawns[+q?.[1]-1],b=r?.[4];
  return q&&r?.[0]===+q[2]&&r[1]==='tank'&&b?.motion==='stationary'&&b.aimMode==='track'&&
    b.windup>=.65&&b.windup<=2&&typeof b.group==='string'&&target.spawns.filter(e=>e[4]?.group===b.group).length===1;
 });
 if(!current)return [];
 const ix=+current[1]-1, initial=target.spawns[ix];
 const donorRole=contrast.shared.map(q=>parseKey(q.key)).map(q=>q&&donor.spawns[+q[1]-1]?.[0]===+q[2]?donor.spawns[+q[1]-1]:null)
  .find(r=>r&&[-16,430].includes(r[2])&&r[3]>=120&&r[3]<=400&&r[4]?.motion==='straight'&&r[4].aimMode==='track'&&
     r[4].windup>=.65&&r[4].speedFactor>=1&&r[4].speedFactor<=2&&r[4].activeSeconds>=1&&r[4].activeSeconds<=2.5);
 if(!donorRole)return [];
 const h=(stock.observedContactPressure??[]).find(w=>w.weight>=10&&w.tick>=initial[0]-300&&w.tick<=initial[0]+480);
 if(!h)return [];
 const fast=[...new Set(h.spawnIndexes)].filter(i=>i!==ix&&['runner','animal'].includes(target.spawns[i]?.[1])&&!target.spawns[i][4]);
 const quiet=target.spawns.flatMap((r,i)=>r[1]==='walker'&&!r[4]&&r[0]>=300&&r[0]<=Math.min(h.tick-650,initial[0]-400)?[i]:[]);
 if(!fast.length||!quiet.length)return [];
 const out=[],unique=new Set();
 for(const maxSwap of [2,3,1])for(const x of [donorRole[2],donorRole[2]===430?-16:430]){
  const from=fast.slice(0,maxSwap), to=quiet.slice(0,from.length);
  if(!to.length)continue;
  const def=structuredClone(target),r=def.spawns[ix],cfg=r[4],swaps=[];
  for(const [k,src] of from.slice(0,to.length).entries()){
    const dst=to[k];[def.spawns[src][1],def.spawns[dst][1]]=[def.spawns[dst][1],def.spawns[src][1]];
    swaps.push([src,dst]);
  }
  r[2]=x;r[3]=donorRole[3];Object.assign(cfg,{motion:'straight',heading:x===430?180:0,speedFactor:donorRole[4].speedFactor,
    activeSeconds:donorRole[4].activeSeconds,amplitude:0});
  const key=JSON.stringify([ix,x,swaps]);if(unique.has(key))continue;unique.add(key);
  out.push({id:'mobile-pressure-'+createHash('sha256').update(key).digest('hex').slice(0,12),definition:def,
   changes:{index:ix,sourcePrefix:'enemy-'+(ix+1)+'-'+r[0]+'-',arena:0,side:x,swaps,window:h.tick}});
  if(out.length>=limit)return out;
 }
 return out;
}
module.exports={mobilePressure};
