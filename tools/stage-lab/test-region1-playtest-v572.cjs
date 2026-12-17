'use strict';
// Fast tests of the actual deployed battle loop, not Stage Lab strict certification.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const file=path.join(root,'index.html'),html=fs.readFileSync(file,'utf8');
function boot(source){
 for(const [,asset] of source.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
  vm.runInThisContext(fs.readFileSync(path.join(root,asset),'utf8'));
 const js=source.split('<script>')[1].split('})();(function mount(C)')[0];
 return new Function(js+'})();return C;')();
}
const C=boot(html);
assert(C.playtestHasCatalog,'load the release catalog alongside index.html');
const atlas=C.atlasGrow(50,180,0,18);
const map=atlas.items.map(x=>x.n),r1=map.slice(0,24);
function run(s,n,idle=false){
 const g=C.start(s,'stage',n);
 assert(g,'stage entry '+n.displayId);g.labNoFX=true;g.trace=[];
 const r=g.definition.route;let p=0;
 while(!g.result&&g.tick<7200){
  if(!idle){
   while(r[p+1]?.[0]<=g.tick)p++;
   [,g.targetX,g.targetY]=r[p];
  }
  C.step(g,C.TICK);
 }
 return g;
}
if(process.argv[3]){
 const previous=boot(fs.readFileSync(process.argv[3],'utf8'));
 assert.equal(Object.keys(C.stageData).length,Object.keys(previous.stageData).length);
 const changed=new Set(r1.slice(1).map(n=>n.id));
 for(const [id,d] of Object.entries(previous.stageData)){
  if(!changed.has(id))assert.deepEqual(C.stageData[id],d,id);
  else{
   assert.deepEqual(C.stageData[id].economy,d.economy,id);
   assert.deepEqual(C.stageData[id].obstacles,d.obstacles,id);
   assert.equal(C.stageData[id].spawns.length,d.spawns.length,id);
  }
 }
 const old=previous.atlasGrow(50,180,0,18);
 for(const [i,q] of atlas.items.entries()){
  if(q.n.displayId==='1-2'){assert(q.n.types.includes('clown'));assert.deepEqual({...q.n,types:q.n.types.filter(type=>type!=='clown')},old.items[i].n);}else assert.deepEqual(q.n,old.items[i].n);
  assert.deepEqual(q.links,old.items[i].links);
 }
}
for(const [i,n] of r1.entries()){
 assert.equal(n.displayId,'1-'+(i+1));
 const s=C.blank();s.seed=50;
 // Isolate the tested battle; actual unlocks and purchases are checked below.
 s.cleared=map.map(q=>q.id).filter(id=>id!==n.id);
 const live=run(s,n),idle=run(s,n,true),design=live.definition.design;
 assert.equal(live.result,'won',n.displayId);
 assert.equal(idle.result,'lost',n.displayId);
 if(i===0)assert.equal(C.fingerprint(live.definition),'90d7e6b4');
 else{
  assert.equal(design.regionOnePass,1,n.displayId);
  const big=Math.max(0,...Object.values(design.mobVitals.walker));
  assert(big>Math.max(135,...Object.values(design.mobVitals.clown)),n.displayId);
  assert(Object.values(design.mobVitals.walker).some(h=>h<=29),n.displayId);
  assert(live.trace.filter(q=>q.event==='launch').length>=5,n.displayId);
 }
 console.log(n.displayId,C.fingerprint(live.definition),live.tick,live.hp.toFixed(2),idle.tick);
}
for(const route of [['1-1','1-3','1-22'],['1-1','1-2','1-4','1-24'],['1-1','1-8','1-10','1-19']]){
 let s=C.blank();s.seed=50;
 for(const [i,id] of route.entries()){
  const n=r1.find(q=>q.displayId===id);
  assert.equal(C.status(s,n),'open',id);
  const g=run(s,n);assert.equal(g.result,'won',id);
  let k=0;assert(C.finish(s,g,true,()=>[.02,.18,.31][k++%3]),id);
  if(i===0)assert.deepEqual(r1.filter(q=>C.status(s,q)==='open').map(q=>q.displayId),['1-2','1-3','1-5','1-8']);
  if(i<3)assert(C.buySkill(s,'power'),id);
  if(i===1)assert(C.buyWeapon(s,0,'pistol',true),id);
  s.shop=null;s=C.migrate(JSON.parse(JSON.stringify(s)));
  assert(s.cleared.includes(n.id),id);
 }
 if(route.at(-1)==='1-22')assert(C.regionUnlocked(s,2));
 console.log('earned growth and reload:',route.join(' > '));
}
console.log('PASS: region 1 playtest, 24 active clears and 24 idle defeats; three saved growth routes');
