'use strict';

function inspectCombat(game,{minHp,damage=[],pathNearBlocked=0}={}){
 const finite=Number.isFinite,n=(x)=>finite(x)?Math.max(0,x):0;
 const hp=finite(game.hp)?game.hp:null,max=game.maxHp;
 const pct=v=>finite(v)&&finite(max)&&max>0?Math.min(100,Math.max(0,Math.round(100*v/max))):null;
 const scheduled=Array.isArray(game.definition?.spawns)?game.definition.spawns.length:0;
 const unspawned=Math.max(0,scheduled-n(game.spawnIndex));
 const live=(Array.isArray(game.enemies)?game.enemies:[]).filter(x=>x&&finite(x.hp)&&x.hp>0);
 const boss=live.find(e=>e.type==='boss');
 const cause=game.result==='won'?'CLEARED'
  :hp!==null&&hp<=0?'HP_DEPLETED'
  :n(game.escaped)>0?'ENEMY_ESCAPED'
  :!game.result&&boss?'BOSS_STILL_ALIVE'
  :!game.result&&unspawned>0?'WAVE_NOT_FINISHED'
  :!game.result&&live.length?'ENEMIES_STILL_ALIVE'
  :!game.result?'NO_TERMINAL_RESULT':'OTHER_ENGINE_LOSS';
 const hits=damage.filter(e=>e&&[e.tick,e.x,e.y,e.weight].every(finite)&&e.weight>0).sort((a,b)=>b.weight-a.weight||a.tick-b.tick).slice(0,8).map(({tick,x,y,weight})=>({tick,x,y,weight}));
 return {cause,tick:n(game.tick),hpPct:pct(hp),minHpPct:pct(minHp),escaped:n(game.escaped),unspawned,live:live.length,bossHp:boss?Math.round(boss.hp):null,
  pathNearBlocked:n(pathNearBlocked),hits};
}
function movementSearchStatus(outcomes){
 if(outcomes.some(row=>row.idle==='won'))return 'IDLE_CLEAR_REQUIRES_ENCOUNTER_CHANGE';
 if(!outcomes.length||outcomes.some(row=>row.idle!=='lost'))return 'IDLE_NOT_PROVEN';
 return outcomes.some(row=>row.active!=='won')?'ROUTE_SEARCH_ELIGIBLE':'ACTIVE_PROOF_PRESENT';
}
module.exports={inspectCombat,movementSearchStatus};
