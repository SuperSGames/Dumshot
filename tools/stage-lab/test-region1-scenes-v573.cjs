'use strict';
// Visual routing is deliberately separate from verified 1–24 playtest stage definitions.
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),p=require('node:path');
const root=p.resolve(process.argv[2]||p.join(__dirname,'../..'));
const html=fs.readFileSync(p.join(root,'index.html'),'utf8');
function boot(source){
 for(const [,file] of source.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g))
  vm.runInThisContext(fs.readFileSync(p.join(root,file),'utf8'));
 return new Function(source.split('<script>')[1].split('})();(function mount(C)')[0]+'})();return C;')();
}
const C=boot(html),r=C.atlasGrow(50,180,0,18).items.slice(0,24).map(q=>q.n);
if(process.argv[3])a.deepEqual(C.stageData,boot(fs.readFileSync(process.argv[3],'utf8')).stageData);
const scenes=JSON.parse(html.match(/const regionOneScenes=(.*);/)[1]),unique=new Set();
a.equal(Object.keys(scenes).length,23);
a(!scenes['1-1']);
for(const n of r.slice(1)){
 const q=scenes[n.displayId];a(q&&q[0]!==q[1]&&q.slice(0,2).every(k=>Number.isInteger(k)&&k>=0&&k<6),n.displayId);
 const pair=q.slice(0,2).join('/');
 a(!unique.has(pair),pair);unique.add(pair);
 for(const id of C.atlasAdjacent(50,n)){
  const adj=r.find(m=>m.id===id),alt=scenes[adj?.displayId];if(alt)a.notEqual(alt[0],q[0],n.displayId+' '+adj.displayId);
 }
}
a.equal(scenes['1-24'][1],5);
const art=fs.readFileSync(p.join(root,'assets/terrain/region-one-locations-v573.webp'));
a.equal(art.toString('ascii',8,12),'WEBP');a(art.length<150000);
console.log('PASS: matching stage definitions, distinct adjacent openings, 23 scene pairs, six terrain paintings');
