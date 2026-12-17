// Test the shipping preview engine and shortest selectable Atlas paths, not lab drafts.
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const args=process.argv.slice(2), input=args.find(x=>!x.startsWith('--'))||p.join(__dirname,'../../index.html');
const html=fs.readFileSync(input,'utf8'), assets=process.env.DUMSHOT_ASSET_ROOT||p.dirname(input);
for(const [,src] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
 vm.runInThisContext(fs.readFileSync(p.join(assets,src),'utf8'));
const engine=html.split('<script>')[1].split('})();(function mount(C)')[0];
const C=new Function(engine+'})();return C;')();
const nodes=C.atlasGrow(50,180,0,18).items.slice(0,24).map(v=>v.n), save=C.blank();save.seed=50;
function replay(n,state,mode){
 const g=C.start(state,'stage',n);a(g,'Shortest path must actually be open');
 g.labNoFX=true;g.trace=[];
 const route=g.definition.route;let i=0, first=null,drift=0;
 while(g.tick<7200&&!g.result){
  if(mode!=='idle'){
   while(route[i+1]?.[0]<=g.tick)i++;[,g.targetX,g.targetY]=route[i];
   if(first&&g.definition.design?.arcadeBoss?.stationary&&n.displayId==='1-7'){
    if(mode==='camp'){g.targetX=207;g.targetY=460;}
    else {g.targetX=Math.floor((g.tick-first.tick)/83)%2?299:108;g.targetY=334;}
   }
  }
  C.step(g,C.TICK);
  const boss=g.enemies.find(e=>e.type==='boss');
  if(boss){
   first??={tick:g.tick,x:boss.x,y:boss.y,distance:g.distance,regular:g.enemies.filter(e=>e!==boss&&!e.finaleEscort).length};
   drift=Math.max(drift,Math.hypot(boss.x-first.x,boss.y-first.y),Math.abs(g.distance-first.distance));
  }
 }
 return {result:g.result,hp:g.hp,max:g.maxHp,tick:g.tick,first,drift,
   waves:g.trace.filter(e=>['finale-support','finale-reserve'].includes(e.event)).length,
   warnings:g.trace.filter(e=>e.event==='arcade-warning').length};
}
const Q=[[]],found=new Map();
for(let i=0;i<Q.length;i++){
 const path=Q[i];save.cleared=path;
 for(const n of nodes){if(found.has(n.id)||!C.selectable(save,n))continue;found.set(n.id,path);Q.push([...path,n.id]);}
}
a.equal(found.size,24);
const labels=Object.fromEntries(nodes.map(n=>[n.id,n.displayId]));
const out=[];
for(const n of nodes){
 if(args.includes("--focus-17")&&!["1-2","1-7"].includes(n.displayId))continue;
 const record={stage:n.displayId,shortest:found.get(n.id).map(id=>labels[id])};save.cleared=found.get(n.id);const d=C.stageDefinition(n.id);
 record.midLarge=d.spawns.filter(([t,k])=>['tank','boss'].includes(k)&&t<d.spawns.at(-1)[0]).map(([t,k,,,b])=>({sec:+(t/60).toFixed(1),kind:k,motion:b?.motion}));
 record.finale=(d.design?.arcadeBoss||d.design?.roadElite)?(d.design.arcadeBoss?.stationary?'fixed':'moves'):d.spawns.at(-1)[1]==='boss'?d.spawns.at(-1)[4]?.motion??'stationary':'none';
 for(const mode of ['route','idle']){
  const q=replay(n,save,mode);
  record[mode]={result:q.result,hpPct:Math.round(q.hp/q.max*100),s:+(q.tick/60).toFixed(1)};
 }
 record.flags=[...(record.midLarge.length?['LARGE_ENEMY_BEFORE_FINALE']:[]),...(record.idle.result==='won'?['IDLE_WIN']:[]),...(record.shortest.length>=2&&record.route.hpPct>=70?['LOW_SHORTCUT_PRESSURE']:[])];
 if(n.displayId==='1-7'&&args.includes('--check-17')){
  const q=replay(n,save,'route'), previous=replay(nodes.find(n=>n.displayId==='1-2'),{...save,cleared:['1-1']},'route');
  a.deepEqual(record.shortest,['1-1','1-2']);
  a.equal(d.spawns.filter(e=>e[1]==='tank'||e[1]==='boss').length,1);
  a.equal(d.spawns.at(-1)[1],'boss');
  a.equal(q.result,'won');
  a.equal(q.first.regular,0);
  a.equal(q.drift,0);
  a(q.waves>=4&&q.warnings>=5);
  a(q.tick>previous.tick+600&&q.hp/q.max<previous.hp/previous.max);
  a.equal(record.idle.result,'lost');
  a.equal(replay(n,save,'camp').result,'lost');
  const grown=structuredClone(save);grown.skills.power=1;
  a.equal(replay(n,grown,'route').result,'won');
  a.equal(replay(n,grown,'camp').result,'lost');
 }
 out.push(record); console.log(JSON.stringify(record));
}

if(args.includes("--fail-on-idle")&&out.some(x=>x.flags.includes("IDLE_WIN")))process.exitCode=1;
