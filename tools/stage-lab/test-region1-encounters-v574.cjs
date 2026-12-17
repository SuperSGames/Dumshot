'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const read=file=>fs.readFileSync(file,'utf8');
function boot(html){
 for(const [,name] of html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
  vm.runInThisContext(read(path.join(root,name)));
 return new Function(html.split('<script>')[1].split('})();(function mount(C)')[0]+'})();return C;')();
}
const C=boot(read(path.join(root,'index.html'))),atlas=C.atlasGrow(50,180,0,18);
const nodes=atlas.items.map(l=>l.n),region=nodes.slice(0,24),cohort=new Set(region.slice(1).map(n=>n.id));
if(process.argv[3]){
 const old=boot(read(process.argv[3])),oldAtlas=old.atlasGrow(50,180,0,18);
 a.equal(Object.keys(old.stageData).length,Object.keys(C.stageData).length);
 for(const [i,x] of atlas.items.entries()){
  a.equal(x.n.displayId,oldAtlas.items[i].n.displayId);a.deepEqual(x.links,oldAtlas.items[i].links);
 }
 for(const [id,d] of Object.entries(C.stageData)){
  const b=old.stageData[id];
  if(!cohort.has(id))a.deepEqual(d,b,id);
  else{a.deepEqual(d.economy,b.economy,id);a.deepEqual(d.obstacles,b.obstacles,id);a.deepEqual(d.design.background,b.design.background,id);a.equal(d.spawns.length,b.spawns.length,id);}
 }
}
function play(s,n,idle=false){
 const g=C.start(s,'stage',n);a(g,n.displayId);g.labNoFX=true;g.trace=[];
 let i=0;const route=g.definition.route;
 while(g.tick<7200&&!g.result){
  if(!idle){while(route[i+1]?.[0]<=g.tick)i++;[,g.targetX,g.targetY]=route[i];}
  C.step(g,C.TICK);
 }
 return g;
}
const families=new Set();
for(const n of region){
 const s=C.blank();s.seed=50;s.cleared=nodes.map(q=>q.id).filter(x=>x!==n.id);
 const win=play(s,n),idle=play(s,n,true),p=win.definition.design.encounter;
 a.equal(win.result,'won',n.displayId);a.equal(idle.result,'lost',n.displayId);
 if(n.displayId==='1-1'){a.equal(C.fingerprint(win.definition),'90d7e6b4');a.equal(win.tick,2475);continue;}
 const beats=win.trace.filter(e=>e.event==='region-beat'&&e.kind===p.primary);
 a(beats.length,n.displayId+': no witnessed signature encounter');families.add(p.primary);
 if(p.primary==='zone')a(win.trace.some(e=>e.event==='zone'&&e.source===beats[0].source&&e.kind==='pulse'));
 if(p.primary==='dash')a(win.trace.some(e=>e.event==='dash-warning'&&e.source===beats[0].source&&e.tick<beats[0].tick));
 if(p.primary==='finale'){a(win.bossKilled);a(beats.length>=2);}
 console.log(n.displayId,p.primary,beats.length,win.tick,Math.round(win.hp),idle.tick);
}
a.equal(families.size,7);
for(const branch of [['1-1','1-3','1-22'],['1-1','1-2','1-4','1-24'],['1-1','1-8','1-10','1-19']]){
 let s=C.blank();s.seed=50;
 for(const [i,id] of branch.entries()){
  const n=region.find(x=>x.displayId===id);a.equal(C.status(s,n),'open');const g=play(s,n);a.equal(g.result,'won',id);
  let j=0;a(C.finish(s,g,true,()=>[.02,.18,.31][j++%3]));
  if(i===0)a.deepEqual(region.filter(n=>C.status(s,n)==='open').map(n=>n.displayId),['1-2','1-3','1-5','1-8']);
  if(i<3)a(C.buySkill(s,'power'),id);
  if(i===1)a(C.buyWeapon(s,0,'pistol',true),id);
  s.shop=null;s=C.migrate(JSON.parse(JSON.stringify(s)));a(s.cleared.includes(n.id));
 }
 if(branch.at(-1)==='1-22')a(C.regionUnlocked(s,2));
 console.log('Saved progression:',branch.join(' > '));
}
console.log('PASS: 24 basic clears, 24 idle defeats, seven live combat patterns, three progression paths');
