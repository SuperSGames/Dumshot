// Replay the shortest open paths with rewards, shops, and persisted saves from the preview engine.
// Usage: node tools/stage-lab/audit-preview-growth.cjs [index.html] [--all] [--fail-on-idle]
// RNG fixtures choose legal rolls; their occurrence rates are not estimated here.
// Each named policy is just one reachable route, not a certificate for every build.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input);
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
 vm.runInThisContext(fs.readFileSync(p.join(assets,src),'utf8'));
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const C=new Function(engine.replace("return {playtestHasCatalog:","return {createBattle,playtestHasCatalog:")+'})();return C;')();
const nodes=C.atlasGrow(50,180,0,18).items.slice(0,24).map(v=>v.n), save=C.blank();save.seed=50;
const n=nodes.find(n=>n.displayId==='1-1'), def=C.stageDefinition(n.id);
function run(move, settle=false){
 const state={...C.blank(),seed:50},g=C.start(state,'stage',n);a(g);
 g.trace=[];g.rhythmTrace=[];const effects=new Set(),sturdy=new Set(), props=new Set(g.obstacles.map(o=>o.kind)), attacks=new Set();
 let i=0, boss=null, supportGap=0,longestGap=0, driftY=0, driftX=0, terrainDrift=0, maxEntrancePairs=0, appearance=0;
 while(!g.result&&g.tick<7200){
  if(move){while(def.route[i+1]?.[0]<=g.tick)i++;[,g.targetX,g.targetY]=def.route[i];}
  C.step(g,C.TICK);
  for(const f of g.fx)effects.add(f.kind);
  for(const e of g.enemies){if(e.sturdyMob)sturdy.add(e.maxHp);if(e.entered&&!appearance)appearance=g.tick;}
  for(const t of g.turrets)props.add(t.kind||t.fire);
  const e=g.enemies.find(e=>e.type==='boss');
  if(e){
   boss??={tick:g.tick,x:e.x,y:e.y,distance:g.distance,prior:g.enemies.filter(z=>z!==e&&!z.finaleEscort).length};
   if(g.tick-e.bornTick>=32){boss.fixedY??=e.y;driftY=Math.max(driftY,Math.abs(boss.fixedY-e.y));}
   driftX=Math.max(driftX,Math.abs(boss.x-e.x));terrainDrift=Math.max(terrainDrift,Math.abs(boss.distance-g.distance));
   if(e.arcadeVolley)attacks.add(e.arcadeVolley.key);
   supportGap=g.enemies.some(z=>z.finaleEscort)?0:supportGap+1;longestGap=Math.max(longestGap,supportGap);
  }
  if(g.tick<=620&&g.tick%4===0){
   const edge=g.enemies.filter(e=>e.type==='walker'&&g.tick-e.bornTick<=64&&(e.x<105||e.x>309));
   let pairs=0;for(let i=0;i<edge.length;i++)for(let j=i+1;j<edge.length;j++)if(Math.hypot(edge[i].x-edge[j].x,edge[i].y-edge[j].y)<27)pairs++;
   maxEntrancePairs=Math.max(maxEntrancePairs,pairs);
  }
 }
 const warnings=g.trace.filter(e=>e.event==='warning'||e.event==='arcade-warning');
 const turret=g.trace.filter(e=>e.event==='launch'&&e.source.startsWith('turret-'));
 const reserves=g.trace.filter(e=>e.event==='finale-reserve').length;
 const result={result:g.result,tick:g.tick,hp:g.hp,firstVisible:appearance,maxEntrancePairs,sturdy:[...sturdy],props:[...props],effects:[...effects],boss,
  attacks:[...attacks],driftX,driftY,terrainDrift,longestGap,reserves,warnings:warnings.length,minWarning:Math.min(...warnings.map(e=>e.fireTick-e.tick)),
  turretLaunches:turret.length,barrelBlasts:g.barrelBlasts||0,barrelKills:g.barrelKills||0,lurePulses:g.rhythmTrace.filter(e=>e.event==='pulse').map(p=>p.kills)};
 if(settle){a(C.finish(state,g,true,()=>0.01));result.coins=state.coins;result.canBuyPistolUpgrade=C.weaponPrice(state,0,'pistol')<=state.coins;
 result.canBuyNewWeapon=['shotgun','rifle'].some(id=>C.weaponPrice(state,0,id)<=state.coins);}
 return result;
}
const active=run(true,true),idle=run(false);
console.log(JSON.stringify({stage:n.displayId,version:C.version,source:C.fingerprint(def),active,idle}));
if(args.includes('--check')){
 a.equal(active.result,'won');a.equal(idle.result,'lost');
 a(active.firstVisible>0&&active.firstVisible<110);a(active.maxEntrancePairs<=4);
 a(active.sturdy.length>=2);a(active.props.includes("barrel")&&active.props.includes("gun_turret")&&active.props.length>=3);a(active.barrelBlasts>0&&active.barrelKills>0);a(active.lurePulses.some(n=>n>0));
 a(active.turretLaunches>=2&&active.warnings>=4&&active.minWarning>=20);a(active.effects.includes('playerDamage')&&active.effects.includes('death')&&active.effects.includes('zombieHit'));
 a.equal(active.boss.prior,0);a.equal(active.terrainDrift,0);a(active.driftY<=1);a(active.attacks.includes('split')&&active.attacks.includes('lock'));a(active.reserves>0);
 a.equal(active.coins,52);a(active.canBuyPistolUpgrade);a(!active.canBuyNewWeapon);
}
